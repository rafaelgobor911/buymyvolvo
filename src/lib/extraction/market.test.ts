import { describe, expect, it } from "vitest";

import { brazilMarket, marketNote } from "./market";
import { prefilter } from "./prefilter";

describe("brazilMarket", () => {
  it("accepts Brazilian ads: R$, +55, a BR phone, a city or state, Brazilian-only words", () => {
    for (const caption of [
      "Volvo XC60 T8 2021, 40 mil km. R$ 289.900. Chama no whats",
      "XC40 2022 único dono, +55 41 99999-0000",
      "Vendo XC60 2019 completo, aceito troca. (41) 99999-0000",
      "V40 T4 2016 impecável, revisado, Curitiba",
      "XC90 2020 Inscription, IPVA 2026 pago, laudo cautelar aprovado",
      "Volvo S60 2018 em SP, 60 mil km",
    ]) {
      expect(brazilMarket(caption).brazil, caption).toBe(true);
    }
  });

  it("holds ads in other currencies, with other country codes, languages or places", () => {
    for (const caption of [
      "Volvo XC60 2018, 80.000 km, € 24.900, matrícula portuguesa",
      "Vendo Volvo XC40 2021 único dueño, permuto, u$d 32.000. 11 2345-6789",
      "Volvo XC90 2019, impecable, papeles al día, Buenos Aires",
      "Volvo V60 2017 vendesi, prezzo trattabile, tagliandi Volvo",
      "Volvo XC60 for sale, 45,000 miles, one owner",
      "Volvo XC40 2020 à venda, +351 912 345 678, Lisboa",
      "Viatura Volvo XC60 2019 gasóleo, Luanda, 18.000.000 Kz",
      "Se vende Volvo S60 2017 en Montevideo, +598 99 123 456",
    ]) {
      const check = brazilMarket(caption);
      expect(check.brazil, caption).toBe(false);
      expect(check.foreign.length, caption).toBeGreaterThan(0);
      expect(marketNote(check)).toMatch(/^Pode não ser um anúncio do Brasil/);
    }
  });

  it("asks for some sign of Brazil when nothing is foreign", () => {
    const check = brazilMarket("Volvo XC60 2019 completo, aceito propostas");
    expect(check.brazil).toBe(false);
    expect(marketNote(check)).toMatch(/^Nenhum sinal/);
  });

  it("trusts registered shops and R$ over foreign-sounding words, but never a foreign currency", () => {
    expect(brazilMarket("Volvo XC60 2019 impecable", { origin: "business_discovery" }).brazil).toBe(
      true,
    );
    expect(brazilMarket("Volvo XC60 2019 único dueño, R$ 150 mil").brazil).toBe(true);
    expect(brazilMarket("Volvo XC60 2019, € 24.900", { origin: "business_discovery" }).brazil).toBe(
      false,
    );
  });

  it("does not mistake Brazilian words for foreign ones", () => {
    for (const caption of [
      "XC60 2019, carro de retomada, usa gasolina, 70 mil km. R$ 150 mil",
      "XC40 2021, Porto Alegre/RS, (51) 99999-0000",
      "V60 2018 em Santiago (RS), revisado, (55) 99999-0000",
    ]) {
      expect(brazilMarket(caption).brazil, caption).toBe(true);
    }
  });
});

describe("prefilter with the market check", () => {
  it("drops hashtag posts that look foreign even with a phone shaped like a DDD one", () => {
    const caption = "Vendo Volvo XC40 2021 único dueño, permuto. Consultas 11 2345-6789";
    expect(prefilter(caption).pass).toBe(true);
    expect(prefilter(caption, { origin: "hashtag" })).toMatchObject({
      pass: false,
      reason: "not_brazil",
    });
    expect(
      prefilter("Vendo Volvo XC60 2019, R$ 150 mil, (41) 99999-0000", { origin: "hashtag" }).pass,
    ).toBe(true);
  });
});
