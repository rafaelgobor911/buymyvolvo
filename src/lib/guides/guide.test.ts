import { describe, expect, it } from "vitest";

import { GUIDES } from "@/content/guides";
import { getModel, isSoldInBrazil } from "@/lib/taxonomy";

import { guideBySlug, guideFacts, guidePath, guideTitle, reviewedGuideFor } from "./guide";

const guide = (slug: string) => guideBySlug(slug)!;
const engineNames = (slug: string) =>
  guideFacts(guide(slug)).engineGroups.flatMap((g) => g.items.map((e) => e.name));

describe("model guides", () => {
  it("cover the four models the owner chose, all sold in Brazil", () => {
    expect(GUIDES.map((g) => g.slug)).toEqual(["xc60", "xc40", "xc90", "v40"]);
    for (const g of GUIDES) {
      expect(g.slug).toMatch(/^[a-z0-9-]+$/);
      for (const id of g.modelIds) expect(isSoldInBrazil("model", id), id).toBe(true);
      // Notes only for generations of the guide's own models.
      const genIds = g.modelIds.flatMap((id) => getModel(id)!.generations.map((x) => x.id));
      for (const id of Object.keys(g.generationNotes)) expect(genIds, id).toContain(id);
    }
  });

  it("keep market data out of the editorial texts", () => {
    for (const g of GUIDES) {
      const text = [...g.intro, ...Object.values(g.generationNotes)]
        .join(" ")
        .replace(/100% elétric/g, "");
      expect(text).not.toMatch(/R\$|FIPE|desvaloriza|\d+\s?%|mais vendid|mais procurad/i);
    }
  });

  it("builds the facts from the taxonomy", () => {
    const xc60 = guideFacts(guide("xc60"));
    expect(xc60.body).toBe("SUV");
    expect(xc60.years).toBe("desde 2009");
    expect(xc60.generations.map((g) => g.name)).toEqual(["XC60 1ª geração", "XC60 2ª geração"]);
    const engines = xc60.engineGroups.flatMap((g) => g.items);
    // Never sold here: out of the guide.
    expect(engines.map((e) => e.name)).not.toContain("B5");
    // The T8 only fits the second generation; the D5 has its years in Brazil.
    expect(engines.find((e) => e.name === "T8")!.generations).toEqual(["XC60 2ª geração"]);
    expect(engines.find((e) => e.name === "D5")!.years).toBe("2015 a 2020");
    expect(xc60.trimEras.map((e) => e.label)).toEqual(["Lançadas até 2022", "Lançadas desde 2023"]);
    expect(xc60.trimNote).toContain("Em 2023, a Volvo trocou os nomes das versões.");
    expect(xc60.checklist.at(-1)).toMatch(/vistoria cautelar/);
  });

  it("gives the EX40 only electric engines and marks what was XC40 only", () => {
    const facts = guideFacts(guide("xc40"));
    const t4 = facts.engineGroups.flatMap((g) => g.items).find((e) => e.name === "T4")!;
    expect(t4.generations).toEqual(["XC40"]);
    const electric = facts.engineGroups.find((g) => g.label === "Elétrico")!;
    expect(electric.items.map((e) => e.name)).toEqual(["Single Motor", "Twin Motor"]);
    expect(electric.items.every((e) => e.generations.length === 0)).toBe(true);
    const momentum = facts.trimEras.flatMap((e) => e.items).find((t) => t.name === "Momentum")!;
    expect(momentum.onlyIn).toEqual(["XC40"]);
  });

  it("says when a generation has no engine in the taxonomy", () => {
    const v40 = guideFacts(guide("v40"));
    expect(v40.generationsWithoutEngines).toEqual(["V40 1ª geração (perua)"]);
    expect(v40.body).toBe("Perua e hatch");
    expect(engineNames("v40")).toEqual(["T3", "T4", "T5"]);
  });

  it("searches the base models (the V40 already includes the Cross Country)", () => {
    expect(guideFacts(guide("v40")).searchParams).toEqual({ modelo: "v40" });
    expect(guideFacts(guide("xc40")).searchParams).toEqual({ modelo: "xc40,ex40" });
    expect(guideFacts(guide("xc40")).landingLinks.map((l) => l.path)).toEqual([
      "/volvo/xc40",
      "/volvo/ex40",
    ]);
  });

  it("names, paths and links only to reviewed guides", () => {
    expect(guideTitle(guide("xc90"))).toBe("Guia do Volvo XC90 usado");
    expect(guidePath(guide("xc40"))).toBe("/guia/xc40");
    expect(guideBySlug("xc70")).toBeUndefined();
    // Variants find the guide of their parent, and drafts are never linked.
    const linked = reviewedGuideFor("v40-cc");
    expect(linked).toBe(reviewedGuideFor("v40"));
    if (!guide("v40").reviewed) expect(linked).toBeUndefined();
  });
});
