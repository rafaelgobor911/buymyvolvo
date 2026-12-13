import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "a".repeat(40);
const ctx = (job: string) => ({ params: Promise.resolve({ job }) });
const call = (job: string, authorization?: string) =>
  new Request(`http://localhost/api/cron/${job}`, {
    headers: authorization ? { authorization } : {},
  });

describe("/api/cron/[job]", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllEnvs());

  it("refuses to run when CRON_SECRET is not configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const { GET } = await import("./route");
    const res = await GET(call("token-health", `Bearer ${SECRET}`), ctx("token-health"));
    expect(res.status).toBe(503);
  });

  it("requires the exact bearer secret", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    const { GET, POST } = await import("./route");
    expect((await GET(call("token-health"), ctx("token-health"))).status).toBe(401);
    expect((await GET(call("token-health", `Bearer ${SECRET}x`), ctx("token-health"))).status).toBe(
      401,
    );
    expect((await POST(call("token-health", SECRET), ctx("token-health"))).status).toBe(401);
  });

  it("answers 404 for an unknown job", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    const { GET } = await import("./route");
    const res = await GET(call("rm-rf", `Bearer ${SECRET}`), ctx("rm-rf"));
    expect(res.status).toBe(404);
  });
});

describe("/api/cron/[job] scheduled calls (Phase 17)", () => {
  const scheduled: (() => Promise<void>)[] = [];
  const runNamedJob = vi.fn<
    (sql: unknown, job: string, deps: unknown, options: unknown) => Promise<object>
  >(async (_sql, job) => ({
    id: "run-1",
    job,
    status: "succeeded",
    dryRun: false,
    durationMs: 1,
    stats: {},
    alerts: [],
  }));

  beforeEach(() => {
    vi.resetModules();
    scheduled.length = 0;
    runNamedJob.mockClear();
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.doMock("next/server", () => ({ after: (fn: () => Promise<void>) => scheduled.push(fn) }));
    vi.doMock("@/lib/db/client", () => ({ db: () => ({}) }));
    vi.doMock("@/lib/jobs", async (importOriginal) => ({
      ...(await importOriginal<typeof import("@/lib/jobs")>()),
      createJobDeps: () => ({}),
      runNamedJob,
    }));
  });
  afterEach(() => {
    vi.doUnmock("next/server");
    vi.doUnmock("@/lib/db/client");
    vi.doUnmock("@/lib/jobs");
    vi.unstubAllEnvs();
  });

  it("background=1 answers 202 at once and runs the job after the response", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      call("process-posts?background=1&if_due=1", `Bearer ${SECRET}`),
      ctx("process-posts"),
    );
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: true, job: "process-posts" });
    expect(runNamedJob).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(1);
    await scheduled[0]!();
    expect(runNamedJob).toHaveBeenCalledWith(
      {},
      "process-posts",
      {},
      {
        dryRun: false,
        retryErrors: false,
        ifDue: true,
        maxSeconds: 240,
      },
    );
  });

  it("without background, waits for the run and returns it", async () => {
    const { GET } = await import("./route");
    const res = await GET(call("token-health", `Bearer ${SECRET}`), ctx("token-health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ job: "token-health", status: "succeeded" });
    expect(scheduled).toHaveLength(0);
    expect(runNamedJob.mock.calls[0]![3]).toMatchObject({ ifDue: false });
  });
});
