import { describe, expect, it } from "vitest";

import { listingPageTitle, placePhrase, usedWord } from "./titles";

const NOW = new Date("2026-12-12T15:00:00-03:00");

describe("listing page titles", () => {
  it("says usado or seminovo by the model year", () => {
    expect(usedWord(2019, NOW)).toBe("usado");
    expect(usedWord(2023, NOW)).toBe("usado");
    expect(usedWord(2024, NOW)).toBe("seminovo");
    expect(usedWord(2027, NOW)).toBe("seminovo");
    expect(usedWord(null, NOW)).toBe("usado");
    // New Year's Eve at 22h in Brazil is still the old year.
    expect(usedWord(2025, new Date("2027-01-01T00:30:00Z"))).toBe("seminovo");
  });

  it("names the place with the right preposition", () => {
    expect(placePhrase("Curitiba", "PR")).toBe("em Curitiba, PR");
    expect(placePhrase(null, "PR")).toBe("no Paraná");
    expect(placePhrase(null, "BA")).toBe("na Bahia");
    expect(placePhrase("Campinas", null)).toBe("em Campinas");
    expect(placePhrase(null, null)).toBe("");
  });

  it("joins name, years, condition and place", () => {
    expect(
      listingPageTitle(
        { name: "XC60 T8 Inscription", yearFab: 2019, yearModel: 2020, city: "Curitiba", uf: "PR" },
        NOW,
      ),
    ).toBe("Volvo XC60 T8 Inscription 2019/2020 usado em Curitiba, PR");
    expect(
      listingPageTitle(
        { name: "EX30 Ultra", yearFab: 2025, yearModel: 2025, city: null, uf: "RS" },
        NOW,
      ),
    ).toBe("Volvo EX30 Ultra 2025 seminovo no Rio Grande do Sul");
    expect(
      listingPageTitle({ name: "XC90", yearFab: null, yearModel: null, city: null, uf: null }, NOW),
    ).toBe("Volvo XC90 usado");
  });
});
