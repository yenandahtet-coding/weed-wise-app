export type Density = "Low" | "Medium" | "High";

export type HerbicideInfo = {
  name: string;
  activeIngredient: string;
  usage: string;
  suitableCrop: string;
  targetWeed: string;
  applicationMethod: string;
  safety: string;
  ratePerAcre: number;
  rateUnit?: string; // e.g. "L/Acre" or "kg/Acre"
  formulationType?: "liquid" | "granular" | string;
};

export type WeedSpecies = {
  id: string;
  name: string;
  scientific: string;
  family?: string;
  description?: string;
  speciesVerified?: boolean;
  herbicide: HerbicideInfo;
};

export type BoundingBox = {
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
  class_name: string;
};

export type GeminiWeedData = {
  id?: string;
  name?: string;
  scientific?: string;
  family?: string;
  description?: string;
  species_verified?: boolean;
  is_global_standard?: boolean;
  herbicide?: Partial<HerbicideInfo>;
};

export const WEED_SPECIES: WeedSpecies[] = [
  {
    id: "barnyard",
    name: "Barnyard Grass",
    scientific: "Echinochloa crus-galli",
    herbicide: {
      name: "Pretilachlor 50% EC",
      activeIngredient: "Pretilachlor",
      usage: "Pre-emergence application 3-5 days after transplanting",
      suitableCrop: "Rice (paddy)",
      targetWeed: "Barnyard grass and annual grasses",
      applicationMethod: "Foliar spray with knapsack sprayer",
      safety: "Wear gloves, mask and protective clothing. Avoid inhalation.",
      ratePerAcre: 0.5,
      rateUnit: "L/Acre",
      formulationType: "liquid",
    },
  },
  {
    id: "crabgrass",
    name: "Crabgrass",
    scientific: "Digitaria sanguinalis",
    herbicide: {
      name: "Quizalofop-p-ethyl 5% EC",
      activeIngredient: "Quizalofop-p-ethyl",
      usage: "Post-emergence at 3-5 leaf stage of weeds",
      suitableCrop: "Soybean, groundnut, cotton",
      targetWeed: "Grass weeds including crabgrass",
      applicationMethod: "Foliar spray",
      safety: "Keep away from children and livestock. Use PPE.",
      ratePerAcre: 0.4,
      rateUnit: "L/Acre",
      formulationType: "liquid",
    },
  },
  {
    id: "goosegrass",
    name: "Goosegrass",
    scientific: "Eleusine indica",
    herbicide: {
      name: "Glufosinate-ammonium 15% SL",
      activeIngredient: "Glufosinate-ammonium",
      usage: "Directed post-emergence during active vegetative growth",
      suitableCrop: "Orchards, cotton, fallow land",
      targetWeed: "Goosegrass and annual grasses",
      applicationMethod: "Directed foliar spray",
      safety: "Avoid drift to crop plants. Wear full PPE.",
      ratePerAcre: 0.8,
      rateUnit: "L/Acre",
      formulationType: "liquid",
    },
  },
  {
    id: "broadleaf",
    name: "Broadleaf Weed",
    scientific: "Amaranthus viridis",
    herbicide: {
      name: "2,4-D Amine 58% SL",
      activeIngredient: "2,4-Dichlorophenoxyacetic acid",
      usage: "Post-emergence 20-25 days after sowing",
      suitableCrop: "Rice, wheat, maize",
      targetWeed: "Broadleaf weeds",
      applicationMethod: "Foliar spray",
      safety: "Do not spray during flowering. Use PPE.",
      ratePerAcre: 0.5,
      rateUnit: "L/Acre",
      formulationType: "liquid",
    },
  },
  {
    id: "nutgrass",
    name: "Nutgrass",
    scientific: "Cyperus rotundus",
    herbicide: {
      name: "Halosulfuron-methyl 75% WG",
      activeIngredient: "Halosulfuron-methyl",
      usage: "Post-emergence at 3-5 leaf stage",
      suitableCrop: "Sugarcane, maize, rice",
      targetWeed: "Nutgrass and sedges",
      applicationMethod: "Foliar spray with surfactant",
      safety: "Store in cool dry place. Wear PPE.",
      ratePerAcre: 0.09,
      rateUnit: "kg/Acre",
      formulationType: "granular",
    },
  },
];

