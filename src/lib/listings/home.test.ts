import { describe, expect, it } from "vitest";

import { splitHomeListings } from "./home";

const post = (code: string) => `https://www.instagram.com/p/${code}/`;
const listing = (id: string, postPermalink: string | null = null) => ({ id, postPermalink });

describe("splitHomeListings", () => {
  it("puts the newest listings with a post in the carousel and the rest in the grid", () => {
    const listings = [
      listing("a"),
      listing("b", post("BBBBB1")),
      listing("c", post("CCCCC1")),
      listing("d"),
      listing("e", post("EEEEE1")),
    ];
    const { carousel, recent } = splitHomeListings(listings, { slides: 2, recent: 3 });
    expect(carousel.map((l) => l.id)).toEqual(["b", "c"]);
    expect(recent.map((l) => l.id)).toEqual(["a", "d", "e"]);
  });

  it("ignores links that cannot be embedded", () => {
    const listings = [
      listing("a", "https://example.com/p/AAAAA1/"),
      listing("b", "https://www.instagram.com/anuncios/"),
      listing("c", post("CCCCC1")),
    ];
    const { carousel, recent } = splitHomeListings(listings);
    expect(carousel.map((l) => l.id)).toEqual(["c"]);
    expect(recent.map((l) => l.id)).toEqual(["a", "b"]);
  });

  it("without posts, the carousel is empty and the grid keeps the newest", () => {
    const listings = ["a", "b", "c", "d", "e", "f", "g"].map((id) => listing(id));
    const { carousel, recent } = splitHomeListings(listings);
    expect(carousel).toEqual([]);
    expect(recent.map((l) => l.id)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});
