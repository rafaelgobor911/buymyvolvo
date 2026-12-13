import { describe, expect, it } from "vitest";

import { captionMentions, suggestibleHandle } from "./mentions";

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
