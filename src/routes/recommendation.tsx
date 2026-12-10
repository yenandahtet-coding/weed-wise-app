import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  Pill,
  FlaskConical,
  Sprout,
  Target,
  SprayCan as Spray,
  ShieldAlert,
  Calculator,
  Droplets,
  Box,
  CloudSun,
  Wind,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Printer,
  Share2,
  Loader2,
  ScanLine,
} from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import {
  getCurrentDetection,
  resolveWeedInfo,
  setCurrentDetection,
  type DetectionRecord,
} from "@/data/mock";
import { DensityBadge } from "./dashboard";

export const Route = createFileRoute("/recommendation")({
  head: () => ({
    meta: [
      { title: "Herbicide Recommendation — AgriScan AI" },
      { name: "description", content: "Recommended herbicide and dosage calculator." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <RecommendationPage />
    </RequireAuth>
  ),
});

const ACRES_PER_HECTARE = 2.47105;
const SQM_PER_ACRE = 4046.8564;
const DEFAULT_WATER_PER_ACRE = 200;

function toAcres(value: number, unit: "Acre" | "Hectare" | "Sqm"): number {
  const safe = Math.max(0, value);
  if (unit === "Acre") return safe;
  if (unit === "Hectare") return safe * ACRES_PER_HECTARE;
  return safe / SQM_PER_ACRE;
}

function RecommendationPage() {
  const { t } = useI18n();
  const [rec, setRec] = useState<DetectionRecord | null>(null);
  const [area, setArea] = useState(2);
  const [unit, setUnit] = useState<"Acre" | "Hectare" | "Sqm">("Acre");
  const [baseWaterPerAcre, setBaseWaterPerAcre] = useState(DEFAULT_WATER_PER_ACRE);
  const [baseRatePerAcre, setBaseRatePerAcre] = useState(0);
  const [waterTotal, setWaterTotal] = useState(DEFAULT_WATER_PER_ACRE * 2);
  const [herbicideTotal, setHerbicideTotal] = useState(0);
  const [unitCost, setUnitCost] = useState<number>(0);

  const [weather, setWeather] = useState<{
    temp: number;
    windSpeed: number;
    humidity: number;
    precipitation: number;
    isSafeToSpray: boolean;
    warning?: string;
    usingDefaultLocation: boolean;
  } | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const weed = useMemo(() => (rec ? resolveWeedInfo(rec) : undefined), [rec]);

  useEffect(() => {
    const r = getCurrentDetection();
    setRec(r);
    if (!r) return;

    const resolved = resolveWeedInfo(r);
    const initialArea = r.fieldArea > 0 ? r.fieldArea : 2;
    const initialUnit: "Acre" | "Hectare" | "Sqm" = r.areaUnit === "Hectare" ? "Hectare" : "Acre";
    const initialAcres = toAcres(initialArea, initialUnit);
    const initialRate = resolved.herbicide.ratePerAcre;

    setArea(initialArea);
    setUnit(initialUnit);
    setBaseWaterPerAcre(DEFAULT_WATER_PER_ACRE);
    setBaseRatePerAcre(initialRate);
    setWaterTotal(Number((initialAcres * DEFAULT_WATER_PER_ACRE).toFixed(1)));
    setHerbicideTotal(Number((initialAcres * initialRate).toFixed(2)));

    const hasRealGps =
      Boolean(r.location) &&
      Number.isFinite(r.location.lat) &&
      Number.isFinite(r.location.lng) &&
      !(r.location.lat === 0 && r.location.lng === 0);

    const lat = hasRealGps ? r.location.lat : 16.8;
    const lng = hasRealGps ? r.location.lng : 96.1;

    const controller = new AbortController();
    setWeatherLoading(true);

    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m`,
      { signal: controller.signal },
    )
      .then((res) => {
        if (!res.ok) throw new Error(`Weather HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        const cur = data?.current;
        if (cur) {
          const temp = cur.temperature_2m;
          const windSpeed = cur.wind_speed_10m;
          const humidity = cur.relative_humidity_2m;
          const precipitation = cur.precipitation;

          let isSafe = true;
          let warning = "";
          if (windSpeed > 18) {
            isSafe = false;
            warning = "High wind speed (>18 km/h). Severe drift risk — do not spray.";
          } else if (precipitation > 0.1) {
            isSafe = false;
            warning = "Rain detected. Chemical may wash off before absorption.";
          } else if (temp > 35) {
            isSafe = false;
            warning = "High temperature (>35°C). Fast evaporation may reduce efficacy.";
          } else if (temp < 10) {
            isSafe = false;
            warning = "Low temperature (<10°C). Weeds absorb chemical slowly.";
          }

          setWeather({
            temp,
            windSpeed,
            humidity,
            precipitation,
            isSafeToSpray: isSafe,
            warning: warning || "Optimal spraying conditions detected.",
            usingDefaultLocation: !hasRealGps,
          });
        }
      })
      .catch((err) => {
        if ((err as Error)?.name !== "AbortError") {
          console.error("Weather fetch failed:", err);
        }
      })
      .finally(() => setWeatherLoading(false));

    return () => controller.abort();
  }, []);

  const isGranular = weed?.herbicide.formulationType === "granular";
  const productUnit = isGranular ? "kg" : "L";
  const smallUnit = isGranular ? "g" : "ml";
  const rateUnitLabel = weed?.herbicide.rateUnit || `${productUnit}/Acre`;
  const acres = useMemo(() => toAcres(area, unit), [area, unit]);

  const syncRecordArea = (nextArea: number, nextUnit: "Acre" | "Hectare" | "Sqm") => {
    if (!rec) return;
    const nextFieldArea =
      nextUnit === "Sqm" ? Number((nextArea / SQM_PER_ACRE).toFixed(4)) : nextArea;
    const nextAreaUnit: "Acre" | "Hectare" = nextUnit === "Hectare" ? "Hectare" : "Acre";
    const updated = { ...rec, fieldArea: nextFieldArea, areaUnit: nextAreaUnit };
    setRec(updated);
    setCurrentDetection(updated);
  };

  // Auto-fill Water Volume & Herbicide Total whenever Field Area or Unit changes
  const handleAreaChange = (nextArea: number) => {
    const safeArea = Math.max(0, nextArea);
    const nextAcres = toAcres(safeArea, unit);
    setArea(safeArea);
    setWaterTotal(Number((nextAcres * baseWaterPerAcre).toFixed(1)));
    setHerbicideTotal(Number((nextAcres * baseRatePerAcre).toFixed(2)));
    syncRecordArea(safeArea, unit);
  };

  const handleUnitChange = (nextUnit: "Acre" | "Hectare" | "Sqm") => {
    const nextAcres = toAcres(area, nextUnit);
    setUnit(nextUnit);
    setWaterTotal(Number((nextAcres * baseWaterPerAcre).toFixed(1)));
    setHerbicideTotal(Number((nextAcres * baseRatePerAcre).toFixed(2)));
    syncRecordArea(area, nextUnit);
  };

  const handleBaseWaterChange = (nextBaseWater: number) => {
    const safe = Math.max(0, nextBaseWater);
    setBaseWaterPerAcre(safe);
    setWaterTotal(Number((acres * safe).toFixed(1)));
  };

  const handleBaseRateChange = (nextBaseRate: number) => {
    const safe = Math.max(0, nextBaseRate);
    setBaseRatePerAcre(safe);
    setHerbicideTotal(Number((acres * safe).toFixed(2)));
  };

  const handleWaterTotalChange = (nextTotal: number) => {
    const safe = Math.max(0, nextTotal);
    setWaterTotal(safe);
    if (acres > 0) {
      setBaseWaterPerAcre(Number((safe / acres).toFixed(1)));
    }
  };

  const handleHerbicideTotalChange = (nextTotal: number) => {
    const safe = Math.max(0, nextTotal);
    setHerbicideTotal(safe);
    if (acres > 0) {
      setBaseRatePerAcre(Number((safe / acres).toFixed(3)));
    }
  };

  const result = useMemo(() => {
    if (area <= 0) return null;
    const ratio = waterTotal > 0 ? (herbicideTotal * 1000) / waterTotal : 0; // ml/L or g/L
    const cost = unitCost > 0 ? herbicideTotal * unitCost : undefined;
    return { water: waterTotal, herbicide: herbicideTotal, ratio, cost };
  }, [area, waterTotal, herbicideTotal, unitCost]);

  const handleCalculate = () => {
    if (area <= 0) {
      toast.error("Please enter a valid field area greater than 0.");
      return;
    }
    if (herbicideTotal <= 0) {
      toast.error("Please enter a verified herbicide rate from the product label.");
      return;
    }
    setWaterTotal(Number((acres * baseWaterPerAcre).toFixed(1)));
    setHerbicideTotal(Number((acres * baseRatePerAcre).toFixed(2)));
    toast.success("Dosage updated for your field area.");
  };

  const handleShare = async () => {
    if (!rec || !weed) return;
    const shareText = `AgriScan AI Herbicide Recommendation:\nWeed: ${rec.weedName} (${weed.scientific})\nHerbicide: ${weed.herbicide.name} (Active: ${weed.herbicide.activeIngredient})\nField Area: ${area} ${unit} (${acres.toFixed(2)} Ac)\nWater Required: ${waterTotal.toFixed(1)} L\nHerbicide Required: ${herbicideTotal > 0 ? `${herbicideTotal.toFixed(2)} ${productUnit}` : "Verify product label"}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `AgriScan AI - ${rec.weedName}`,
          text: shareText,
        });
      } catch {
        // Cancelled
      }
    } else {
      await navigator.clipboard.writeText(shareText);
      toast.success("Recommendation summary copied to clipboard!");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (!rec || !weed) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <p className="text-muted-foreground">Complete a scan to see recommendations.</p>
        <Button asChild className="mt-4 bg-gradient-primary">
          <Link to="/scan">Go to Scan</Link>
        </Button>
      </Card>
    );
  }

  const hasWeeds = rec.hasWeeds ?? rec.detectedCount > 0;
  if (!hasWeeds) {
    return (
      <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
        <h2 className="text-xl font-bold">No Herbicide Required</h2>
        <p className="text-sm text-muted-foreground">
          No weeds were detected in your latest scan. Avoid unnecessary chemical spraying to protect
          your crops and soil.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Button asChild variant="outline">
            <Link to="/detection-result">Back to Result</Link>
          </Button>
          <Button asChild className="bg-gradient-primary">
            <Link to="/scan">
              <ScanLine className="mr-2 h-4 w-4" />
              New Scan
            </Link>
          </Button>
        </div>
      </Card>
    );
  }

  const h = weed.herbicide;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Herbicide &amp; Treatment Recommendation
          </h1>
          <p className="text-xs text-muted-foreground">
            Tailored treatment plan and dosage calculator for detected weeds
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleShare}>
            <Share2 className="mr-2 h-4 w-4" />
            Share
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" />
            Print / PDF Report
          </Button>
        </div>
      </div>

      {!weed.speciesVerified && (
        <Card className="flex items-start gap-3 border-amber-500/40 bg-amber-50/60 p-4 dark:bg-amber-950/25">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="text-sm">
            <div className="font-semibold">Species confirmation required before spraying</div>
            <p className="text-xs text-muted-foreground">
              Exact species identification was unavailable. Verify the weed species and enter the
              label-approved rate manually before calculating dosage.
            </p>
          </div>
        </Card>
      )}

      {/* Live Weather & Spraying Advisory */}
      {weatherLoading ? (
        <Card className="flex items-center gap-2 p-4 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Analyzing local weather conditions for spraying...</span>
        </Card>
      ) : weather ? (
        <Card
          className={`border p-4 transition-all ${
            weather.isSafeToSpray
              ? "border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20"
              : "border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {weather.isSafeToSpray ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              )}
              <div>
                <span className="text-sm font-semibold">
                  {weather.isSafeToSpray
                    ? "Good Spraying Conditions"
                    : "Caution / Spraying Not Recommended"}
                </span>
                <p className="text-xs text-muted-foreground">
                  {weather.warning}
                  {weather.usingDefaultLocation
                    ? " (GPS unavailable — showing default Yangon weather; check your local forecast.)"
                    : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1 font-medium">
                <CloudSun className="h-4 w-4 text-primary" />
                {weather.temp}°C
              </span>
              <span className="flex items-center gap-1 font-medium">
                <Wind className="h-4 w-4 text-primary" />
                Wind: {weather.windSpeed} km/h
              </span>
              <span className="flex items-center gap-1 font-medium">
                <Droplets className="h-4 w-4 text-primary" />
                Humidity: {weather.humidity}%
              </span>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card className="overflow-hidden p-0">
          <div className="relative aspect-video">
            <img src={rec.image} alt={rec.weedName} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
              <div className="text-xs opacity-80">{t("detectedWeed")}</div>
              <div className="flex items-center gap-2">
                <h2 className="text-2xl font-bold">{rec.weedName}</h2>
                <DensityBadge d={rec.density} />
              </div>
              <div className="text-xs italic opacity-80">{weed.scientific}</div>
            </div>
          </div>
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-primary text-primary-foreground shadow-glow">
                <Pill className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">{t("recommendedHerbicide")}</div>
                <div className="text-lg font-bold">{h.name}</div>
                {h.activeIngredient && (
                  <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Standard Active Ingredient: {h.activeIngredient}
                  </div>
                )}
              </div>
            </div>
            <InfoRow icon={FlaskConical} label={t("activeIngredient")} value={h.activeIngredient} />
            <InfoRow icon={Sprout} label={t("suitableCrop")} value={h.suitableCrop} />
            <InfoRow icon={Target} label={t("targetWeed")} value={h.targetWeed} />
            <InfoRow icon={Spray} label={t("applicationMethod")} value={h.applicationMethod} />
            <InfoRow icon={Pill} label={t("usage")} value={h.usage} />
            <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div>
                <div className="font-semibold">{t("safety")}</div>
                <div className="text-muted-foreground">{h.safety}</div>
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground">
              <Calculator className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold">{t("dosageCalc")}</h3>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-[1fr_120px] gap-3">
              <div className="space-y-2">
                <Label>{t("fieldArea")}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={area}
                  onChange={(e) => handleAreaChange(parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label>Unit</Label>
                <Select
                  value={unit}
                  onValueChange={(v) => handleUnitChange(v as "Acre" | "Hectare" | "Sqm")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Acre">Acre</SelectItem>
                    <SelectItem value="Hectare">Hectare</SelectItem>
                    <SelectItem value="Sqm">Sq. Meter</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Per-acre base rates used for live auto-fill */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/40 p-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Base Water (L / Acre)</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  className="h-8 text-xs"
                  value={baseWaterPerAcre}
                  onChange={(e) => handleBaseWaterChange(parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Base Rate ({rateUnitLabel})</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  className="h-8 text-xs"
                  value={baseRatePerAcre}
                  onChange={(e) => handleBaseRateChange(parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{t("waterVolume")} (Total L)</Label>
                <span className="text-[11px] text-muted-foreground">
                  Auto-filled · {acres.toFixed(2)} Ac × {baseWaterPerAcre} L/Ac
                </span>
              </div>
              <Input
                type="number"
                min={0}
                step="any"
                value={waterTotal}
                onChange={(e) => handleWaterTotalChange(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>
                  {t("herbicideRate")} (Total {productUnit})
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  Auto-filled · {acres.toFixed(2)} Ac × {baseRatePerAcre} {rateUnitLabel}
                </span>
              </div>
              <Input
                type="number"
                step="0.01"
                min={0}
                value={herbicideTotal}
                onChange={(e) => handleHerbicideTotalChange(parseFloat(e.target.value) || 0)}
              />
              {baseRatePerAcre === 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Species rate not verified yet — enter the product label Base Rate ({rateUnitLabel}
                  ) above to auto-fill total herbicide.
                </p>
              )}
              {isGranular && (
                <p className="text-[11px] text-muted-foreground">
                  Solid/granular formulation (WG/WP): rate is measured in kilograms per acre (e.g.
                  0.09 kg = 90 g/Acre).
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Estimated Herbicide Price per {productUnit} (Optional)</Label>
              <div className="relative">
                <DollarSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="number"
                  min={0}
                  placeholder="e.g. 15000 (MMK) or 15 ($)"
                  className="pl-9"
                  value={unitCost || ""}
                  onChange={(e) => setUnitCost(Math.max(0, parseFloat(e.target.value) || 0))}
                />
              </div>
            </div>

            <Button
              size="lg"
              className="w-full bg-gradient-primary shadow-elegant"
              onClick={handleCalculate}
            >
              <Calculator className="mr-2 h-4 w-4" />
              {t("calculate")}
            </Button>

            {result && (
              <div className="animate-in fade-in space-y-3 rounded-2xl border bg-gradient-card p-4">
                <ResultRow
                  icon={Droplets}
                  label={t("waterRequired")}
                  value={`${result.water.toFixed(1)} L`}
                />
                <ResultRow
                  icon={FlaskConical}
                  label={t("herbicideRequired")}
                  value={`${result.herbicide.toFixed(2)} ${productUnit}`}
                />
                <ResultRow
                  icon={Calculator}
                  label={t("mixingRatio")}
                  value={`${result.ratio.toFixed(2)} ${smallUnit} / L`}
                />
                {result.cost !== undefined && (
                  <ResultRow
                    icon={DollarSign}
                    label="Estimated Herbicide Cost"
                    value={result.cost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  />
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground">{t("dosageDisclaimer")}</p>
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <Button asChild variant="outline">
          <Link to="/detection-result">Back to Detection</Link>
        </Button>
        <Button asChild className="bg-gradient-primary shadow-elegant">
          <Link to="/simulation">
            <Box className="mr-2 h-4 w-4" />
            {t("view3D")}
          </Link>
        </Button>
      </div>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex gap-3 text-sm">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="font-medium">{value || "—"}</div>
      </div>
    </div>
  );
}

function ResultRow({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4" /> {label}
      </div>
      <div className="text-lg font-bold text-primary">{value}</div>
    </div>
  );
}
