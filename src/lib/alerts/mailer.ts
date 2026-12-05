/**
 * Sends the search-alert e-mails. Resend (HTTP API, no SDK) when
 * RESEND_API_KEY and EMAIL_FROM are configured; otherwise, only in demo mode
 * outside Vercel production, an outbox folder (.data/emails) that development
 * and the e2e tests read. No mailer → no alerts (the form does not show).
 * Does not import `server-only`: the alerts job runs from the CLI too.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** Same key, same e-mail: Resend drops repeats for 24 hours. */
  idempotencyKey?: string;
}

export interface Mailer {
  kind: "resend" | "outbox" | "memory";
  send(message: EmailMessage): Promise<void>;
}

export const OUTBOX_DIR = path.join(process.cwd(), ".data", "emails");
const RESEND_URL = "https://api.resend.com/emails";
/** Resend accepts a few requests per second per team; stay under it. */
const MIN_INTERVAL_MS = 600;

export function resendMailer(
  apiKey: string,
  from: string,
  options: { fetch?: typeof fetch; sleep?: (ms: number) => Promise<void> } = {},
): Mailer {
  const doFetch = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let last = 0;
  return {
    kind: "resend",
    async send(message) {
      const wait = last + MIN_INTERVAL_MS - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      const response = await doFetch(RESEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
        },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
          headers: message.headers,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(`Resend ${response.status}: ${body?.message ?? response.statusText}`);
      }
    },
  };
}

/** Writes each e-mail as JSON in a local folder (development and e2e only). */
export function outboxMailer(dir = OUTBOX_DIR): Mailer {
  return {
    kind: "outbox",
    async send(message) {
      await mkdir(dir, { recursive: true });
      const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.json`;
      await writeFile(path.join(dir, name), JSON.stringify(message, null, 2));
    },
  };
}

/** E-mails sent to a local outbox, newest last (development and e2e). */
export async function readOutbox(dir = OUTBOX_DIR): Promise<EmailMessage[]> {
  const files = (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".json"));
  files.sort();
  return Promise.all(
    files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), "utf8")) as EmailMessage),
  );
}

/** Keeps e-mails in memory (unit and integration tests). */
export function memoryMailer(): Mailer & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    kind: "memory",
    sent,
    async send(message) {
      sent.push(message);
    },
  };
}

/** Which mailer is configured here, if any (without creating it). */
export function mailerKind(env: {
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  VERCEL_ENV?: string;
  demoMode: boolean;
}): "resend" | "outbox" | null {
  if (env.RESEND_API_KEY && env.EMAIL_FROM) return "resend";
  if (env.demoMode && env.VERCEL_ENV !== "production") return "outbox";
  return null;
}

export function mailerFromEnv(env: {
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  VERCEL_ENV?: string;
  demoMode: boolean;
}): Mailer | null {
  const kind = mailerKind(env);
  if (kind === "resend") return resendMailer(env.RESEND_API_KEY!, env.EMAIL_FROM!);
  return kind === "outbox" ? outboxMailer() : null;
}
