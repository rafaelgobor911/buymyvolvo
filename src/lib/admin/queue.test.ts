import { describe, expect, it } from "vitest";

import {
  NO_FILTER,
  pageLinks,
  parseQueueFilter,
  parseQueuePage,
  QUEUE_STEPS,
  type QueueFilter,
  queueFilterLabel,
  queueQuery,
  withQuery,
} from "./queue";

describe("moderation queue filter in the URL", () => {
  it("reads the step and the model, ignoring unknown values", () => {
    expect(parseQueueFilter({ etapa: "autorizados", modelo: "xc60" })).toEqual({
      outreach: "authorized",
      modelId: "xc60",
    });
    // The invitation steps of the intermediated model are gone (Phase 14).
    expect(parseQueueFilter({ etapa: "contatar", modelo: "xc60" })).toEqual({
      outreach: null,
      modelId: "xc60",
    });
    expect(parseQueueFilter(new URLSearchParams("etapa=autorizados"))).toEqual({
      outreach: "authorized",
      modelId: null,
    });
    expect(parseQueueFilter({ etapa: "recusados", modelo: "xc75" })).toEqual(NO_FILTER);
    expect(parseQueueFilter({ etapa: ["autorizados"], modelo: ["xc60"] })).toEqual(NO_FILTER);
    expect(parseQueueFilter({})).toEqual(NO_FILTER);
  });

  it("reads the page, at least 1", () => {
    expect(parseQueuePage({ pagina: "3" })).toBe(3);
    for (const pagina of ["", "0", "1", "-2", "1.5", "abc"]) {
      expect(parseQueuePage({ pagina })).toBe(1);
    }
    expect(parseQueuePage(new URLSearchParams("pagina=2"))).toBe(2);
  });

  it("writes the filter back to the same query string", () => {
    for (const step of QUEUE_STEPS) {
      for (const modelId of [null, "xc40", "v40-cc"]) {
        const filter: QueueFilter = { outreach: step.status, modelId };
        expect(parseQueueFilter(new URLSearchParams(queueQuery(filter)))).toEqual(filter);
      }
    }
    expect(queueQuery(NO_FILTER)).toBe("");
    expect(queueQuery({ outreach: "authorized", modelId: "xc90" }, { pagina: "2", ok: "" })).toBe(
      "etapa=autorizados&modelo=xc90&pagina=2",
    );
    expect(withQuery("/admin/moderacao", "")).toBe("/admin/moderacao");
    expect(withQuery("/admin/moderacao", "modelo=xc60")).toBe("/admin/moderacao?modelo=xc60");
  });

  it("links every page up to 9, else a window around the current one", () => {
    expect(pageLinks(1, 1)).toEqual([1]);
    expect(pageLinks(3, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pageLinks(1, 12)).toEqual([1, 2, 3, 4, 5, 6, null, 12]);
    expect(pageLinks(6, 12)).toEqual([1, null, 4, 5, 6, 7, 8, null, 12]);
    expect(pageLinks(12, 12)).toEqual([1, null, 7, 8, 9, 10, 11, 12]);
    for (let page = 1; page <= 30; page++) {
      const links = pageLinks(page, 30);
      expect(links).toContain(page);
      expect(links[0]).toBe(1);
      expect(links.at(-1)).toBe(30);
    }
  });

  it("names the filter for the listing page", () => {
    expect(queueFilterLabel(NO_FILTER)).toBeNull();
    expect(queueFilterLabel({ outreach: "authorized", modelId: "xc60" })).toBe(
      "XC60 · Autorizados",
    );
    expect(queueFilterLabel({ outreach: "authorized", modelId: null })).toBe("Autorizados");
  });
});
