import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { inferFormulationType, resolveWeedInfo, type DetectionRecord } from "./mock.ts";

function makeBaseRecord(overrides: Partial<DetectionRecord> = {}): DetectionRecord {
  return {
    id: "rec_test_1",
    date: "2026-12-10",
    time: "10:30",
    createdAtIso: "2026-12-10T04:00:00.000Z",
    location: { name: "Test Field", lat: 16.8, lng: 96.1 },
    image: "https://example.com/weed.jpg",
    weedId: "purple-nutsedge-(nutgrass)",
    weedName: "Purple Nutsedge (Nutgrass)",
    density: "Medium",
    confidence: 88,
    detectedCount: 5,
    hasWeeds: true,
    coverage: 24,
    fieldArea: 2,
    areaUnit: "Acre",
    ...overrides,
  };
}

describe("inferFormulationType", () => {
  it("detects granular formulations from WG/WP names or kg units", () => {
    assert.equal(inferFormulationType("Halosulfuron-methyl 75% WG"), "granular");
    assert.equal(inferFormulationType("Custom Herbicide", "kg/Acre"), "granular");
    assert.equal(inferFormulationType("Wettable Powder 50% WP"), "granular");
  });

  it("defaults to liquid for EC/SL formulations", () => {
    assert.equal(inferFormulationType("Pretilachlor 50% EC", "L/Acre"), "liquid");
    assert.equal(inferFormulationType("Glyphosate 41% SL"), "liquid");
  });
});

describe("resolveWeedInfo", () => {
  it("uses AI geminiData ratePerAcre and granular unit instead of defaulting to 0.6 L/Acre", () => {
    const rec = makeBaseRecord({
      geminiData: {
        id: "cyperus-rotundus",
        name: "Purple Nutsedge (Nutgrass)",
        scientific: "Cyperus rotundus",
        species_verified: true,
        herbicide: {
          name: "Halosulfuron-methyl 75% WG",
          activeIngredient: "Halosulfuron-methyl",
          ratePerAcre: 0.09,
          rateUnit: "kg/Acre",
          formulationType: "granular",
        },
      },
    });

    const resolved = resolveWeedInfo(rec);
    assert.equal(resolved.scientific, "Cyperus rotundus");
    assert.equal(resolved.speciesVerified, true);
    assert.equal(resolved.herbicide.ratePerAcre, 0.09);
    assert.equal(resolved.herbicide.rateUnit, "kg/Acre");
    assert.equal(resolved.herbicide.formulationType, "granular");
  });

  it("returns ratePerAcre = 0 and speciesVerified = false for unverified fallback weeds", () => {
    const rec = makeBaseRecord({
      weedId: "unidentified-weed",
      weedName: "Unidentified Weed",
      scientificName: "",
      geminiData: {
        id: "unidentified-weed",
        name: "Unidentified Weed (Verify Species)",
        scientific: "Species unconfirmed",
        species_verified: false,
        herbicide: {
          name: "Consult Local Agronomist",
          ratePerAcre: 0,
        },
      },
    });

    const resolved = resolveWeedInfo(rec);
    assert.equal(resolved.speciesVerified, false);
    assert.equal(resolved.herbicide.ratePerAcre, 0);
  });

  it("matches built-in WEED_SPECIES by scientific name when geminiData is missing", () => {
    const rec = makeBaseRecord({
      weedId: "custom-slug-not-matching",
      weedName: "မြက်သီး",
      scientificName: "Echinochloa crus-galli",
      geminiData: null,
    });

    const resolved = resolveWeedInfo(rec);
    assert.equal(resolved.id, "barnyard");
    assert.equal(resolved.herbicide.ratePerAcre, 0.5);
    assert.equal(resolved.speciesVerified, true);
  });

  it("never fabricates a nonzero chemical rate for completely unknown records", () => {
    const rec = makeBaseRecord({
      weedId: "mystery-plant",
      weedName: "Mystery Plant",
      scientificName: "",
      geminiData: null,
    });

    const resolved = resolveWeedInfo(rec);
    assert.equal(resolved.speciesVerified, false);
    assert.equal(resolved.herbicide.ratePerAcre, 0);
  });
});
