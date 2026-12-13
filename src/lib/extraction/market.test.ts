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

describe("brazilMarket: India and Turkey (Phase 16)", () => {
  it("holds Indian ads: rupees, lakh grouping, Indian wording, a 10-digit mobile and AC", () => {
    for (const caption of [
      "Volvo XC60 Inscription 2020, 90 km driven, 1st owner, AC, sunroof. Rs 42,50,000. Call 9876543210",
      "Volvo XC60 D4 2019 single owner, insurance valid till 2027, ₹ 38 lakh, Indore",
      "VOLVO XC40 R-DESIGN 2021 | 30,000 KMS DRIVEN | FULLY LOADED | AC | PRICE 19,90,000 | 9425012345",
      "Volvo XC90 2020 for sale in Mumbai, RTO MH-02, well maintained",
    ]) {
      const check = brazilMarket(caption, { origin: "hashtag" });
      expect(check.brazil, caption).toBe(false);
      expect(check.foreign.length, caption).toBeGreaterThan(0);
    }
  });

  it("holds Turkish ads: lira, Turkish letters and words, Turkish places", () => {
    for (const caption of [
      "Volvo XC90 B5 Inscription 2020 hatasız boyasız, 4.850.000 TL, Gaziemir İzmir",
      "Sahibinden satılık Volvo XC60 2019, değişensiz, takas olur",
      "Volvo S90 2021 otomobil, tramer yok, 2.100.000 ₺",
    ]) {
      const check = brazilMarket(caption, { origin: "hashtag" });
      expect(check.brazil, caption).toBe(false);
      expect(check.foreign.length, caption).toBeGreaterThan(0);
    }
  });

  it("does not read AC (air conditioning) as Acre, nor an old-format mobile as Brazilian", () => {
    expect(brazilMarket("Volvo XC60 2019 automatic, AC, sunroof").evidence).not.toContain("estado");
    expect(brazilMarket("Volvo XC60 2019 automático. 9876543210").evidence).not.toContain(
      "telefone",
    );
    // Acre still counts by name or by its capital.
    expect(brazilMarket("Volvo XC60 2019, Rio Branco/AC").brazil).toBe(true);
    expect(brazilMarket("Volvo XC60 2019 no Acre").brazil).toBe(true);
  });

  it("in a caption written in capitals, a state code counts only when marked", () => {
    expect(brazilMarket("VOLVO XC60 2019 READY TO GO, AM PICKUP").evidence).not.toContain("estado");
    expect(brazilMarket("VOLVO XC60 T5 2019 COMPLETO, CAMPINAS - SP").brazil).toBe(true);
    expect(brazilMarket("VOLVO XC60 T5 2019 COMPLETO, REVISADO (SP)").brazil).toBe(true);
  });

  it("keeps the Brazilian shapes: mobiles with the 9, landlines split 4-4, lowercase marked states", () => {
    for (const caption of [
      "XC60 2019 completo, chama no 41999990000",
      "XC60 2019 completo, loja (41) 3333-4444",
      "XC60 2019 completo, estamos em curitiba/pr",
      "XC60 2019 completo, retirada em sp",
      "XC60 2019 completo, Belém do Pará",
      "XC60 2019 completo, Minas Gerais",
    ]) {
      expect(brazilMarket(caption, { origin: "hashtag" }).brazil, caption).toBe(true);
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
