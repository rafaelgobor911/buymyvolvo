/**
 * Is this a car for sale in Brazil? (Phase 14: listings are published without
 * moderation again, and hashtag posts come from the whole world.)
 *
 * Deterministic, no AI. Evidence is weighed in two strengths:
 * - strong Brazil: a shop on our curated list (Business Discovery), "R$" or
 *   "reais", a +55 phone;
 * - weak Brazil: a phone written the Brazilian way (mobile with the 9, or a
 *   landline split 4-4), a Brazilian city, a state by name or by its code in
 *   uppercase, words only Brazilian ads use (IPVA, FIPE, Detran, laudo
 *   cautelar…);
 * - strong foreign: a price in another currency (also rupees and Turkish
 *   lira, or the Indian digit grouping "12,50,000"), a phone with another
 *   country code;
 * - weak foreign: Spanish, Portugal/Angola Portuguese, Italian, English
 *   (also the Indian wording), French, German, Swedish or Turkish ad wording,
 *   Turkish letters, foreign places.
 *
 * Phase 16: an Indian and a Turkish ad went live from hashtags. A 10-digit
 * Indian mobile read as an old Brazilian one (DDD 98) and "AC" (air
 * conditioning) as the state of Acre, and nothing foreign was on the lists.
 *
 * Brazil = no strong foreign evidence, and strong Brazil evidence or weak
 * Brazil evidence with nothing foreign. Anything else goes to moderation.
 */
import { parseQuery } from "@/lib/search/parse-query";
import { STATE_ALIASES, UFS } from "@/lib/search/places";
import { isForeignCurrency, modernBrazilianPhones } from "./normalize";
import type { PrefilterOrigin } from "./prefilter";

export interface MarketCheck {
  brazil: boolean;
  /** Why it looks Brazilian ("R$", "+55", "telefone", "cidade", "loja cadastrada"…). */
  evidence: string[];
  /** Why it looks foreign ("moeda estrangeira", "espanhol: dueño"…). */
  foreign: string[];
}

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
    /\b(for sale|asking price|price:|miles|mileage|obo|one owner|kms only|dm for price|kms? driven|(?:1st|2nd|first|second|single) owner|well maintained|fully loaded|insurance (?:valid|till|upto|up to))\b/,
  ],
  ["inglês da Índia", /\b(rto|lakhs?|crores?|ex-showroom|showroom condition)\b/],
  ["francês", /\b(a vendre|prix|controle technique|premiere main)\b/],
  ["alemão/sueco/holandês", /\b(zu verkaufen|verkaufe|saljes|salges|te koop|kilometerstand)\b/],
  // Folding keeps the dotless "ı": "satılık" stays "satılık", "değişensiz" becomes "degisensiz".
  [
    "turco",
    /(?<![\p{L}\d])(sat[iı]l[iı]k|sahibinden|hatas[iı]z|boyas[iı]z|degisensiz|tramer|takas|kasko|otomobil|vites)(?![\p{L}\d])/u,
  ],
];

const FOREIGN_PLACES =
  /\b(argentina|buenos aires|cordoba|mendoza|uruguay|uruguai|montevideo|punta del este|paraguay|paraguai|asuncion|chile|santiago de chile|bolivia|peru|lima peru|colombia|bogota|medellin|mexico|cdmx|guadalajara|monterrey|espana|madrid|barcelona|portugal|lisboa|porto portugal|coimbra|angola|luanda|mocambique|maputo|italia|milano|miami|texas|california|canada|sverige|stockholm|goteborg|india|indore|mumbai|delhi|bangalore|bengaluru|hyderabad|chennai|kolkata|ahmedabad|gurgaon|gurugram|noida|jaipur|chandigarh|lucknow|pakistan|lahore|karachi|islamabad|dubai|abu dhabi|sharjah|qatar|doha|riyadh|jeddah|kuwait|turkiye|turkey|turquia|istanbul|izmir|ankara|antalya|bursa|gaziemir)\b/;

/** Words that only Brazilian car ads use. */
const BRAZIL_WORDS =
  /\b(ipva|fipe|detran|laudo cautelar|cautelar aprovad[oa]|placa mercosul|licenciad[oa]|emplacad[oa]|transferencia gratis|documentacao ok|vistoria cautelar)\b/;

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** States by name ("Pará" only with its accent: "para" is a common word). */
const STATE_NAMES = new RegExp(
  `\\b(${[...Object.values(UFS), ...Object.keys(STATE_ALIASES)]
    .filter((name) => name !== "Pará")
    .map(fold)
    .join("|")})\\b`,
);
/**
 * State codes only in uppercase ("es", "pe", "ms" are common words elsewhere)
 * and never "AC", which is air conditioning far more often than Acre (Acre
 * still counts by name or by its cities).
 */
const UF_CODES_UPPER =
  "AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO";
const UF_UPPER = new RegExp(`\\b(${UF_CODES_UPPER})\\b`);
/** In a caption written in capitals, a code counts only after "/" or "-" or in parentheses. */
const UF_UPPER_MARKED = new RegExp(
  `(?:[/–-]\\s?(?:${UF_CODES_UPPER})\\b|\\((?:${UF_CODES_UPPER})\\))`,
);

function shouting(raw: string): boolean {
  const letters = raw.match(/\p{L}/gu) ?? [];
  if (letters.length < 20) return false;
  const upper = letters.filter((c) => c !== c.toLowerCase()).length;
  return upper / letters.length > 0.7;
}

/** Lowercase codes count only as "curitiba/pr", "curitiba - pr" or "em sp". */
const UF_LOWER_MARKED = new RegExp(`(?:[/–-]\\s?|\\bem\\s)(?:${UF_CODES_UPPER.toLowerCase()})\\b`);

function mentionsState(raw: string, text: string): boolean {
  if (STATE_NAMES.test(text) || /(?<!\p{L})Pará(?!\p{L})/u.test(raw)) return true;
  if (UF_LOWER_MARKED.test(raw)) return true;
  return shouting(raw) ? UF_UPPER_MARKED.test(raw) : UF_UPPER.test(raw);
}

/** A price in rupees as Indians write it: "Rs 12,50,000" or the lakh grouping alone. */
const RUPEES = /\bRs\.?\s?\d|\b\d{1,2},\d{2},\d{3}\b/;
/** Letters of the Turkish alphabet that Portuguese does not have. */
const TURKISH_LETTERS = /[ıİşŞğĞ]/;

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

  if (isForeignCurrency(text) || (!strongBrazil && RUPEES.test(raw))) {
    foreign.push("moeda estrangeira");
    strongForeign = true;
  }
  if (FOREIGN_PHONE.test(text)) {
    foreign.push("telefone de outro país");
    strongForeign = true;
  }
  if (/ñ/i.test(raw)) foreign.push("espanhol: ñ");
  const turkish = raw.match(TURKISH_LETTERS);
  if (turkish) foreign.push(`turco: ${turkish[0]}`);
  for (const [language, re] of FOREIGN_WORDS) {
    const m = text.match(re);
    if (m) foreign.push(`${language}: ${m[0]}`);
  }
  const place = text.match(FOREIGN_PLACES);
  if (place) foreign.push(`lugar: ${place[0]}`);

  if (modernBrazilianPhones(raw).length > 0) evidence.push("telefone");
  const where = parseQuery(raw.slice(0, 1500), { expand: false });
  if (where.city) evidence.push(`cidade: ${where.city}`);
  else if (mentionsState(raw, text)) evidence.push("estado");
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
