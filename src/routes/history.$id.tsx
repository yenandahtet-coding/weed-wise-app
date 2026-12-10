import { createFileRoute, Link, useParams, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ComponentType } from "react";
import {
  MapPin,
  Calendar,
  User,
  Pill,
  Box,
  ArrowLeft,
  Trash2,
  Printer,
  Share2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LiveMap } from "@/components/LiveMap";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { resolveWeedInfo, setCurrentDetection, type DetectionRecord } from "@/data/mock";
import { getDetectionRecord, deleteDetectionRecord } from "@/lib/firebaseService";
import { DensityBadge } from "./dashboard";

export const Route = createFileRoute("/history/$id")({
  head: () => ({
    meta: [
      { title: "Record Detail — AgriScan AI" },
      { name: "description", content: "Detection record detail." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Detail />
    </RequireAuth>
  ),
});

function Detail() {
  const { id } = useParams({ from: "/history/$id" });
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user } = useAuth();
  const [rec, setRec] = useState<DetectionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (user && id) {
      setLoading(true);
      getDetectionRecord(user.id, id)
        .then((r) => {
          if (!cancelled) setRec(r || null);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setLoading(false);
    }
    return () => {
      cancelled = true;
    };
  }, [id, user]);

  const handleDelete = async () => {
    if (!user || !rec) return;
    setConfirmOpen(false);

    try {
      setDeleting(true);
      await deleteDetectionRecord(user.id, rec.id);
      toast.success("Record deleted");
      navigate({ to: "/history" });
    } catch (err) {
      console.error("Delete error:", err);
      toast.error("Failed to delete record");
      setDeleting(false);
    }
  };

  const handleShare = async () => {
    if (!rec) return;
    const shareText = `AgriScan AI Scan: Detected ${rec.weedName} (${rec.confidence}% confidence) at ${rec.location?.name || "field"}. Density: ${rec.density}.`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `AgriScan AI - ${rec.weedName}`,
          text: shareText,
        });
      } catch {
        // User cancelled
      }
    } else {
      await navigator.clipboard.writeText(shareText);
      toast.success("Summary copied to clipboard!");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <Card className="mx-auto flex max-w-md flex-col items-center gap-3 p-10 text-center text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm">Loading record details...</p>
      </Card>
    );
  }

  if (!rec) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <p className="text-muted-foreground">Record not found.</p>
        <Button asChild className="mt-4">
          <Link to="/history">Back to History</Link>
        </Button>
      </Card>
    );
  }

  const weed = resolveWeedInfo(rec);
  const boxes = rec.boundingBoxes || [];
  const hasValidGps =
    Boolean(rec.location) &&
    Number.isFinite(rec.location.lat) &&
    Number.isFinite(rec.location.lng) &&
    !(rec.location.lat === 0 && rec.location.lng === 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" className="w-fit">
          <Link to="/history">
            <ArrowLeft className="mr-2 h-4 w-4" />
            History
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleShare}>
            <Share2 className="mr-2 h-4 w-4" />
            Share
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" />
            Print / PDF
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setConfirmOpen(true)}
            disabled={deleting}
          >
            {deleting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="mr-2 h-4 w-4" />
            )}
            Delete
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card className="overflow-hidden p-0">
          <div className="flex min-h-[240px] items-center justify-center bg-black p-2">
            <div className="relative inline-block max-w-full leading-none">
              <img
                src={rec.image}
                alt={rec.weedName}
                className="block max-h-[460px] w-auto max-w-full"
              />
              {boxes.map((b, i) => (
                <div
                  key={i}
                  className="pointer-events-none absolute rounded-md border-2 border-primary shadow-glow"
                  style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}
                >
                  <div className="absolute -top-6 left-0 whitespace-nowrap rounded-md bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground shadow">
                    {b.class_name || rec.weedName} · {b.confidence ?? rec.confidence}%
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="border-t p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-2xl font-bold">{rec.weedName}</h2>
                <div className="text-xs italic text-muted-foreground">{weed.scientific}</div>
              </div>
              <DensityBadge d={rec.density} />
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label={t("confidence")} value={`${rec.confidence}%`} />
              <Stat label={t("detectedObjects")} value={rec.detectedCount.toString()} />
              <Stat label={t("coverage")} value={`${rec.coverage}%`} />
              <Stat label={t("fieldArea")} value={`${rec.fieldArea} ${rec.areaUnit}`} />
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 font-semibold">{t("density")}</h3>
            <Progress
              value={rec.density === "Low" ? 33 : rec.density === "Medium" ? 66 : 100}
              className="h-3"
            />
            <div className="mt-2 flex justify-between text-xs text-muted-foreground">
              <span>{t("low")}</span>
              <span>{t("medium")}</span>
              <span>{t("high")}</span>
            </div>
          </Card>

          <Card className="space-y-3 p-5">
            <h3 className="flex items-center gap-2 font-semibold">
              <MapPin className="h-4 w-4 text-primary" />
              Location
            </h3>
            <div className="text-sm">{rec.location?.name || "Location unavailable"}</div>
            {hasValidGps ? (
              <>
                <div className="text-xs text-muted-foreground">
                  Lat {rec.location.lat.toFixed(4)}, Lng {rec.location.lng.toFixed(4)}
                </div>
                <div className="mt-2 h-52 overflow-hidden rounded-lg border">
                  <LiveMap
                    height="100%"
                    pins={[{ lat: rec.location.lat, lng: rec.location.lng, label: rec.weedName }]}
                  />
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                No GPS coordinates were recorded for this scan.
              </p>
            )}
          </Card>

          <Card className="space-y-3 p-5">
            <h3 className="flex items-center gap-2 font-semibold">
              <Pill className="h-4 w-4 text-primary" />
              {t("recommendedHerbicide")}
            </h3>
            <div>
              <div className="font-bold">{weed.herbicide.name}</div>
              <div className="text-xs text-muted-foreground">
                {weed.herbicide.activeIngredient}
                {weed.herbicide.ratePerAcre > 0
                  ? ` · ${weed.herbicide.ratePerAcre} ${weed.herbicide.rateUnit || "L/Acre"}`
                  : ""}
              </div>
            </div>
            <div className="text-sm text-muted-foreground">{weed.herbicide.usage}</div>
          </Card>

          <Card className="space-y-2 p-5">
            <h3 className="font-semibold">Record Information</h3>
            <InfoLine icon={Calendar} label="Date & Time" value={`${rec.date} · ${rec.time}`} />
            <InfoLine icon={User} label="User" value={user?.name || "—"} />
          </Card>

          <Button
            className="w-full bg-gradient-primary shadow-elegant"
            asChild
            onClick={() => setCurrentDetection(rec)}
          >
            <Link to="/simulation">
              <Box className="mr-2 h-4 w-4" />
              {t("view3D")}
            </Link>
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete scan record?</AlertDialogTitle>
            <AlertDialogDescription>
              This action permanently removes this detection record from your history and cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate text-lg font-bold">{value}</div>
    </div>
  );
}

function InfoLine({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
