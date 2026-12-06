/**
 * Recall campaigns as the site shows them: the texts shared by the model guides and the listing
 * page, and the campaigns that may cover one listing. Pure; the data is content/recalls.ts.
 */
import { type RecallCampaign, RECALLS } from "@/content/recalls";
import { type Fuel, impliedFuel } from "@/lib/taxonomy";

const joinPt = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;

const MONTHS = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });
const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

/** "atendimento desde 02/08/2021", "atendimento desde março de 2019", "reparos previstos para …". */
export function recallStartText(campaign: RecallCampaign): string | null {
  const { start, planned } = campaign;
  if (!start) return null;
  const [year, month, day] = start.split("-").map(Number) as [number, number, number?];
  const date = new Date(Date.UTC(year, month - 1, day ?? 1, 12));
  const when = day ? DAY.format(date) : `${MONTHS.format(date)} de ${year}`;
  return planned ? `reparos previstos para ${when}` : `atendimento desde ${when}`;
}

/** Small counts in words ("três carros", "duas campanhas"). */
export const countPt = (n: number, feminine = false) =>
  n === 1
    ? feminine
      ? "uma"
      : "um"
    : n === 2
      ? feminine
        ? "duas"
        : "dois"
      : n === 3
        ? "três"
        : n === 4
          ? "quatro"
          : `${n}`;

/**
 * "Outras duas campanhas atingiram um único carro desta geração cada uma (comunicados …)."
 * `scope` follows "carro(s)": " desta geração" in the guides, "" on a listing.
 */
export function fewUnitsText(
  few: { number: string; units: number }[],
  others: boolean,
  scope = " desta geração",
): string {
  const numbers = few.map((f) => f.number);
  const refs = `${numbers.length === 1 ? "comunicado" : "comunicados"} ${joinPt(numbers)}`;
  const max = Math.max(...few.map((f) => f.units));
  const min = Math.min(...few.map((f) => f.units));
  const cars =
    max === 1
      ? "um único carro"
      : min === max
        ? `só ${countPt(max)} carros`
        : `de ${countPt(min)} a ${countPt(max)} carros`;
  if (few.length === 1) {
    return `${others ? "Outra" : "Uma"} campanha atingiu ${cars}${scope} (${refs}).`;
  }
  const count = countPt(few.length, true);
  const subject = others
    ? `Outras ${count} campanhas`
    : `${count[0]!.toUpperCase()}${count.slice(1)} campanhas`;
  return `${subject} atingiram ${cars}${scope} cada uma (${refs}).`;
}

export interface ListingRecall {
  number: string;
  part: string;
  /** The part of the model the campaign is limited to ("híbridos plug-in (T8)"), if any. */
  only: string | null;
  problem: string;
  repair: string;
  meanwhile: string | null;
  /** "atendimento desde 02/08/2021" or null. */
  start: string | null;
}

export interface ListingRecalls {
  /** Newest notice first. */
  items: ListingRecall[];
  /** One line for the campaigns that called only 1 to 4 cars of the model. */
  fewUnits: string | null;
  /** Campaigns of the same model and year left out for naming another engine or fuel. */
  otherEngines: number;
}

/**
 * The campaigns that may cover a listed car: same model and a model year inside the campaign.
 * A campaign limited to an engine or fuel is left out only when the listing names another one;
 * when the listing does not say, it stays, with the limit shown ("só híbridos plug-in (T8)").
 * Limits the taxonomy cannot check ("versão Excellence", "blindados pela Carbon") always stay.
 * Null without a model year (nothing to compare).
 */
export function listingRecalls(car: {
  modelId: string;
  yearModel: number | null;
  engineId: string | null;
  fuel: Fuel | null;
}): ListingRecalls | null {
  const year = car.yearModel;
  if (year === null) return null;
  const fuel = car.fuel ?? (car.engineId ? impliedFuel(car.engineId) : undefined) ?? null;
  const items: ListingRecall[] = [];
  const few: { number: string; units: number }[] = [];
  let otherEngines = 0;
  for (const campaign of [...RECALLS].reverse()) {
    const vehicle = campaign.vehicles.find(
      (v) => v.modelId === car.modelId && v.yearStart <= year && year <= v.yearEnd,
    );
    if (!vehicle) continue;
    if (
      (vehicle.engineIds && car.engineId && !vehicle.engineIds.includes(car.engineId)) ||
      (vehicle.fuels && fuel && !vehicle.fuels.includes(fuel))
    ) {
      otherEngines++;
      continue;
    }
    if (vehicle.units !== undefined) {
      few.push({ number: campaign.number, units: vehicle.units });
      continue;
    }
    items.push({
      number: campaign.number,
      part: campaign.part,
      only: vehicle.only ?? null,
      problem: campaign.problem,
      repair: campaign.repair,
      meanwhile: campaign.meanwhile ?? null,
      start: recallStartText(campaign),
    });
  }
  return {
    items,
    fewUnits: few.length ? fewUnitsText(few.reverse(), items.length > 0, "") : null,
    otherEngines,
  };
}