export type DetectionRecord = {
  id: string;
  date: string;
  time: string;
  createdAtIso?: string;
  location: { name: string; lat: number; lng: number };
  image: string;
  imageStoragePath?: string;
  weedId: string;
  weedName: string;
  density: Density;
  confidence: number;
  detectedCount: number;
  hasWeeds?: boolean;
  coverage: number;
  fieldArea: number;
  areaUnit: "Acre" | "Hectare";
  boundingBoxes?: BoundingBox[];
  scientificName?: string;
  activeIngredient?: string;
  identificationSource?: string;
  geminiData?: GeminiWeedData | null;
};

export function inferFormulationType(
  herbicideName: string,
  rateUnit?: string,
  explicit?: string,
): "granular" | "liquid" {
  if (explicit === "granular" || explicit === "liquid") return explicit;
  if (rateUnit && /(kg|g)\b/i.test(rateUnit)) return "granular";
  if (/\b(WG|WP|WDG|SG|DF|GR|GRANULE)\b/i.test(herbicideName)) return "granular";
  return "liquid";
}

/**
 * Resolves species and herbicide metadata consistently across Recommendation, History Detail, and 3D Simulation.
 * Prioritizes AI/backend `geminiData`, then matches `WEED_SPECIES` by id or scientific name, and never fabricates
 * an unsafe chemical rate when a weed species is unverified.
 */
export function resolveWeedInfo(rec: DetectionRecord): WeedSpecies {
  const gd = rec.geminiData;
  if (gd && (gd.herbicide || gd.name || gd.scientific)) {
    const h = gd.herbicide || {};
    const hName = h.name || "Consult local agricultural label";
    const formulation = inferFormulationType(hName, h.rateUnit, h.formulationType);
    const rateUnit = h.rateUnit || (formulation === "granular" ? "kg/Acre" : "L/Acre");
    const parsedRate =
      typeof h.ratePerAcre === "number" && Number.isFinite(h.ratePerAcre) && h.ratePerAcre >= 0
        ? h.ratePerAcre
        : 0;

    return {
      id: gd.id || rec.weedId,
      name: gd.name || rec.weedName,
      scientific: gd.scientific || rec.scientificName || "Species unconfirmed",
      family: gd.family,
      description: gd.description || "Detected by AI.",
      speciesVerified: gd.species_verified !== false,
      herbicide: {
        name: hName,
        activeIngredient: h.activeIngredient || rec.activeIngredient || "Verify locally",
        ratePerAcre: parsedRate,
        rateUnit,
        formulationType: formulation,
        suitableCrop: h.suitableCrop || "Verify crop compatibility on label",
        targetWeed: h.targetWeed || rec.weedName,
        applicationMethod: h.applicationMethod || "Directed foliar spray",
        usage: h.usage || "Consult local agricultural guidelines and product label.",
        safety: h.safety || "Wear full PPE (gloves, mask, goggles) before handling.",
      },
    };
  }

  const sciLower = (rec.scientificName || "").trim().toLowerCase();
  const byIdOrSci = WEED_SPECIES.find(
    (w) =>
      w.id === rec.weedId ||
      (sciLower && w.scientific.toLowerCase() === sciLower) ||
      rec.weedName.toLowerCase().includes(w.name.toLowerCase()),
  );
  if (byIdOrSci) return { ...byIdOrSci, speciesVerified: true };

  return {
    id: rec.weedId,
    name: rec.weedName,
    scientific: rec.scientificName || "Species unconfirmed",
    speciesVerified: false,
    herbicide: {
      name: "Consult Local Agronomist / Product Label",
      activeIngredient: rec.activeIngredient || "Species verification required",
      ratePerAcre: 0,
      rateUnit: "L/Acre",
      formulationType: "liquid",
      suitableCrop: "Verify crop tolerance before spraying",
      targetWeed: rec.weedName,
      applicationMethod: "Manual weeding or spot spray after species confirmation",
      usage: "Confirm weed species and follow local agricultural guidelines for dosage.",
      safety: "Wear protective gear. Do not inhale or spray near eyes.",
    },
  };
}

// Session-only current detection (from scan flow)
const CURRENT_KEY = "agriscan_current_detection";
export function setCurrentDetection(rec: DetectionRecord): boolean {
  if (typeof sessionStorage === "undefined") return false;
  try {
    sessionStorage.setItem(CURRENT_KEY, JSON.stringify(rec));
    return true;
  } catch (err) {
    console.warn("Could not save detection to sessionStorage (quota exceeded):", err);
    return false;
  }
}

export function getCurrentDetection(): DetectionRecord | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CURRENT_KEY);
    return raw ? (JSON.parse(raw) as DetectionRecord) : null;
  } catch {
    return null;
  }
}
