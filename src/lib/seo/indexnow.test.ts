import { describe, expect, it, vi } from "vitest";

import { canAnnounce, indexNowKey, submitIndexNow } from "./indexnow";

describe("indexNowKey", () => {
  it("is 32 hex characters, stable for a salt and different between salts", () => {
    const key = indexNowKey("salt-a");
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(indexNowKey("salt-a")).toBe(key);
    expect(indexNowKey("salt-b")).not.toBe(key);
  });
});

describe("canAnnounce", () => {
  it("only announces a public https site", () => {
    expect(canAnnounce("https://buymyvolvo.com.br")).toBe(true);
    expect(canAnnounce("http://buymyvolvo.com.br")).toBe(false);
    expect(canAnnounce("http://localhost:3000")).toBe(false);
    expect(canAnnounce("https://localhost:3000")).toBe(false);
    expect(canAnnounce("https://buymyvolvo-git-x.vercel.app")).toBe(false);
    expect(canAnnounce("não é uma URL")).toBe(false);
  });
});

describe("submitIndexNow", () => {
  it("posts the host, key, key file and the URLs without repeats", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 202 }));
    const result = await submitIndexNow(
      [
        "https://buymyvolvo.com.br/anuncio/a",
        "https://buymyvolvo.com.br/anuncio/a",
        "https://buymyvolvo.com.br/volvo/xc60",
      ],
      { siteUrl: "https://buymyvolvo.com.br", key: "k".repeat(32), fetch },
    );
    expect(result).toEqual({ status: 202, submitted: 2 });
    const [endpoint, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(endpoint).toBe("https://api.indexnow.org/indexnow");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      host: "buymyvolvo.com.br",
      key: "k".repeat(32),
      keyLocation: "https://buymyvolvo.com.br/indexnow-key.txt",
      urlList: ["https://buymyvolvo.com.br/anuncio/a", "https://buymyvolvo.com.br/volvo/xc60"],
    });
  });

  it("sends nothing without URLs", async () => {
    const fetch = vi.fn();
    expect(
      await submitIndexNow([], { siteUrl: "https://buymyvolvo.com.br", key: "k", fetch }),
    ).toEqual({ status: 0, submitted: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });
});
