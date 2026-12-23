/**
 * Follow-up with the seller (Phase 14b): the message the admin sends a few days
 * after the contacts, asking whether the car was sold. Pure: no I/O, no env.
 */

/** Answers recorded in lead_followups.result. */
export const FOLLOWUP_RESULTS = [
  "sold_via_site",
  "sold_other",
  "available",
  "not_received",
  "no_answer",
  "dismissed",
] as const;
export type FollowupResult = (typeof FOLLOWUP_RESULTS)[number];

/** Answers the admin picks per listing (dismissing is a separate button). */
export const ANSWER_RESULTS = [
  "sold_via_site",
  "sold_other",
  "available",
  "not_received",
  "no_answer",
] as const satisfies readonly FollowupResult[];
export type AnswerResult = (typeof ANSWER_RESULTS)[number];

export const RESULT_LABELS: Record<FollowupResult, string> = {
  sold_via_site: "Vendeu para quem veio do site",
  sold_other: "Vendeu para outra pessoa",
  available: "Ainda está à venda",
  // Phase 18: the seller has no message with the code (the contact may not have been a person).
  not_received: "Não recebeu mensagem com esse código",
  no_answer: "Não respondeu",
  dismissed: "Dispensado sem perguntar",
};

export const isAnswerResult = (value: unknown): value is AnswerResult =>
  typeof value === "string" && (ANSWER_RESULTS as readonly string[]).includes(value);

/** Default wait after the contact, in days (app_settings.lead_followup_after_days). */
export const DEFAULT_FOLLOWUP_AFTER_DAYS = 3;
/** Contacts older than this are no longer asked about (too late to remember). */
export const FOLLOWUP_MAX_AGE_DAYS = 30;

export interface FollowupCar {
  /** "Volvo XC60 T8 R-Design 2020" */
  title: string;
  refs: string[];
}

/** "+5511912345678" → "(11) 91234-5678"; numbers from other countries stay as they are. */
export function formatPhoneBR(e164: string): string {
  const m = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}

/** "a", "a e b", "a, b e c" */
export function joinPt(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items.at(-1)}`;
}

const refList = (refs: string[]) => `ref. ${refs.join(", ")}`;

/**
 * The question for one seller, covering all their listings with contacts:
 * who we are, which listings got contacts (with the codes the buyers'
 * messages carried), whether it sold, and that the listing can leave the site.
 */
export function followupMessage(input: {
  site: string;
  host: string;
  cars: FollowupCar[];
}): string {
  const cars = input.cars.filter((car) => car.refs.length > 0);
  if (cars.length === 0) throw new Error("followupMessage: no contacts.");
  const contacts = cars.reduce((n, car) => n + car.refs.length, 0);
  const many = cars.length > 1;
  const who = contacts === 1 ? "um comprador clicou" : `${contacts} compradores clicaram`;
  const where = many
    ? `nos seus anúncios ${joinPt(cars.map((car) => `do ${car.title} (${refList(car.refs)})`))}`
    : `no seu anúncio do ${cars[0]!.title} (${refList(cars[0]!.refs)})`;
  return [
    `Olá! Aqui é do ${input.site} (${input.host}), o site que reúne anúncios de Volvo seminovos.`,
    `Nos últimos dias, ${who} ${where} para falar com você.`,
    many ? "Conseguiu vender algum deles?" : "Conseguiu vender?",
    `Se vendeu para alguém que veio do site, a mensagem da pessoa trazia ${contacts === 1 ? "esse código" : "um desses códigos"}.`,
    `Se não quiser ${many ? "os anúncios" : "o anúncio"} no site, é só avisar. Obrigado!`,
  ].join(" ");
}
