import { describe, expect, it } from "vitest";

import type { Fuel } from "@/lib/taxonomy";

import { fewUnitsText, listingRecalls, recallStartText } from "./recalls";

const car = (
  modelId: string,
  yearModel: number | null,
  engineId: string | null,
  fuel: Fuel | null,
) => listingRecalls({ modelId, yearModel, engineId, fuel });
const numbers = (r: ReturnType<typeof listingRecalls>) => r!.items.map((i) => i.number);

describe("recalls of a listed car", () => {
  it("match the model and the model year, newest notice first", () => {
    const xc90 = car("xc90", 2020, "t8", "hibrido_plugin")!;
    expect(numbers(xc90)).toEqual(["00033", "00032", "00030", "00025", "00017", "00012"]);
    // One XC90 2020 alone was called in 00020: a line, not an item.
    expect(xc90.fewUnits).toBe("Outra campanha atingiu um único carro (comunicado 00020).");
    expect(xc90.otherEngines).toBe(0);
    // The year counts: 00011 is the 2017 diesel.
    expect(numbers(car("xc90", 2019, "d5", "diesel"))).not.toContain("00011");
    expect(numbers(car("xc90", 2017, null, "diesel"))).toContain("00011");
  });

  it("leave out campaigns for another engine or fuel, and keep the limit when the listing does not say", () => {
    // A gasoline XC60 is not in the T8 campaigns.
    const t5 = car("xc60", 2020, "t5", "gasolina")!;
    expect(numbers(t5)).not.toContain("00032");
    expect(t5.otherEngines).toBeGreaterThan(0);
    // Without engine or fuel, the T8 campaign stays, saying who it is for.
    const unknown = car("xc60", 2020, null, null)!;
    expect(unknown.items.find((i) => i.number === "00032")?.only).toBe("híbridos plug-in (T8)");
    // The fuel comes from the engine when the listing has only the engine.
    expect(numbers(car("xc60", 2020, "t8", null))).toContain("00032");
    // The electric XC40 has its campaigns; the plug-in of the same year does not.
    expect(numbers(car("xc40", 2022, "twin-motor", "eletrico"))).toEqual(["00033", "00022"]);
    const plugin = car("xc40", 2023, "t5", "hibrido_plugin")!;
    expect(plugin.items).toEqual([]);
    expect(plugin.otherEngines).toBeGreaterThan(0);
    // The EX40 2024 is the XC40 2024 the notice 00026 names (owner, 06/12/2026).
    expect(numbers(car("ex40", 2024, "single-motor", "eletrico"))).toEqual(["00033", "00026"]);
  });

  it("always show limits the taxonomy cannot check", () => {
    const excellence = car("xc90", 2019, "t8", "hibrido_plugin")!.items.find(
      (i) => i.number === "00017",
    );
    expect(excellence?.only).toBe("versão Excellence");
    const armored = car("xc90", 2024, "t8", "hibrido_plugin")!.items.find(
      (i) => i.number === "00028",
    );
    expect(armored?.only).toBe("blindados pela Carbon");
  });

  it("say nothing without a model year, and nothing when no notice has the car", () => {
    expect(car("xc90", null, "t8", "hibrido_plugin")).toBeNull();
    expect(car("s60", 2019, "t5", "gasolina")).toEqual({
      items: [],
      fewUnits: null,
      otherEngines: 0,
    });
  });
});

describe("recall texts", () => {
  it("group the campaigns of one to four cars in a single line", () => {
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
    expect(fewUnitsText([{ number: "00020", units: 1 }], true, "")).toBe(
      "Outra campanha atingiu um único carro (comunicado 00020).",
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
