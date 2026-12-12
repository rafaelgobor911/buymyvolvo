import { describe, expect, it } from "vitest";

import { unusualActiveListings } from "@/lib/jobs/hold-unusual";

import { joinNotes, percentile, priceCeiling, unusualValues } from "./unusual";

const NOW = new Date("2026-12-12T12:00:00-03:00");
const reais = (n: number) => n * 100;
/** Ten XC60 asking prices, R$ 100.000 to R$ 300.000. */
const XC60 = [100, 120, 150, 180, 200, 220, 240, 260, 280, 300].map((k) => reais(k * 1000));

describe("percentile", () => {
  it("interpolates like Postgres percentile_cont", () => {
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentile([10, 20, 30, 40, 50], 0.9)).toBe(46);
    expect(percentile([7], 0.9)).toBe(7);
    expect(percentile([], 0.9)).toBeNull();
    // Order of the input does not matter.
    expect(percentile([50, 10, 40, 20, 30], 0.9)).toBe(46);
  });
});

describe("priceCeiling", () => {
  it("is twice the 90th percentile, only with five or more prices", () => {
    expect(priceCeiling(XC60)).toBe(2 * reais(282_000));
    expect(priceCeiling(XC60.slice(0, 4))).toBeNull();
    expect(priceCeiling(XC60.slice(0, 5))).not.toBeNull();
  });
});

describe("unusualValues", () => {
  const listing = { priceCents: reais(239_900), km: 41_000, yearModel: 2020, modelName: "XC60" };

  it("lets a normal listing through", () => {
    expect(unusualValues(listing, XC60, NOW)).toEqual({ reasons: [], note: "" });
  });

  it("holds a price above twice the usual top of the model, with the reason", () => {
    const result = unusualValues({ ...listing, priceCents: reais(1_750_000) }, XC60, NOW);
    expect(result.reasons).toEqual(["price"]);
    // The currency format puts a no-break space after "R$".
    expect(result.note.replaceAll("\u00a0", " ")).toBe(
      "Preço fora do comum para o XC60: R$ 1.750.000 (os anúncios dele costumam ir até R$ 282.000).",
    );
    // Just under twice the usual top: fine.
    expect(unusualValues({ ...listing, priceCents: reais(564_000) }, XC60, NOW).reasons).toEqual(
      [],
    );
    expect(unusualValues({ ...listing, priceCents: reais(564_001) }, XC60, NOW).reasons).toEqual([
      "price",
    ]);
  });

  it("does not judge the price of a model with fewer than five prices", () => {
    expect(
      unusualValues({ ...listing, priceCents: reais(1_750_000) }, XC60.slice(0, 4), NOW).reasons,
    ).toEqual([]);
  });

  it("holds under 1,000 km on a car more than a year old", () => {
    const result = unusualValues({ ...listing, km: 20, yearModel: 2019 }, XC60, NOW);
    expect(result).toEqual({
      reasons: ["km"],
      note: "Km baixa demais para um carro 2019: 20 km.",
    });
    // Last year's model with 999 km: held; with 1,000 km: fine.
    expect(unusualValues({ ...listing, km: 999, yearModel: 2025 }, XC60, NOW).reasons).toEqual([
      "km",
    ]);
    expect(unusualValues({ ...listing, km: 1000, yearModel: 2025 }, XC60, NOW).reasons).toEqual([]);
  });

  it("lets a car of this year or the next with low km through", () => {
    expect(unusualValues({ ...listing, km: 0, yearModel: 2026 }, XC60, NOW).reasons).toEqual([]);
    expect(unusualValues({ ...listing, km: 0, yearModel: 2027 }, XC60, NOW).reasons).toEqual([]);
    // The year turns in Brazil's time: 1 January 01:00 in Brazil is already 2027.
    const newYear = new Date("2027-01-01T01:00:00-03:00");
    expect(unusualValues({ ...listing, km: 10, yearModel: 2026 }, XC60, newYear).reasons).toEqual([
      "km",
    ]);
    // 31 December 22:00 in Brazil (already 1 January in UTC): still 2026.
    const newYearEve = new Date("2026-12-31T22:00:00-03:00");
    expect(
      unusualValues({ ...listing, km: 10, yearModel: 2026 }, XC60, newYearEve).reasons,
    ).toEqual([]);
  });

  it("ignores missing values", () => {
    expect(
      unusualValues({ priceCents: null, km: null, yearModel: null, modelName: "XC60" }, XC60, NOW),
    ).toEqual({ reasons: [], note: "" });
    expect(unusualValues({ ...listing, km: 20, yearModel: null }, XC60, NOW).reasons).toEqual([]);
  });

  it("names both problems when both happen", () => {
    const result = unusualValues(
      { ...listing, priceCents: reais(1_750_000), km: 20, yearModel: 2019 },
      XC60,
      NOW,
    );
    expect(result.reasons).toEqual(["price", "km"]);
    expect(result.note).toMatch(/^Preço fora do comum .* Km baixa demais/);
  });
});

describe("joinNotes", () => {
  it("joins the notes that have text, or null", () => {
    expect(joinNotes("A.", "", null, "B.")).toBe("A. B.");
    expect(joinNotes("", undefined)).toBeNull();
  });
});

describe("unusualActiveListings (sweep)", () => {
  const row = (id: string, priceReais: number | null, extra: object = {}) => ({
    id,
    short_id: `c${id}`,
    model_id: "xc60",
    year_model: 2020,
    km: 40_000,
    price_cents: priceReais === null ? null : String(reais(priceReais)),
    repasse: false,
    review_note: null,
    candidate: true,
    ...extra,
  });
  const usual = XC60.map((cents, i) => row(`n${i}`, cents / 100));

  it("finds the listings out of the ordinary, against the model's other listings", () => {
    const rows = [
      ...usual,
      row("big", 1_750_000),
      row("low", 200_000, { km: 20, year_model: 2019 }),
    ];
    expect(unusualActiveListings(rows, NOW).map((h) => h.id)).toEqual(["big", "low"]);
  });

  it("skips listings a person vouched for, and leaves repasses out of the reference", () => {
    const rows = [
      ...usual,
      row("vouched", 1_750_000, { candidate: false }),
      // Repasses do not raise the reference.
      ...[1, 2, 3, 4, 5].map((i) => row(`r${i}`, 2_000_000, { repasse: true, candidate: false })),
      row("big", 1_000_000),
    ];
    expect(unusualActiveListings(rows, NOW).map((h) => h.id)).toEqual(["big"]);
  });

  it("does not judge a model with too few other listings", () => {
    const rows = [...usual.slice(0, 4), row("big", 1_750_000)];
    expect(unusualActiveListings(rows, NOW)).toEqual([]);
  });
});
