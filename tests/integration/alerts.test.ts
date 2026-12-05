import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  alertDemand,
  alertsOfSameEmail,
  confirmAlert,
  createAlert,
  deleteAlertsByEmail,
  renewAlert,
} from "@/lib/alerts/data";
import { canonicalAlertParams } from "@/lib/alerts/filters";
import { memoryMailer } from "@/lib/alerts/mailer";
import { alertIdFromCode } from "@/lib/alerts/token";
import { parseServerEnv } from "@/lib/env/schema";
import { createJobDeps, runNamedJob } from "@/lib/jobs";

const url = process.env.TEST_DATABASE_URL;
const SALT = "alertas-teste-".padEnd(40, "x");
// A clock a day ahead: the seed's listings (published when the test database
// was built) are older than any window used here.
const NOW = new Date(Date.now() + 86_400_000);
const MIN = 60_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe.skipIf(!url)("search alerts (database)", () => {
  let sql: postgres.Sql;
  const mailer = memoryMailer();
  const deps = createJobDeps(parseServerEnv({ HASH_SALT: SALT }), {
    mailer,
    siteUrl: "https://site.example",
    photoUrl: (path) => `/fotos/${path}-640.webp`,
  });
  const run = (options: { dryRun?: boolean; now?: Date } = {}) =>
    runNamedJob(sql, "send-search-alerts", deps, { now: NOW, force: true, ...options });

  const listing = async (
    shortId: string,
    opts: { model?: string; price?: number; publishedMsAgo: number; status?: string },
  ) => {
    const active = (opts.status ?? "active") === "active";
    await sql`
      insert into listings (slug, status, origin, model_id, year_model, price_cents, km, city, uf,
        authorized_at, published_at, seller_type)
      values (${`volvo-${opts.model ?? "xc60"}-2021-alerta-${shortId}`}, ${opts.status ?? "active"},
        'direct', ${opts.model ?? "xc60"}, 2021, ${(opts.price ?? 200_000) * 100}, 30000,
        'Curitiba', 'PR', ${active ? ago(2 * 86_400_000) : null},
        ${active ? ago(opts.publishedMsAgo) : null}, 'loja')`;
  };

  /** A confirmed alert whose window starts `checkedMsAgo` before NOW. */
  const confirmed = async (
    email: string,
    raw: Record<string, string>,
    opts: { checkedMsAgo?: number; expiresInMs?: number } = {},
  ) => {
    const [row] = await sql<{ id: string }[]>`
      insert into search_alerts (email, filters, created_at, confirmed_at, checked_until, expires_at)
      values (${email}, ${sql.json(canonicalAlertParams(raw))}, ${ago(86_400_000)},
        ${ago(86_400_000)}, ${ago(opts.checkedMsAgo ?? 60 * MIN)},
        ${new Date(NOW.getTime() + (opts.expiresInMs ?? 90 * 86_400_000))})
      returning id`;
    return row!.id;
  };

  beforeAll(async () => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
    await listing("alr01", { publishedMsAgo: 30 * MIN }); // matches the XC60 alert
    await listing("alr02", { price: 300_000, publishedMsAgo: 30 * MIN }); // too expensive
    await listing("alr03", { model: "xc40", publishedMsAgo: 30 * MIN }); // another model
    await listing("alr04", { publishedMsAgo: MIN }); // still settling: next run
    await listing("alr05", { status: "pending_review", publishedMsAgo: 30 * MIN }); // not public
  });

  afterAll(async () => {
    await sql`delete from search_alerts where email like '%@alerta.example'`;
    await sql`delete from listings where slug like 'volvo-%-2021-alerta-%'`;
    await sql`delete from job_runs where job_name = 'send-search-alerts'`;
    await sql`delete from job_locks where job_name = 'send-search-alerts'`;
    await sql.end();
  });

  it("stamps published_at when a listing first goes live", async () => {
    await sql`
      insert into listings (slug, status, origin, model_id, year_model, price_cents)
      values ('volvo-xc60-2021-alerta-alr06', 'pending_review', 'direct', 'xc60', 2021, 1000000)`;
    const [before] = await sql<{ published_at: Date | null }[]>`
      select published_at from listings where slug = 'volvo-xc60-2021-alerta-alr06'`;
    expect(before!.published_at).toBeNull();
    await sql`
      update listings set status = 'active', authorized_at = now()
      where slug = 'volvo-xc60-2021-alerta-alr06'`;
    const [after] = await sql<{ published_at: Date | null }[]>`
      select published_at from listings where slug = 'volvo-xc60-2021-alerta-alr06'`;
    expect(after!.published_at).toBeInstanceOf(Date);
    await sql`delete from listings where slug = 'volvo-xc60-2021-alerta-alr06'`;
  });

  it("keeps alerts away from the public roles", async () => {
    await expect(
      sql.begin(async (tx) => {
        await tx`set local role anon`;
        return tx`select email from search_alerts limit 1`;
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it("creates an alert waiting for confirmation and e-mails the link", async () => {
    mailer.sent.length = 0;
    const params = canonicalAlertParams({ q: "xc60 até 250 mil" });
    const kinds: string[] = [];
    const result = await createAlert(
      sql,
      { email: " Compradora@Alerta.example ", params, source: "busca", ipHash: "ip-a", now: NOW },
      async (alert, kind) => {
        kinds.push(kind);
        expect(alert.email).toBe("compradora@alerta.example");
      },
    );
    expect(result).toEqual({ ok: true, status: "created" });
    expect(kinds).toEqual(["confirm"]);

    // Asking again within minutes sends nothing new and says the same thing.
    const again = await createAlert(
      sql,
      { email: "compradora@alerta.example", params, source: "busca", ipHash: "ip-a", now: NOW },
      async () => {
        throw new Error("must not send again so soon");
      },
    );
    expect(again).toEqual({ ok: true, status: "pending" });
  });

  it("refuses invalid addresses, too many alerts and too many requests per device", async () => {
    const send = async () => {};
    expect(
      await createAlert(
        sql,
        { email: "sem-arroba", params: {}, source: "busca", ipHash: null, now: NOW },
        send,
      ),
    ).toMatchObject({ ok: false, code: "invalid_email" });

    for (let i = 0; i < 4; i++) {
      await createAlert(
        sql,
        {
          email: "muitos@alerta.example",
          params: canonicalAlertParams({ modelo: "xc60", ano_min: String(2010 + i) }),
          source: "busca",
          ipHash: null,
          now: NOW,
        },
        send,
      );
    }
    await createAlert(
      sql,
      {
        email: "muitos@alerta.example",
        params: canonicalAlertParams({ modelo: "xc90" }),
        source: "busca",
        ipHash: null,
        now: NOW,
      },
      send,
    );
    expect(
      await createAlert(
        sql,
        {
          email: "muitos@alerta.example",
          params: canonicalAlertParams({ modelo: "xc40" }),
          source: "busca",
          ipHash: null,
          now: NOW,
        },
        send,
      ),
    ).toMatchObject({ ok: false, code: "too_many" });

    for (let i = 0; i < 5; i++) {
      await createAlert(
        sql,
        {
          email: `aparelho${i}@alerta.example`,
          params: {},
          source: "busca",
          ipHash: "ip-flood",
          now: NOW,
        },
        send,
      );
    }
    expect(
      await createAlert(
        sql,
        {
          email: "aparelho9@alerta.example",
          params: {},
          source: "busca",
          ipHash: "ip-flood",
          now: NOW,
        },
        send,
      ),
    ).toMatchObject({ ok: false, code: "rate_limited" });
  });

  it("keeps nothing when the confirmation e-mail fails", async () => {
    const result = await createAlert(
      sql,
      { email: "falha@alerta.example", params: {}, source: "busca", ipHash: null, now: NOW },
      async () => {
        throw new Error("Resend 500");
      },
    );
    expect(result).toMatchObject({ ok: false, code: "send_failed" });
    expect(
      await sql`select 1 from search_alerts where email = 'falha@alerta.example'`,
    ).toHaveLength(0);
  });

  it("confirms within 48 hours, and only once", async () => {
    const [fresh] = await sql<{ id: string }[]>`
      insert into search_alerts (email, filters, created_at)
      values ('confirma@alerta.example', '{}', ${ago(60 * MIN)}) returning id`;
    const [stale] = await sql<{ id: string }[]>`
      insert into search_alerts (email, filters, created_at)
      values ('confirma@alerta.example', '{"modelo":"xc90"}', ${ago(49 * 60 * MIN)}) returning id`;
    expect(await confirmAlert(sql, fresh!.id, NOW)).toBe("confirmed");
    expect(await confirmAlert(sql, fresh!.id, NOW)).toBe("already");
    expect(await confirmAlert(sql, stale!.id, NOW)).toBe("expired");
    const rows = await alertsOfSameEmail(sql, fresh!.id);
    expect(rows).toHaveLength(2);
    const confirmedRow = rows.find((r) => r.id === fresh!.id)!;
    expect(confirmedRow.checked_until?.getTime()).toBe(NOW.getTime());
    expect(confirmedRow.expires_at!.getTime()).toBeGreaterThan(NOW.getTime() + 180 * 86_400_000);
  });

  it("e-mails only new, public listings that match, once", async () => {
    mailer.sent.length = 0;
    const id = await confirmed("xc60@alerta.example", { modelo: "xc60", preco_max: "250000" });
    const other = await confirmed("nada@alerta.example", { modelo: "ex30" });

    const dry = await run({ dryRun: true });
    expect(dry.stats).toMatchObject({ alertsWithNews: 1 });
    expect(mailer.sent).toHaveLength(0);

    const first = await run();
    expect(first.status).toBe("succeeded");
    const mine = mailer.sent.filter((m) => m.to === "xc60@alerta.example");
    expect(mine).toHaveLength(1);
    const email = mine[0]!;
    expect(email.text).toContain("utm_source=alerta");
    expect(email.text).toContain("/anuncio/volvo-xc60-2021-alerta-alr01?");
    expect(email.text).not.toContain("alr02");
    expect(email.text).not.toContain("alr04");
    expect(email.text).not.toContain("alr05");
    expect(email.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const code = /\/alertas\/([^?\s]+)/.exec(email.text)![1]!;
    expect(alertIdFromCode(SALT, code)).toBe(id);
    expect(mailer.sent.some((m) => m.to === "nada@alerta.example")).toBe(false);

    const [row] = await sql<{ checked_until: Date; sent_count: number }[]>`
      select checked_until, sent_count from search_alerts where id = ${id}`;
    expect(row!.sent_count).toBe(1);
    expect(row!.checked_until.getTime()).toBe(NOW.getTime() - 2 * MIN);
    const [quiet] = await sql<{ checked_until: Date; sent_count: number }[]>`
      select checked_until, sent_count from search_alerts where id = ${other}`;
    expect(quiet!.sent_count).toBe(0);
    expect(quiet!.checked_until.getTime()).toBe(NOW.getTime() - 2 * MIN);

    // Next run: only the listing that was still settling.
    mailer.sent.length = 0;
    await run({ now: new Date(NOW.getTime() + 60 * MIN) });
    const next = mailer.sent.filter((m) => m.to === "xc60@alerta.example");
    expect(next).toHaveLength(1);
    expect(next[0]!.text).toContain("alr04");
    expect(next[0]!.text).not.toContain("alr01");
  });

  it("sends one renewal notice near the end, and renewing restarts the period", async () => {
    mailer.sent.length = 0;
    const id = await confirmed(
      "renova@alerta.example",
      { modelo: "xc90" },
      { checkedMsAgo: 0, expiresInMs: 5 * 86_400_000 },
    );
    await run();
    expect(mailer.sent.filter((m) => m.to === "renova@alerta.example")).toHaveLength(1);
    expect(mailer.sent.find((m) => m.to === "renova@alerta.example")!.subject).toMatch(/vence em/);
    await run();
    expect(mailer.sent.filter((m) => m.to === "renova@alerta.example")).toHaveLength(1);

    expect(await renewAlert(sql, id, NOW)).toBe(true);
    const [row] = await sql<{ expires_at: Date; renewal_sent_at: Date | null }[]>`
      select expires_at, renewal_sent_at from search_alerts where id = ${id}`;
    expect(row!.renewal_sent_at).toBeNull();
    expect(row!.expires_at.getTime()).toBeGreaterThan(NOW.getTime() + 180 * 86_400_000);
  });

  it("deletes unconfirmed alerts after 48 hours and ended alerts", async () => {
    await sql`
      insert into search_alerts (email, filters, created_at)
      values ('esquecido@alerta.example', '{}', ${ago(49 * 60 * MIN)})`;
    await sql`
      insert into search_alerts (email, filters, created_at, confirmed_at, checked_until, expires_at)
      values ('vencido@alerta.example', '{}', ${ago(200 * 86_400_000)}, ${ago(200 * 86_400_000)},
        ${ago(MIN)}, ${ago(MIN)})`;
    const result = await run();
    expect(Number(result.stats.unconfirmedDeleted)).toBeGreaterThanOrEqual(1);
    expect(Number(result.stats.endedDeleted)).toBeGreaterThanOrEqual(1);
    expect(
      await sql`select 1 from search_alerts where email in ('esquecido@alerta.example', 'vencido@alerta.example')`,
    ).toHaveLength(0);
  });

  it("counts demand without addresses and deletes an address on request", async () => {
    const demand = await alertDemand(sql, NOW);
    expect(demand.byModel.find((m) => m.label === "XC60")?.count).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(demand)).not.toContain("@");

    expect(await deleteAlertsByEmail(sql, "XC60@alerta.example", "admin:teste@example.com")).toBe(
      1,
    );
    const [log] = await sql<{ changes: unknown; note: string }[]>`
      select changes, note from audit_log where action = 'search_alert.delete_by_email'
      order by id desc limit 1`;
    expect(log!.changes).toEqual({ deleted: 1 });
    expect(JSON.stringify(log)).not.toContain("alerta.example");
  });
});
