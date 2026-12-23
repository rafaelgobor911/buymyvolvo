import { describe, expect, it } from "vitest";

import {
  bounceTarget,
  checkClick,
  claimsFetchMetadata,
  fromListingPage,
  networkScope,
  signClick,
  verifyClick,
} from "./click-check";

const SALT = "test-salt";
const NOW = new Date("2026-12-23T15:00:00Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const INSTAGRAM_ANDROID =
  "Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Instagram 358.0.0.42.85 Android";
const IPHONE_INSTAGRAM =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 355.0.0.0 (iPhone15,2; iOS 18_1; pt_BR; pt; scale=3.00)";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1";
const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
const OLD_CHROME =
  "Mozilla/5.0 (Linux; Android 7.0; Moto G (4)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.3538.110 Mobile Safari/537.36";

describe("networkScope", () => {
  it("keeps IPv4 /24 and IPv6 /64", () => {
    expect(networkScope("200.150.10.7")).toBe("v4:200.150.10");
    expect(networkScope("200.150.10.250")).toBe("v4:200.150.10");
    expect(networkScope("2804:14c:5b80:8000:a1b2:c3d4:e5f6:1")).toBe("v6:2804:14c:5b80:8000");
    expect(networkScope("2804:14c:5b80:8000::9")).toBe(networkScope("2804:014c:5b80:8000:1::2"));
    expect(networkScope("::ffff:200.150.10.7")).toBe("v4:200.150.10");
    expect(networkScope("[2804:14c::1]")).toBe("v6:2804:14c:0:0");
  });

  it("anything unreadable is one bucket", () => {
    expect(networkScope(null)).toBe("none");
    expect(networkScope("")).toBe("none");
    expect(networkScope("999.1.1.1")).toBe("none");
    expect(networkScope("not an ip")).toBe("none");
  });
});

describe("click token", () => {
  const token = signClick(SALT, "4245s2", "200.150.10.7", NOW);

  it("is valid on the same network for two hours", () => {
    expect(token).toMatch(/^[0-9a-z]+\.[A-Za-z0-9_-]{22}$/);
    expect(verifyClick(SALT, "4245s2", "200.150.10.7", token, later(1))).toBe("ok");
    expect(verifyClick(SALT, "4245s2", "200.150.10.99", token, later(119))).toBe("ok");
    expect(verifyClick(SALT, "4245s2", "200.150.10.7", token, later(121))).toBe("expired");
  });

  it("fails from another network, another listing or another salt", () => {
    expect(verifyClick(SALT, "4245s2", "189.40.2.7", token, later(1))).toBe("other_network");
    expect(verifyClick(SALT, "9zz999", "200.150.10.7", token, later(1))).toBe("other_network");
    expect(verifyClick("other", "4245s2", "200.150.10.7", token, later(1))).toBe("other_network");
  });

  it("is missing when absent or malformed, and expired when from the future", () => {
    expect(verifyClick(SALT, "4245s2", "200.150.10.7", null, NOW)).toBe("no_token");
    expect(verifyClick(SALT, "4245s2", "200.150.10.7", "abc", NOW)).toBe("no_token");
    const future = signClick(SALT, "4245s2", "200.150.10.7", later(30));
    expect(verifyClick(SALT, "4245s2", "200.150.10.7", future, NOW)).toBe("expired");
  });
});

describe("claimsFetchMetadata", () => {
  it.each([[CHROME_ANDROID], [INSTAGRAM_ANDROID], [FIREFOX]])("modern: %s", (ua) =>
    expect(claimsFetchMetadata(ua)).toBe(true),
  );
  it.each([[IPHONE_INSTAGRAM], [IPHONE_CHROME], [OLD_CHROME], [null]])("not sure: %s", (ua) =>
    expect(claimsFetchMetadata(ua)).toBe(false),
  );
});

describe("fromListingPage", () => {
  it("matches only this listing's page", () => {
    expect(fromListingPage("/anuncio/volvo-xc60-t5-2014-goiania-go-d17", "d17")).toBe(true);
    expect(fromListingPage("/anuncio/volvo-xc60-t5-2014-goiania-go-d170", "d17")).toBe(false);
    expect(fromListingPage("/busca", "d17")).toBe(false);
    expect(fromListingPage(null, "d17")).toBe(false);
  });
});

describe("checkClick", () => {
  const PAGE = "/anuncio/volvo-xc60-t5-2014-goiania-go-d17";
  const browser = (headers: Record<string, string>) => new Headers(headers);
  const base = { shortId: "d17", referrerPath: PAGE, token: "ok" as const };

  it("confirms a click from our page", () => {
    const check = checkClick({
      ...base,
      userAgent: CHROME_ANDROID,
      headers: browser({ "sec-fetch-site": "same-origin", "sec-fetch-user": "?1" }),
    });
    expect(check).toEqual({
      ok: true,
      signals: {
        fetchSite: "same-origin",
        fetchUser: true,
        fromListingPage: true,
        confirmed: true,
      },
    });
  });

  it("accepts an iPhone without fetch metadata by the referrer", () => {
    const check = checkClick({ ...base, userAgent: IPHONE_INSTAGRAM, headers: browser({}) });
    expect(check).toMatchObject({ ok: true, signals: { fetchSite: null, confirmed: true } });
    const noReferrer = checkClick({
      ...base,
      referrerPath: null,
      userAgent: IPHONE_INSTAGRAM,
      headers: browser({}),
    });
    // Gets through (a person must not be stuck) but does not count as confirmed.
    expect(noReferrer).toMatchObject({ ok: true, signals: { confirmed: false } });
  });

  it("bounces bots, other sites, missing or foreign signatures and fake browsers", () => {
    const headers = browser({ "sec-fetch-site": "same-origin" });
    expect(checkClick({ ...base, userAgent: "curl/8.5.0", headers })).toEqual({
      ok: false,
      reason: "bot",
    });
    expect(
      checkClick({
        ...base,
        userAgent: CHROME_ANDROID,
        headers: browser({ "sec-fetch-site": "none" }),
      }),
    ).toEqual({ ok: false, reason: "not_from_site" });
    expect(checkClick({ ...base, token: "no_token", userAgent: CHROME_ANDROID, headers })).toEqual({
      ok: false,
      reason: "no_token",
    });
    expect(
      checkClick({ ...base, token: "other_network", userAgent: CHROME_ANDROID, headers }),
    ).toEqual({ ok: false, reason: "other_network" });
    // Claims Chrome 130 but sends no Sec-Fetch-Site: a program with a borrowed user agent.
    expect(checkClick({ ...base, userAgent: CHROME_ANDROID, headers: browser({}) })).toEqual({
      ok: false,
      reason: "not_from_site",
    });
  });

  it("sends bounced people back to the page with a note, bots without it", () => {
    expect(bounceTarget("volvo-xc60-d17", "no_token")).toBe(
      "/anuncio/volvo-xc60-d17?contato=repetir",
    );
    expect(bounceTarget("volvo-xc60-d17", "bot")).toBe("/anuncio/volvo-xc60-d17");
    expect(bounceTarget(null, "expired")).toBe("/busca");
  });
});
