import { describe, expect, it } from "vitest";

import { followupMessage, formatPhoneBR, isAnswerResult, joinPt } from "./followup";

const base = { site: "Buy My Volvo", host: "buymyvolvo.com.br" };

describe("followupMessage", () => {
  it("asks about one listing with one contact", () => {
    expect(
      followupMessage({
        ...base,
        cars: [{ title: "Volvo XC60 T8 R-Design 2020", refs: ["VX-ABCDE"] }],
      }),
    ).toBe(
      "Olá! Aqui é do Buy My Volvo (buymyvolvo.com.br), o site que reúne anúncios de Volvo seminovos. " +
        "Nos últimos dias, um comprador clicou no seu anúncio do Volvo XC60 T8 R-Design 2020 (ref. VX-ABCDE) para falar com você. " +
        "Conseguiu vender? Se vendeu para alguém que veio do site, a mensagem da pessoa trazia esse código. " +
        "Se não quiser o anúncio no site, é só avisar. Obrigado!",
    );
  });

  it("counts every contact and lists each listing with its codes", () => {
    const text = followupMessage({
      ...base,
      cars: [
        { title: "Volvo XC60 T8 2020", refs: ["VX-AAAAA"] },
        { title: "Volvo XC90 D5 2018", refs: ["VX-BBBBB", "VX-CCCCC"] },
      ],
    });
    expect(text).toContain(
      "3 compradores clicaram nos seus anúncios do Volvo XC60 T8 2020 (ref. VX-AAAAA) e do Volvo XC90 D5 2018 (ref. VX-BBBBB, VX-CCCCC) para falar com você.",
    );
    expect(text).toContain("Conseguiu vender algum deles?");
    expect(text).toContain("trazia um desses códigos");
    expect(text).toContain("Se não quiser os anúncios no site");
  });

  it("uses the plural for several contacts on one listing", () => {
    const text = followupMessage({
      ...base,
      cars: [{ title: "Volvo EX30 2024", refs: ["VX-AAAAA", "VX-BBBBB"] }],
    });
    expect(text).toContain("2 compradores clicaram no seu anúncio do Volvo EX30 2024");
    expect(text).toContain("Conseguiu vender?");
  });

  it("refuses an empty list", () => {
    expect(() => followupMessage({ ...base, cars: [{ title: "x", refs: [] }] })).toThrow();
  });
});

describe("helpers", () => {
  it("formats Brazilian phones and keeps the others", () => {
    expect(formatPhoneBR("+5511912345678")).toBe("(11) 91234-5678");
    expect(formatPhoneBR("+554133334444")).toBe("(41) 3333-4444");
    expect(formatPhoneBR("+351912345678")).toBe("+351912345678");
  });

  it("joins in Portuguese", () => {
    expect(joinPt(["a"])).toBe("a");
    expect(joinPt(["a", "b"])).toBe("a e b");
    expect(joinPt(["a", "b", "c"])).toBe("a, b e c");
  });

  it("accepts only the answers the admin can pick", () => {
    expect(isAnswerResult("sold_via_site")).toBe(true);
    expect(isAnswerResult("dismissed")).toBe(false);
    expect(isAnswerResult("x")).toBe(false);
  });
});
