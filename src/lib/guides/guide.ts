/**
 * Model guides: the editorial drafts of content/guides.ts plus the facts the
 * taxonomy holds (generations, engines and versions sold in Brazil, years).
 * Pure. No market data.
 */
import { checklistFor } from "@/content/checklists";
import { GUIDES, type GuideContent } from "@/content/guides";
import { landingPath } from "@/lib/seo/landing";
import {
  BODY_LABELS,
  BODY_TITLES,
  brazilEnginesFor,
  FUEL_LABELS,
  FUELS,
  type Generation,
  getEngine,
  getModel,
  impliedFuel,
  isEngineCompatible,
  type ModelDef,
  type TrimDef,
  trimsForSelect,
} from "@/lib/taxonomy";
import { engineExplanation, TRIM_MEANING } from "@/lib/taxonomy/explain";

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

interface GuideGen {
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
  id: string;
  name: string;
  explanation: string;
  /** Generations that had it, when not all of the guide's did. */
  generations: string[];
  /** Years in Brazil, when the taxonomy narrows them (D5 on the XC60: 2015 a 2020). */
  years: string | null;
}

export interface GuideTrim {
  id: string;
  name: string;
  years: string;
  /** Models that had it, when not all of the guide's did. */
  onlyIn: string[];
}

export interface GuideFacts {
  models: ModelDef[];
  /** "SUV", "Perua e hatch". */
  body: string;
  /** Model years in Brazil, all models together ("desde 2009"). */
  years: string;
  generations: GuideGeneration[];
  /** Engines grouped by fuel, in the usual order; codes with several fuels last. */
  engineGroups: { label: string; items: GuideEngine[] }[];
  /** Generations with no engine in the taxonomy (said on the page, not hidden). */
  generationsWithoutEngines: string[];
  trimEras: { label: string | null; items: GuideTrim[] }[];
  trimNote: string;
  checklist: string[];
  /** The guide's search, also the alert's ("modelo=xc40,ex40"). */
  searchParams: { modelo: string };
  landingLinks: { path: string; label: string }[];
}

const genName = ({ model, gen }: GuideGen) =>
  gen.name === model.name ? model.name : `${model.name} ${gen.name}`;

function engineYears(engineId: string, gens: GuideGen[]): Span | null {
  const engine = getEngine(engineId)!;
  const spans = gens.flatMap(({ model, gen }) => {
    const offers: Span[] = Array.isArray(engine.brazil)
      ? engine.brazil
          .filter((o) => o.modelIds.some((id) => id === model.id || id === model.parentId))
          .map((o) => ({ start: o.yearStart, end: o.yearEnd }))
      : [{ start: engine.yearStart, end: engine.yearEnd }];
    return offers.flatMap((o) => within(o, [gen]));
  });
  return union(spans);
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

  // Engines offered in Brazil, with the generations whose platform takes them.
  const engineIds = [...new Set(models.flatMap((m) => brazilEnginesFor(m.id).map((e) => e.id)))];
  const engines = engineIds.map((id) => {
    const withEngine = gens.filter(
      ({ model, gen }) =>
        brazilEnginesFor(model.id).some((e) => e.id === id) &&
        isEngineCompatible(id, model.id, { min: gen.yearStart, max: gen.yearEnd ?? undefined }),
    );
    const span = engineYears(id, withEngine);
    const genSpan = union(
      withEngine.map(({ gen }) => ({ start: gen.yearStart, end: gen.yearEnd })),
    );
    const narrowed = span && genSpan && (span.start !== genSpan.start || span.end !== genSpan.end);
    const engine = getEngine(id)!;
    return {
      fuels: engine.fuels,
      item: {
        id,
        name: engine.name,
        explanation: engineExplanation(id) ?? "",
        generations: withEngine.length === gens.length ? [] : withEngine.map(genName),
        years: narrowed ? yearsText(span.start, span.end) : null,
      } satisfies GuideEngine,
      gens: withEngine,
    };
  });
  const engineGroups: GuideFacts["engineGroups"] = [];
  for (const fuel of FUELS) {
    const items = engines.filter((e) => e.fuels.length === 1 && e.fuels[0] === fuel);
    if (items.length)
      engineGroups.push({ label: FUEL_LABELS[fuel], items: items.map((e) => e.item) });
  }
  const several = engines.filter((e) => e.fuels.length > 1);
  if (several.length) {
    engineGroups.push({ label: "Mais de um combustível", items: several.map((e) => e.item) });
  }
  const generationsWithoutEngines = gens
    .filter((g) => !engines.some((e) => e.gens.includes(g)))
    .map(genName);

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
  for (const e of engines) {
    for (const item of checklistFor({
      modelId: models[0]!.id,
      engineId: e.item.id,
      fuel: impliedFuel(e.item.id) ?? null,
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
    engineGroups,
    generationsWithoutEngines,
    trimEras,
    trimNote: renamed
      ? `${TRIM_MEANING}. Em 2023, a Volvo trocou os nomes das versões.`
      : `${TRIM_MEANING}.`,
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
      !trim.modelIds || trim.modelIds.includes(model.id) || trim.modelIds.includes(baseOf(model)),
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
