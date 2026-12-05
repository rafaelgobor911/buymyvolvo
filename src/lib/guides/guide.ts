/**
 * Model guides: the editorial drafts of content/guides.ts plus the facts the
 * taxonomy holds (generations, engines and versions sold in Brazil, years).
 * Pure. No market data.
 */
import { checklistFor } from "@/content/checklists";
import { GUIDES, type GuideContent } from "@/content/guides";
import { type RecallCampaign, RECALLS } from "@/content/recalls";
import { landingPath } from "@/lib/seo/landing";
import {
  BODY_LABELS,
  BODY_TITLES,
  brazilEnginesFor,
  brazilYearsFor,
  type EngineDef,
  FUEL_LABELS,
  FUELS,
  type Fuel,
  type Generation,
  getModel,
  impliedFuel,
  isEngineCompatible,
  type ModelDef,
  type TrimDef,
  trimsForSelect,
} from "@/lib/taxonomy";
import { engineExplanation, fuelMeaning, TRIM_MEANING } from "@/lib/taxonomy/explain";

export const GUIDE_ROOT = "/guia";

export const guidePath = (guide: GuideContent) => `${GUIDE_ROOT}/${guide.slug}`;

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);

/** Guides the owner reviewed: indexed, in the sitemap and linked from the site. */
export const reviewedGuides = () => GUIDES.filter((g) => g.reviewed);

/** The reviewed guide that covers a model (or its parent), for links on model pages. */
export function reviewedGuideFor(modelId: string): GuideContent | undefined {
  const parent = getModel(modelId)?.parentId;
  return reviewedGuides().find(
    (g) => g.modelIds.includes(modelId) || (!!parent && g.modelIds.includes(parent)),
  );
}

/** "Guia do Volvo XC60 usado" */
export const guideTitle = (guide: GuideContent) => `Guia do Volvo ${guide.name} usado`;

const joinPt = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;

const yearsText = (start: number, end: number | null) =>
  end === null ? `desde ${start}` : start === end ? `${start}` : `${start} a ${end}`;

const minEnd = (a: number | null, b: number | null) =>
  a === null ? b : b === null ? a : Math.min(a, b);
const maxEnd = (ends: (number | null)[]) =>
  ends.some((e) => e === null) ? null : Math.max(...(ends as number[]));

interface Span {
  start: number;
  end: number | null;
}

/** The union of the spans, or null when there is none. */
function union(spans: Span[]): Span | null {
  if (!spans.length) return null;
  return { start: Math.min(...spans.map((s) => s.start)), end: maxEnd(spans.map((s) => s.end)) };
}

/** A span cut to the generations it overlaps. */
function within(span: Span, gens: Generation[]): Span[] {
  return gens.flatMap((g) => {
    const start = Math.max(span.start, g.yearStart);
    const end = minEnd(span.end, g.yearEnd);
    return end !== null && end < start ? [] : [{ start, end }];
  });
}

export interface GuideGen {
  model: ModelDef;
  gen: Generation;
}

export interface GuideGeneration {
  id: string;
  name: string;
  years: string;
  body: string;
  note: string | null;
}

export interface GuideEngine {
  /** Taxonomy id; null for engines it does not hold yet (XC90 3.2 and V8). */
  id: string | null;
  name: string;
  explanation: string;
  /** Years in Brazil inside the generation, when narrower than it (D5 on the XC60 1ª: 2015 a 2017). */
  years: string | null;
  /** What the owner confirmed: mechanics under the same name, power, gearbox. */
  notes: string[];
}

export interface GuideEngineGeneration {
  id: string;
  /** "XC60 1ª geração" */
  name: string;
  years: string;
  engines: GuideEngine[];
  /** A note under the list (a gearbox shared by every engine). */
  note: string | null;
}

export interface GuideTrim {
  id: string;
  name: string;
  years: string;
  /** Models that had it, when not all of the guide's did. */
  onlyIn: string[];
}

export interface GuideRecall {
  number: string;
  part: string;
  /** Model years of this generation in the campaign ("2015 a 2024"). */
  years: string;
  /** "híbridos plug-in (T8)", "versão Excellence". */
  only: string | null;
  problem: string;
  repair: string;
  meanwhile: string | null;
  /** "atendimento desde 02/08/2021", "reparos previstos para 23/12/2026" or null. */
  start: string | null;
}

export interface GuideRecallGeneration {
  id: string;
  name: string;
  years: string;
  /** Newest notice first. */
  items: GuideRecall[];
  /** One line for the campaigns that called only 1 to 4 cars of the generation. */
  fewUnits: string | null;
}

export interface GuideFacts {
  models: ModelDef[];
  /** "SUV", "Perua e hatch". */
  body: string;
  /** Model years in Brazil, all models together ("desde 2009"). */
  years: string;
  generations: GuideGeneration[];
  /** Engines of each generation, in the guide's order (generations with none are left out). */
  engineGenerations: GuideEngineGeneration[];
  /** Generations with no engine known (said on the page, not hidden). */
  generationsWithoutEngines: string[];
  /** Fuels of the guide's engines, in the usual order ("Gasolina", "Híbrido plug-in"). */
  fuels: string[];
  trimEras: { label: string | null; items: GuideTrim[] }[];
  trimNote: string;
  /** Recall campaigns by generation (every generation, even with none). */
  recalls: GuideRecallGeneration[];
  checklist: string[];
  /** The guide's search, also the alert's ("modelo=xc40,ex40"). */
  searchParams: { modelo: string };
  landingLinks: { path: string; label: string }[];
}

