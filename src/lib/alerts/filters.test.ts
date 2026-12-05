import { describe, expect, it } from "vitest";

import {
  alertFilters,
  alertLabel,
  alertSearchPath,
  canonicalAlertParams,
  maskEmail,
} from "./filters";
import { alertCode, alertIdFromCode } from "./token";

describe("alert filters", () => {
  it("turns free text into explicit parameters that mean the same search", () => {
    const params = canonicalAlertParams({ q: "xc60 t8 até 250 mil em sp", ordem: "menor-preco" });
    expect(params).toMatchObject({ modelo: "xc60", motor: "t8", preco_max: "250000", uf: "SP" });
    expect(params).not.toHaveProperty("ordem");
    expect(params).not.toHaveProperty("q");
    const f = alertFilters(params);
    expect(f.modelIds).toEqual(["xc60"]);
    expect(f.priceMax).toBe(250000);
  });

  it("drops what is not a valid filter", () => {
    expect(canonicalAlertParams({ modelo: "xc60,naoexiste", uf: "XX", ano_min: "abc" })).toEqual({
      modelo: "xc60",
    });
  });

  it("keeps a model with its variants and labels it like the search chips", () => {
    const params = canonicalAlertParams({ q: "v40 2015 a 2018" });
    expect(params.modelo?.split(",")).toContain("v40");
    expect(alertLabel(params)).toMatch(
      /^V40 \(inclui Cross Country\) · A partir de 2015 · Até 2018$/,
    );
    expect(alertLabel({})).toBe("Qualquer Volvo");
  });

  it("links to the same search on the site", () => {
    expect(alertSearchPath({ modelo: "xc60", uf: "PR" })).toBe("/busca?modelo=xc60&uf=PR");
    expect(alertSearchPath({})).toBe("/busca");
  });

  it("masks the address on pages", () => {
    expect(maskEmail("rafael@example.com")).toBe("r•••••@example.com");
    expect(maskEmail("a@b.co")).toBe("a••@b.co");
  });
});

describe("alert codes", () => {
  const id = "4b0c9d2e-1f3a-4c5b-9d6e-7f8091a2b3c4";

  it("accepts its own signature and nothing else", () => {
    const code = alertCode("chave", id);
    expect(alertIdFromCode("chave", code)).toBe(id);
    expect(alertIdFromCode("outra-chave", code)).toBeNull();
    expect(alertIdFromCode("chave", `${id}.${"A".repeat(22)}`)).toBeNull();
    expect(alertIdFromCode("chave", "lixo")).toBeNull();
  });
});
