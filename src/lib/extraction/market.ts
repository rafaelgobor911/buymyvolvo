/**
 * Is this a car for sale in Brazil? (Phase 14: listings are published without
 * moderation again, and hashtag posts come from the whole world.)
 *
 * Deterministic, no AI. Evidence is weighed in two strengths:
 * - strong Brazil: a shop on our curated list (Business Discovery), "R$" or
 *   "reais", a +55 phone;
 * - weak Brazil: a valid Brazilian phone, a Brazilian city or state, words
 *   only Brazilian ads use (IPVA, FIPE, Detran, laudo cautelar…);
 * - strong foreign: a price in another currency, a phone with another
 *   country code;
 * - weak foreign: Spanish, Portugal/Angola Portuguese, Italian, English,
 *   French, German or Swedish ad wording, foreign places.
 *
 * Brazil = no strong foreign evidence, and strong Brazil evidence or weak
 * Brazil evidence with nothing foreign. Anything else goes to moderation.
 */
import { parseQuery } from "@/lib/search/parse-query";
import { extractPhones, isForeignCurrency } from "./normalize";
import type { PrefilterOrigin } from "./prefilter";

export interface MarketCheck {
  brazil: boolean;
  /** Why it looks Brazilian ("R$", "+55", "telefone", "cidade", "loja cadastrada"…). */
  evidence: string[];
  /** Why it looks foreign ("moeda estrangeira", "espanhol: dueño"…). */
  foreign: string[];
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A phone with a country code other than +55 (spaces, dots, dashes and parentheses allowed). */
const FOREIGN_PHONE = /\+\s?(?!55)\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{2,5}[\s.-]?\d{3,5}/;

/** Words a Brazilian car ad does not use, by language (folded, so "dueño" is "dueno"). */
const FOREIGN_WORDS: Array<[string, RegExp]> = [
  [
    "espanhol",
    /\b(dueno|duenio|permuto|patente|nafta|precio|cuotas|financiacion|kilometraje|camioneta|impecable|escucho ofertas|papeles al dia|vtv|u\$d|pesos|coche|vendo auto|unico dueno|titular al dia|se vende|vendo mi)\b/,
  ],
  [
    "português de Portugal/Angola",
    /\b(matricula|iuc|gasoleo|viatura|caixa automatica|caixa manual|aceito retoma|retoma|kwanzas?|aoa|akz|kz)\b/,
  ],
  ["italiano", /\b(vendesi|prezzo|trattabile|tagliandi|tagliandata|km certificati)\b/],
  [
    "inglês",
    /\b(for sale|asking price|price:|miles|mileage|obo|one owner|kms only|dm for price)\b/,
  ],
  ["francês", /\b(a vendre|prix|controle technique|premiere main)\b/],
  ["alemão/sueco/holandês", /\b(zu verkaufen|verkaufe|saljes|salges|te koop|kilometerstand)\b/],
];

const FOREIGN_PLACES =
  /\b(argentina|buenos aires|cordoba|mendoza|uruguay|uruguai|montevideo|punta del este|paraguay|paraguai|asuncion|chile|santiago de chile|bolivia|peru|lima peru|colombia|bogota|medellin|mexico|cdmx|guadalajara|monterrey|espana|madrid|barcelona|portugal|lisboa|porto portugal|coimbra|angola|luanda|mocambique|maputo|italia|milano|miami|texas|california|canada|sverige|stockholm|goteborg)\b/;

/** Words that only Brazilian car ads use. */
const BRAZIL_WORDS =
  /\b(ipva|fipe|detran|laudo cautelar|cautelar aprovad[oa]|placa mercosul|licenciad[oa]|emplacad[oa]|transferencia gratis|documentacao ok|vistoria cautelar)\b/;
/** State codes only in uppercase: "es", "pe", "ms" are common words elsewhere. */
const UF_UPPER =
  /\b(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/;

export function brazilMarket(
  caption: string | null | undefined,
  options: { origin?: PrefilterOrigin | null } = {},
): MarketCheck {
  const raw = caption ?? "";
  const text = fold(raw);
  const evidence: string[] = [];
  const foreign: string[] = [];
  let strongBrazil = false;
  let strongForeign = false;

  if (options.origin === "business_discovery") {
    evidence.push("loja cadastrada");
    strongBrazil = true;
  }
  if (/r\$|\breais\b/.test(text)) {
    evidence.push("R$");
    strongBrazil = true;
  }
  if (/\+\s?55[\s.(-]*[1-9][1-9]/.test(text)) {
    evidence.push("+55");
    strongBrazil = true;
  }

  if (isForeignCurrency(text)) {
    foreign.push("moeda estrangeira");
    strongForeign = true;
  }
  if (FOREIGN_PHONE.test(text)) {
    foreign.push("telefone de outro país");
    strongForeign = true;
  }
  if (/ñ/i.test(raw)) foreign.push("espanhol: ñ");
  for (const [language, re] of FOREIGN_WORDS) {
    const m = text.match(re);
    if (m) foreign.push(`${language}: ${m[0]}`);
  }
  const place = text.match(FOREIGN_PLACES);
  if (place) foreign.push(`lugar: ${place[0]}`);

  if (extractPhones(raw).length > 0) evidence.push("telefone");
  const where = parseQuery(raw.slice(0, 1500), { expand: false });
  if (where.city) evidence.push(`cidade: ${where.city}`);
  else if (where.uf || UF_UPPER.test(raw)) evidence.push("estado");
  const word = text.match(BRAZIL_WORDS);
  if (word) evidence.push(word[0]);

  const brazil = !strongForeign && (strongBrazil || (evidence.length > 0 && foreign.length === 0));
  return { brazil, evidence, foreign };
}

/** One line for the moderator. */
export function marketNote(check: MarketCheck): string {
  if (check.brazil) return "";
  if (check.foreign.length) {
    return `Pode não ser um anúncio do Brasil (${check.foreign.slice(0, 3).join("; ")}).`;
  }
  return "Nenhum sinal de que o anúncio é do Brasil (R$, +55, telefone, cidade ou estado).";
}