const genName = ({ model, gen }: GuideGen) =>
  gen.name === model.name ? model.name : `${model.name} ${gen.name}`;

/** Engines the taxonomy offers a generation in Brazil, with their years inside it. */
export function taxonomyEnginesOf({ model, gen }: GuideGen): { engine: EngineDef; span: Span }[] {
  const window = { min: gen.yearStart, max: gen.yearEnd ?? undefined };
  return brazilEnginesFor(model.id).flatMap((engine) => {
    if (!isEngineCompatible(engine.id, model.id, window)) return [];
    const span = union(brazilYearsFor(engine.id, model.id).flatMap((s) => within(s, [gen])));
    return span ? [{ engine, span }] : [];
  });
}

const sameSpan = (a: Span, b: Span) => a.start === b.start && a.end === b.end;

interface GenEngine {
  fuels: Fuel[];
  item: GuideEngine;
}

/** The generation's engines: the guide's curated list when it has one, else the taxonomy's. */
function generationEngines(guide: GuideContent, g: GuideGen): GenEngine[] {
  const offered = taxonomyEnginesOf(g);
  const genSpan = { start: g.gen.yearStart, end: g.gen.yearEnd };
  const fromTaxonomy = (id: string, fuel: Fuel | undefined, notes: string[]): GenEngine | null => {
    const found = offered.find((o) => o.engine.id === id);
    if (!found) return null; // guide.test.ts keeps the curated lists in line with the taxonomy
    return {
      fuels: fuel ? [fuel] : found.engine.fuels,
      item: {
        id,
        name: found.engine.name,
        explanation: engineExplanation(id, fuel) ?? "",
        years: sameSpan(found.span, genSpan) ? null : yearsText(found.span.start, found.span.end),
        notes,
      } satisfies GuideEngine,
    };
  };
  const curated = guide.engines?.[g.gen.id];
  if (!curated) return offered.flatMap((o) => fromTaxonomy(o.engine.id, undefined, []) ?? []);
  return curated.flatMap((c): GenEngine[] => {
    if (c.engineId) return [fromTaxonomy(c.engineId, c.fuel, c.notes ?? [])].filter((e) => !!e);
    const fuel = c.fuel ?? "gasolina";
    return [
      {
        fuels: [fuel],
        item: {
          id: null,
          name: c.name ?? "",
          explanation: fuelMeaning(fuel),
          years: null,
          notes: c.notes ?? [],
        } satisfies GuideEngine,
      },
    ];
  });
}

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
const countPt = (n: number, feminine = false) =>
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

/** "Outras duas campanhas atingiram um único carro desta geração cada uma (comunicados …)." */
export function fewUnitsText(few: { number: string; units: number }[], others: boolean): string {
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
    return `${others ? "Outra" : "Uma"} campanha atingiu ${cars} desta geração (${refs}).`;
  }
  const count = countPt(few.length, true);
  const subject = others
    ? `Outras ${count} campanhas`
    : `${count[0]!.toUpperCase()}${count.slice(1)} campanhas`;
  return `${subject} atingiram ${cars} desta geração cada uma (${refs}).`;
}

/** The recall campaigns of each generation, newest first; tiny ones in a single line. */
function recallGenerations(gens: GuideGen[]): GuideRecallGeneration[] {
  return gens.map((g) => {
    const items: GuideRecall[] = [];
    const few: { number: string; units: number }[] = [];
    for (const campaign of [...RECALLS].reverse()) {
      const vehicle = campaign.vehicles.find((v) => v.modelId === g.model.id);
      if (!vehicle) continue;
      const span = within({ start: vehicle.yearStart, end: vehicle.yearEnd }, [g.gen])[0];
      if (!span) continue;
      if (vehicle.units !== undefined) {
        few.push({ number: campaign.number, units: vehicle.units });
        continue;
      }
      items.push({
        number: campaign.number,
        part: campaign.part,
        years: yearsText(span.start, span.end),
        only: vehicle.only ?? null,
        problem: campaign.problem,
        repair: campaign.repair,
        meanwhile: campaign.meanwhile ?? null,
        start: recallStartText(campaign),
      });
    }
    return {
      id: g.gen.id,
      name: genName(g),
      years: yearsText(g.gen.yearStart, g.gen.yearEnd),
      items,
      fewUnits: few.length ? fewUnitsText(few.reverse(), items.length > 0) : null,
    };
  });
}

