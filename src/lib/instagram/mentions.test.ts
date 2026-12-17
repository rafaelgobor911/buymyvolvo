import { describe, expect, it } from "vitest";

import { captionMentions, suggestibleHandle, typedHandle } from "./mentions";

describe("captionMentions", () => {
  it("reads the accounts a caption mentions, once each, without the trailing period", () => {
    expect(
      captionMentions(
        "XC60 T8 2021 na @Nordica.Veiculos! Fotos: @foto_carros. Fale com a @nordica.veiculos.",
      ),
    ).toEqual(["nordica.veiculos", "foto_carros"]);
  });

  it("ignores e-mails, glued text, invalid and over-long handles", () => {
    expect(
      captionMentions(
        "contato@loja.com.br, a@@b, @.ponto, @dois..pontos, @2020, @" + "x".repeat(31) + " fim",
      ),
    ).toEqual([]);
  });

  it("never suggests the site, Made by Sweden or Volvo's official accounts", () => {
    expect(
      captionMentions(
        "Visto no @buymyvolvo e na @madebysweden.br, padrão @volvocars @volvocarsbrasil @volvo_car_br",
      ),
    ).toEqual([]);
    // A dealer or a shop with "volvo" in the name is still a seller.
    expect(captionMentions("Revisado na @volvo.dahruj e @garagemvolvo")).toEqual([
      "volvo.dahruj",
      "garagemvolvo",
    ]);
  });

  it("normalizes a single handle", () => {
    expect(suggestibleHandle("Loja.X.")).toBe("loja.x");
    expect(suggestibleHandle("buymyvolvo")).toBeNull();
    expect(suggestibleHandle("minha.loja", "minha.loja")).toBeNull();
  });
});

describe("typedHandle", () => {
  it("reads an @, a bare name or the profile link", () => {
    expect(typedHandle(" @Loja.X ")).toEqual({ handle: "loja.x" });
    expect(typedHandle("loja_y.")).toEqual({ handle: "loja_y" });
    expect(typedHandle("https://www.instagram.com/Loja.Z/?hl=pt-br")).toEqual({ handle: "loja.z" });
    expect(typedHandle("instagram.com/loja.w")).toEqual({ handle: "loja.w" });
  });

  it("explains what is wrong", () => {
    expect(typedHandle("  ")).toEqual({ error: "Digite o @ de quem postou." });
    expect(typedHandle("https://www.instagram.com/p/DgxOrEPATYR/")).toMatchObject({
      error: expect.stringContaining("link do post"),
    });
    for (const bad of ["loja x", ".loja", "lo..ja", "2020", "x".repeat(31), "lojá"]) {
      expect(typedHandle(bad)).toMatchObject({ error: expect.stringContaining("não parece") });
    }
    for (const never of ["@buymyvolvo", "madebysweden", "volvocarsbrasil"]) {
      expect(typedHandle(never)).toMatchObject({ error: expect.stringContaining("não entra") });
    }
  });
});
