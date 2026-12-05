import { describe, expect, it } from "vitest";

import {
  FUELS,
  generationsFor,
  getModel,
  isEngineCompatible,
  isEngineOfferedInBrazil,
  modelYearRange,
} from "@/lib/taxonomy";

import { RECALLS, RECALLS_SINCE, VOLVO_RECALLS_URL } from "./recalls";

/** Model years can run one year ahead of the calendar (a 2027 car sold in 2026). */
const LATEST_MODEL_YEAR = new Date().getUTCFullYear() + 1;

describe("recall campaigns", () => {
  it("have unique notice numbers, in order, with valid start dates", () => {
    const numbers = RECALLS.map((r) => r.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect([...numbers].sort()).toEqual(numbers);
    for (const r of RECALLS) {
      expect(r.number, r.number).toMatch(/^\d{5}$/);
      if (r.start !== null) {
        expect(r.start, r.number).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
        expect(Number(r.start.slice(0, 4)), r.number).toBeGreaterThanOrEqual(RECALLS_SINCE);
      }
      if (r.planned) expect(r.start, r.number).not.toBeNull();
      expect(r.vehicles.length, r.number).toBeGreaterThan(0);
    }
  });

  it("name models, years, engines and fuels the taxonomy has", () => {
    for (const r of RECALLS) {
      for (const v of r.vehicles) {
        const where = `${r.number} ${v.modelId}`;
        const model = getModel(v.modelId);
        expect(model, where).toBeDefined();
        expect(v.yearStart, where).toBeLessThanOrEqual(v.yearEnd);
        expect(v.yearEnd, where).toBeLessThanOrEqual(LATEST_MODEL_YEAR);
        // Inside the model's years, and every year inside one of its generations.
        const range = modelYearRange(model!);
        expect(v.yearStart, where).toBeGreaterThanOrEqual(range.start);
        if (range.end !== null) expect(v.yearEnd, where).toBeLessThanOrEqual(range.end);
        for (let year = v.yearStart; year <= v.yearEnd; year++) {
          const gens = generationsFor(v.modelId, { min: year, max: year });
          expect(gens.length, `${where} ${year}`).toBeGreaterThan(0);
          expect(
            gens.some((g) => g.brazil !== false),
            `${where} ${year}`,
          ).toBe(true);
        }
        for (const engineId of v.engineIds ?? []) {
          const window = { min: v.yearStart, max: v.yearEnd };
          expect(isEngineCompatible(engineId, v.modelId, window), `${where} ${engineId}`).toBe(
            true,
          );
          expect(isEngineOfferedInBrazil(engineId, v.modelId, window), `${where} ${engineId}`).toBe(
            true,
          );
        }
        for (const fuel of v.fuels ?? []) expect(FUELS, where).toContain(fuel);
        if (v.engineIds || v.fuels) expect(v.only, where).toBeTruthy();
        if (v.units !== undefined) {
          expect(v.units, where).toBeGreaterThanOrEqual(1);
          expect(v.units, where).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it("are summaries in our own words, without market data or contact details", () => {
    for (const r of RECALLS) {
      const text = [
        r.part,
        r.problem,
        r.repair,
        r.meanwhile ?? "",
        ...r.vehicles.map((v) => v.only ?? ""),
      ].join(" ");
      expect(text, r.number).not.toMatch(/R\$|FIPE|preço|desvaloriz|0800|@|https?:|www\./i);
      // Full sentences, kept short enough to read in the guide.
      for (const sentence of [r.problem, r.repair, r.meanwhile].filter(Boolean)) {
        expect(sentence!.endsWith("."), r.number).toBe(true);
        expect(sentence!.length, r.number).toBeLessThanOrEqual(260);
      }
      expect(r.part.length, r.number).toBeLessThanOrEqual(45);
    }
  });

  it("link to the official recall page", () => {
    expect(VOLVO_RECALLS_URL).toMatch(/^https:\/\/www\.volvocars\.com\/br\//);
  });
});