export function guideFacts(guide: GuideContent): GuideFacts {
  const models = guide.modelIds.map((id) => getModel(id)).filter((m): m is ModelDef => !!m);
  const gens: GuideGen[] = models.flatMap((model) =>
    model.generations.filter((gen) => gen.brazil !== false).map((gen) => ({ model, gen })),
  );
  const all = union(gens.map(({ gen }) => ({ start: gen.yearStart, end: gen.yearEnd })))!;

  const generations = gens.map((g) => ({
    id: g.gen.id,
    name: genName(g),
    years: yearsText(g.gen.yearStart, g.gen.yearEnd),
    body: BODY_TITLES[(g.gen.bodyTypes ?? g.model.bodyTypes)[0]!],
    note: guide.generationNotes[g.gen.id] ?? null,
  }));

  // Engines by generation: the guide's curated list or the taxonomy's.
  const byGen = gens.map((g) => ({ g, engines: generationEngines(guide, g) }));
  const engineGenerations: GuideEngineGeneration[] = byGen
    .filter((x) => x.engines.length > 0)
    .map(({ g, engines }) => ({
      id: g.gen.id,
      name: genName(g),
      years: yearsText(g.gen.yearStart, g.gen.yearEnd),
      engines: engines.map((e) => e.item),
      note: guide.engineNotes?.[g.gen.id] ?? null,
    }));
  const generationsWithoutEngines = byGen.filter((x) => !x.engines.length).map((x) => genName(x.g));
  // Fuels of single-fuel engines only: a code with several (T5) says nothing about this model.
  const allEngines = byGen.flatMap((x) => x.engines);
  const fuels = FUELS.filter((f) =>
    allEngines.some((e) => e.fuels.length === 1 && e.fuels[0] === f),
  ).map((f) => FUEL_LABELS[f]);
  const engineIds = [...new Set(allEngines.flatMap((e) => (e.item.id ? [e.item.id] : [])))];

  // Versions, cut to the generations of each model they overlap; split by launch at the 2023
  // renaming (a version launched before it may run past 2022: its years say so).
  const trims = trimsForSelect()
    .map(({ trim }) => trimFacts(trim, models, gens))
    .filter((t): t is NonNullable<typeof t> => !!t);
  const before = trims.filter((t) => t.start < 2023).map((t) => t.item);
  const after = trims.filter((t) => t.start >= 2023).map((t) => t.item);
  const renamed = before.length > 0 && after.length > 0;
  const trimEras = renamed
    ? [
        { label: "Lançadas até 2022", items: before },
        { label: "Lançadas desde 2023", items: after },
      ]
    : [{ label: null, items: [...before, ...after] }];

  // What to check: every engine of the guide, oldest year in Brazil, general items last.
  const general = checklistFor({
    modelId: models[0]!.id,
    engineId: null,
    fuel: null,
    yearModel: null,
  });
  const specific = new Set<string>();
  for (const engineId of engineIds) {
    for (const item of checklistFor({
      modelId: models[0]!.id,
      engineId,
      fuel: impliedFuel(engineId) ?? null,
      yearModel: all.start,
    })) {
      if (!general.includes(item)) specific.add(item);
    }
  }

  // The search: base models only (searching the V40 already includes the Cross Country).
  const base = models.filter((m) => !m.parentId || !guide.modelIds.includes(m.parentId));
  const bodies = [...new Set(models.flatMap((m) => m.bodyTypes))].map((b) => BODY_LABELS[b]);
  return {
    models,
    body: joinPt(bodies).replace(/^./, (c) => c.toUpperCase()),
    years: yearsText(all.start, all.end),
    generations,
    engineGenerations,
    generationsWithoutEngines,
    fuels,
    trimEras,
    trimNote: [
      `${TRIM_MEANING}.`,
      renamed && "Em 2023, a Volvo trocou os nomes das versões.",
      guide.trimNote,
    ]
      .filter(Boolean)
      .join(" "),
    recalls: recallGenerations(gens),
    checklist: [...specific, ...general],
    searchParams: { modelo: base.map((m) => m.id).join(",") },
    landingLinks: models.map((m) => ({
      path: landingPath({ modelId: m.id }),
      label: `${m.name} à venda`,
    })),
  };
}

function trimFacts(trim: TrimDef, models: ModelDef[], gens: GuideGen[]) {
  const baseOf = (m: ModelDef) => m.parentId ?? m.id;
  const fits = gens.filter(
    ({ model }) =>
      (!trim.modelIds ||
        trim.modelIds.includes(model.id) ||
        trim.modelIds.includes(baseOf(model))) &&
      !trim.exceptModelIds?.includes(model.id) &&
      !trim.exceptModelIds?.includes(baseOf(model)),
  );
  const spans = fits.flatMap(({ gen }) =>
    within({ start: trim.yearStart, end: trim.yearEnd }, [gen]),
  );
  const span = union(spans);
  if (!span) return null;
  const inModels = models.filter((m) =>
    fits.some(
      ({ model, gen }) =>
        model === m && within({ start: trim.yearStart, end: trim.yearEnd }, [gen]).length > 0,
    ),
  );
  return {
    start: span.start,
    item: {
      id: trim.id,
      name: trim.name,
      years: yearsText(span.start, span.end),
      onlyIn: inModels.length === models.length ? [] : inModels.map((m) => m.name),
    } satisfies GuideTrim,
  };
}
