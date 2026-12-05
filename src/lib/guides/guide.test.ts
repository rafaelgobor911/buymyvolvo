import { describe, expect, it } from "vitest";

import { GUIDES } from "@/content/guides";
import { getModel, isSoldInBrazil } from "@/lib/taxonomy";

import {
  fewUnitsText,
  guideBySlug,
  guideFacts,
  guidePath,
  guideTitle,
  recallStartText,
  reviewedGuideFor,
  taxonomyEnginesOf,
} from "./guide";

const guide = (slug: string) => guideBySlug(slug)!;
/** Engine names by generation id. */
const enginesByGen = (slug: string) =>
  Object.fromEntries(
    guideFacts(guide(slug)).engineGenerations.map((g) => [g.id, g.engines.map((e) => e.name)]),
  );
const engine = (slug: string, genId: string, name: string) =>
  guideFacts(guide(slug))
    .engineGenerations.find((g) => g.id === genId)!
    .engines.find((e) => e.name === name)!;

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
      const text = [
        ...g.intro,
        ...Object.values(g.generationNotes),
        ...Object.values(g.engines ?? {}).flatMap((list) => list.flatMap((e) => e.notes ?? [])),
        ...Object.values(g.engineNotes ?? {}),
        g.trimNote ?? "",
      ]
        .join(" ")
        .replace(/100% elétric/g, "");
      expect(text).not.toMatch(/R\$|FIPE|desvaloriza|\d+\s?%|mais vendid|mais procurad/i);
    }
  });

  it("keep the curated engine lists in line with the taxonomy", () => {
    for (const g of GUIDES) {
      const gens = g.modelIds.flatMap((id) =>
        getModel(id)!.generations.map((gen) => ({ model: getModel(id)!, gen })),
      );
      for (const id of [...Object.keys(g.engines ?? {}), ...Object.keys(g.engineNotes ?? {})]) {
        expect(
          gens.map((x) => x.gen.id),
          `${g.slug}: ${id}`,
        ).toContain(id);
      }
      for (const [genId, list] of Object.entries(g.engines ?? {})) {
        const offered = taxonomyEnginesOf(gens.find((x) => x.gen.id === genId)!).map(
          (o) => o.engine.id,
        );
        const curated = list.flatMap((e) => (e.engineId ? [e.engineId] : []));
        // Every engine the taxonomy offers the generation in Brazil, and nothing else.
        expect([...curated].sort(), `${g.slug} ${genId}`).toEqual([...offered].sort());
        // Engines outside the taxonomy need a name; taxonomy ones take theirs from it.
        for (const e of list) expect(!!e.engineId !== !!e.name, `${g.slug} ${genId}`).toBe(true);
      }
    }
  });

  it("builds the facts from the taxonomy", () => {
    const xc60 = guideFacts(guide("xc60"));
    expect(xc60.body).toBe("SUV");
    expect(xc60.years).toBe("desde 2009");
    expect(xc60.generations.map((g) => g.name)).toEqual(["XC60 1ª geração", "XC60 2ª geração"]);
    expect(xc60.fuels).toEqual(["Gasolina", "Diesel", "Híbrido plug-in"]);
    expect(xc60.trimEras.map((e) => e.label)).toEqual(["Lançadas até 2022", "Lançadas desde 2023"]);
    expect(xc60.trimNote).toContain("Em 2023, a Volvo trocou os nomes das versões.");
    expect(xc60.checklist.at(-1)).toMatch(/vistoria cautelar/);
  });

  it("lists the engines of each generation, with the years in Brazil when narrower", () => {
    // Owner, 05/12/2026: the T6 only in the 1st generation; never sold here (B5) stays out.
    expect(enginesByGen("xc60")).toEqual({
      "xc60-1": ["T5", "T6", "D5"],
      "xc60-2": ["T5", "T8", "D5"],
    });
    expect(engine("xc60", "xc60-1", "D5").years).toBe("2015 a 2017");
    expect(engine("xc60", "xc60-2", "D5").years).toBe("2018 a 2020");
    expect(engine("xc60", "xc60-1", "T6").years).toBeNull();
    // Two mechanics under the T5 name, and a fuel narrowed for the model.
    expect(engine("xc60", "xc60-1", "T5").notes).toHaveLength(2);
    expect(engine("xc60", "xc60-1", "T5").explanation).toBe("Motor a gasolina");
  });

  it("gives the XC40 the electric years and codes, and the EX40 only electric engines", () => {
    const xc40 = enginesByGen("xc40");
    expect(xc40).toEqual({
      xc40: ["T4", "T5", "Twin Motor", "Single Motor"],
      ex40: ["Single Motor", "Twin Motor"],
    });
    expect(engine("xc40", "xc40", "Twin Motor").years).toBe("desde 2022");
    expect(engine("xc40", "xc40", "Twin Motor").notes.join(" ")).toContain("P8");
    expect(engine("xc40", "xc40", "Single Motor").years).toBe("desde 2023");
    expect(engine("xc40", "xc40", "Single Motor").notes.join(" ")).toContain("P6");
    const momentum = guideFacts(guide("xc40"))
      .trimEras.flatMap((e) => e.items)
      .find((t) => t.name === "Momentum")!;
    expect(momentum.onlyIn).toEqual(["XC40"]);
  });

  it("shows engines outside the taxonomy and says the XC90 never had the T5", () => {
    const facts = guideFacts(guide("xc90"));
    expect(enginesByGen("xc90")).toEqual({
      "xc90-1": ["3.2", "T6", "V8"],
      "xc90-2": ["T6", "T8", "D5"],
    });
    expect(engine("xc90", "xc90-1", "3.2")).toMatchObject({
      id: null,
      explanation: "Motor a gasolina",
    });
    expect(facts.engineGenerations[0]!.note).toMatch(/não teve o motor T5/);
    expect(facts.generationsWithoutEngines).toEqual([]);
    // Owner: no Dynamic or Kinetic on the XC90.
    const trims = facts.trimEras.flatMap((e) => e.items.map((t) => t.name));
    expect(trims).not.toContain("Dynamic");
    expect(trims).not.toContain("Kinetic");
    expect(facts.trimNote).toMatch(/Momentum era a versão de entrada/);
  });

  it("gives the V40 perua its engines and keeps the T3 off the Cross Country", () => {
    const v40 = guideFacts(guide("v40"));
    expect(v40.body).toBe("Perua e hatch");
    expect(v40.fuels).toEqual(["Gasolina"]);
    expect(v40.generationsWithoutEngines).toEqual([]);
    expect(enginesByGen("v40")).toEqual({
      "v40-1": ["2.0", "2.0 Turbo", "T4"],
      "v40-2": ["T3", "T4", "T5"],
      "v40-cc": ["T4", "T5"],
    });
    expect(engine("v40", "v40-2", "T3").years).toBe("2015 a 2017");
    expect(v40.generations[0]!.note).toBe("Perua média.");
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

describe("recalls in the guides", () => {
  const recallsOf = (slug: string, genId: string) =>
    guideFacts(guide(slug)).recalls.find((g) => g.id === genId)!;

  it("list each generation's campaigns, newest first, with the years cut to it", () => {
    const xc90 = recallsOf("xc90", "xc90-2");
    const numbers = xc90.items.map((r) => r.number);
    expect([...numbers].sort().reverse()).toEqual(numbers);
    const belts = xc90.items.find((r) => r.number === "00025")!;
    expect(belts.part).toBe("Cintos da 2ª fileira");
    expect(belts.years).toBe("2015 a 2024");
    expect(xc90.items.find((r) => r.number === "00017")!.only).toBe("versão Excellence");
    // The 1st generation has no notice since 2016: said on the page, not hidden.
    expect(recallsOf("xc90", "xc90-1")).toMatchObject({ items: [], fewUnits: null });
    // A campaign of several models shows up in each guide with its own years.
    expect(recallsOf("xc60", "xc60-1").items.map((r) => [r.number, r.years])).toContainEqual([
      "00019",
      "2013 a 2016",
    ]);
    expect(recallsOf("v40", "v40-cc").items.map((r) => r.number)).toEqual(["00019"]);
  });

  it("group the campaigns of one to four cars in a single line", () => {
    const xc90 = recallsOf("xc90", "xc90-2");
    expect(xc90.items.map((r) => r.number)).not.toContain("00020");
    expect(xc90.fewUnits).toBe(
      "Outras duas campanhas atingiram um único carro desta geração cada uma (comunicados 00020 e 00024).",
    );
    expect(recallsOf("v40", "v40-2").fewUnits).toBe(
      "Outra campanha atingiu só dois carros desta geração (comunicado 00002).",
    );
    expect(
      fewUnitsText(
        [
          { number: "00002", units: 2 },
          { number: "00013", units: 3 },
        ],
        false,
      ),
    ).toBe(
      "Duas campanhas atingiram de dois a três carros desta geração cada uma (comunicados 00002 e 00013).",
    );
  });

  it("date the repairs as the notice does", () => {
    const campaign = (start: string | null, planned?: boolean) => ({
      number: "00099",
      start,
      planned,
      vehicles: [],
      part: "",
      problem: "",
      repair: "",
    });
    expect(recallStartText(campaign("2021-08-02"))).toBe("atendimento desde 02/08/2021");
    expect(recallStartText(campaign("2019-03"))).toBe("atendimento desde março de 2019");
    expect(recallStartText(campaign("2026-12-23", true))).toBe("reparos previstos para 23/12/2026");
    expect(recallStartText(campaign(null))).toBeNull();
  });
});
