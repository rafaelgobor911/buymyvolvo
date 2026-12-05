import "server-only";

import { publicEnv } from "@/lib/env/public";
import { requireKeys, serverEnv } from "@/lib/env/server";

import { type Mailer, mailerFromEnv, mailerKind } from "./mailer";

const mailerEnv = () => ({ ...serverEnv(), demoMode: publicEnv.NEXT_PUBLIC_DEMO_MODE });

/** Alerts need a way to send e-mail and the key that signs their links. */
export function alertsAvailable(): boolean {
  return mailerKind(mailerEnv()) !== null && !!serverEnv().HASH_SALT;
}

let mailer: Mailer | null | undefined;

export function alertMailer(): Mailer | null {
  mailer ??= mailerFromEnv(mailerEnv());
  return mailer;
}

export const alertKey = () => requireKeys(serverEnv(), ["HASH_SALT"]).HASH_SALT;
