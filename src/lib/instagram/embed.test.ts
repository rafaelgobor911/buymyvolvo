import { describe, expect, it } from "vitest";

import { instagramEmbedUrl, instagramPostUrl, instagramProfileUrl } from "./embed";

describe("instagramEmbedUrl", () => {
  it("builds the embed address of posts, reels and IGTV, without the caption", () => {
    expect(instagramEmbedUrl("https://www.instagram.com/p/DAbc123xyz/")).toBe(
      "https://www.instagram.com/p/DAbc123xyz/embed/",
    );
    expect(instagramEmbedUrl("https://instagram.com/reel/C9_x-Yz12/?igsh=abc")).toBe(
      "https://www.instagram.com/reel/C9_x-Yz12/embed/",
    );
    expect(instagramEmbedUrl("https://www.instagram.com/loja.volvo/p/DAbc123xyz")).toBe(
      "https://www.instagram.com/p/DAbc123xyz/embed/",
    );
    expect(instagramEmbedUrl("https://www.instagram.com/tv/CAbcdEf12/")).toBe(
      "https://www.instagram.com/tv/CAbcdEf12/embed/",
    );
  });

  it("refuses anything that is not an Instagram post link", () => {
    for (const link of [
      null,
      "",
      "http://www.instagram.com/p/DAbc123xyz/",
      "https://www.instagram.com.evil.example/p/DAbc123xyz/",
      "https://evil.example/www.instagram.com/p/DAbc123xyz/",
      "https://www.instagram.com/loja.volvo/",
      "https://www.instagram.com/p/DAbc123xyz/embed/captioned/",
      'https://www.instagram.com/p/a"onload=x/',
      "javascript:alert(1)",
    ]) {
      expect(instagramEmbedUrl(link)).toBeNull();
    }
  });

  it("gives the post link without tracking parameters", () => {
    expect(instagramPostUrl("https://www.instagram.com/p/DAbc123xyz/?igsh=abc")).toBe(
      "https://www.instagram.com/p/DAbc123xyz/",
    );
    expect(instagramPostUrl("https://example.com/p/DAbc123xyz/")).toBeNull();
  });
});

describe("instagramProfileUrl", () => {
  it("links valid handles only", () => {
    expect(instagramProfileUrl("@Loja.Volvo_SP")).toBe("https://www.instagram.com/loja.volvo_sp/");
    expect(instagramProfileUrl("loja volvo")).toBeNull();
    expect(instagramProfileUrl(null)).toBeNull();
  });
});
