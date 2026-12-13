/**
 * What jobs need from the outside world, created lazily so a job only demands
 * the credentials it uses (a token-health run needs no Anthropic key, a
 * process run needs no Instagram token).
 */
import Anthropic from "@anthropic-ai/sdk";

import { type Mailer, mailerFromEnv } from "@/lib/alerts/mailer";
import { publicEnv } from "@/lib/env/public";
import { requireKeys, type ServerEnv } from "@/lib/env/schema";
import { DEFAULT_EXTRACTION_MODEL, extractListing } from "@/lib/extraction/extract";
import type { PipelineDeps } from "@/lib/extraction/pipeline";
import { type FixtureWorld, fixtureTransport } from "@/lib/instagram/fixtures";
import { fetchTransport, GraphClient } from "@/lib/instagram/graph";

export interface JobOptions {
  dryRun?: boolean;
  /** Ignore poll intervals and run every active source. */
  force?: boolean;
  /** Only these handles (usernames or hashtags). */
  only?: string[];
  /** Max raw_posts per process-posts run. */
  limit?: number;
  /** process-posts: first put posts whose extraction failed back in the queue. */
  retryErrors?: boolean;
  /**
   * Scheduled call (Phase 17): a daily job runs only when its last completed
   * run is old enough (`minIntervalMinutes` in the registry). Manual runs leave it off.
   */
  ifDue?: boolean;
  /**
   * Time budget for collection jobs: after it, no new source is started (at
   * least one always runs) and the rest stay due for the next trigger.
   * Hashtag reads take 7–20 s each on the real API.
   */
  maxSeconds?: number;
  now?: Date;
  log?: (message: string) => void;
}

export interface JobDeps {
  /** "fixtures" only touches sources whose handle ends in .demo / _demo. */
  mode: "live" | "fixtures";
  graph(): GraphClient;
  igUserId(): string;
  token(): string;
  appId(): string | null;
  extract(): PipelineDeps["extract"];
  /** Sends the search-alert e-mails (Resend, or the local outbox in demo mode). */
  mailer(): Mailer;
  /** Key that signs the links in the alert e-mails (HASH_SALT). */
  alertKey(): string;
  /** Absolute base of the links in e-mails. */
  siteUrl(): string;
  /** Public URL of a licensed photo (small size), or null where photos are not served. */
  photoUrl(storagePath: string): string | null;
  /** HTTP for calls outside the Graph API (IndexNow); replaced in tests. */
  fetch: typeof fetch;
}

export function createJobDeps(
  env: ServerEnv,
  options: {
    fixtures?: FixtureWorld;
    extract?: PipelineDeps["extract"];
    mailer?: Mailer;
    siteUrl?: string;
    photoUrl?: (storagePath: string) => string | null;
    fetch?: typeof fetch;
  } = {},
): JobDeps {
  let graph: GraphClient | undefined;
  let extract: PipelineDeps["extract"] | undefined = options.extract;
  let mailer: Mailer | null | undefined;
  const world = options.fixtures;

  const instagram = () => requireKeys(env, ["IG_LONG_LIVED_TOKEN", "IG_BUSINESS_USER_ID"]);

  return {
    mode: world ? "fixtures" : "live",
    graph() {
      if (graph) return graph;
      graph = world
        ? new GraphClient({
            token: "fixture-token",
            appId: "fx_app",
            appSecret: "fixture-secret",
            transport: fixtureTransport(world),
            sleep: async () => {},
          })
        : new GraphClient({
            token: instagram().IG_LONG_LIVED_TOKEN,
            appId: env.META_APP_ID,
            appSecret: env.META_APP_SECRET,
            transport: fetchTransport(env.META_GRAPH_VERSION),
          });
      return graph;
    },
    igUserId: () => (world ? world.igUserId : instagram().IG_BUSINESS_USER_ID),
    token: () => (world ? "fixture-token" : instagram().IG_LONG_LIVED_TOKEN),
    appId: () => (world ? "fx_app" : (env.META_APP_ID ?? null)),
    extract() {
      if (extract) return extract;
      const { ANTHROPIC_API_KEY } = requireKeys(env, ["ANTHROPIC_API_KEY"]);
      const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY });
      const model = env.ANTHROPIC_MODEL_EXTRACTION ?? DEFAULT_EXTRACTION_MODEL;
      extract = (input) => extractListing(input, { client, model });
      return extract;
    },
    mailer() {
      mailer ??=
        options.mailer ?? mailerFromEnv({ ...env, demoMode: publicEnv.NEXT_PUBLIC_DEMO_MODE });
      if (mailer) return mailer;
      // Outside demo mode: a clear error naming what is missing.
      requireKeys(env, ["RESEND_API_KEY", "EMAIL_FROM"]);
      throw new Error("E-mail dos alertas não configurado.");
    },
    alertKey: () => requireKeys(env, ["HASH_SALT"]).HASH_SALT,
    siteUrl: () => options.siteUrl ?? publicEnv.NEXT_PUBLIC_SITE_URL,
    photoUrl: (storagePath) => options.photoUrl?.(storagePath) ?? null,
    fetch: options.fetch ?? ((input, init) => fetch(input, init)),
  };
}
