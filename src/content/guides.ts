/**
 * Model guides (/guia/<slug>). Editorial texts reviewed by the product owner
 * (05/12/2026). `reviewed: true` turns on indexing, the sitemap and the links
 * from the rest of the site; a new guide starts as `false` (draft).
 *
 * Facts (generations, platforms, engines, versions, years) are not written
 * here: lib/guides builds them from the taxonomy, so a fix there fixes every
 * page. Here only what the taxonomy cannot say, kept descriptive: no market
 * data (prices, FIPE, depreciation), no claims about defect rates and no
 * number the owner was not sure of.
 */
import type { Fuel } from "@/lib/taxonomy/types";

/** An engine of one generation in Brazil, with what the owner confirmed about it. */
export interface GuideEngineContent {
  /** Taxonomy id: the name, the explanation and the years in Brazil come from it. */
  engineId?: string;
  /** Only for engines the taxonomy does not hold yet (XC90 3.2 and V8, the V40 perua's). */
  name?: string;
  /** Narrows the explanation when the code had several fuels but not here (gasoline if no id). */
  fuel?: Fuel;
  /** Mechanics under the same name, power, gearbox: only what is certain. */
  notes?: string[];
}

export interface GuideContent {
  slug: string;
  /** Models covered, main one first (variants listed explicitly). */
  modelIds: string[];
  /** As used in titles: "XC60", "XC40 e EX40". */
  name: string;
  reviewed: boolean;
  /** Last content change (yyyy-mm-dd), shown on the page and in the structured data. */
  updatedAt: string;
  /** Opening paragraphs. */
  intro: string[];
  /** One short note per generation id of the taxonomy (optional). */
  generationNotes: Record<string, string>;
  /**
   * Engines of a generation, in display order. A generation listed here names
   * every engine the taxonomy offers it in Brazil (a test checks); the others
   * show the taxonomy's list as is.
   */
  engines?: Record<string, GuideEngineContent[]>;
  /** A note under a generation's engines (a gearbox all of them shared). */
  engineNotes?: Record<string, string>;
  /** An extra sentence in the versions section. */
  trimNote?: string;
}

export const GUIDES: GuideContent[] = [
  {
    slug: "xc60",
    modelIds: ["xc60"],
    name: "XC60",
    reviewed: true,
    updatedAt: "2026-12-05",
    intro: [
      "O XC60 é o SUV médio da Volvo, com cinco lugares. Este guia reúne o que muda entre as gerações, os motores e as versões vendidos no Brasil e o que conferir antes de comprar um usado.",
    ],
    generationNotes: {
      "xc60-1": "Usa a mesma plataforma do S60 e do V60 da época.",
      "xc60-2":
        "Usa a mesma plataforma do XC90, do S90 e do V90. É a geração que trouxe o híbrido plug-in T8 ao XC60.",
    },
    engines: {
      "xc60-1": [
        {
          engineId: "t5",
          fuel: "gasolina",
          notes: [
            "Até os 2013/2014 (ano de fabricação/ano-modelo): 4 cilindros de origem Ford, com câmbio Powershift de dupla embreagem.",
            "A partir dos 2014/2014: 4 cilindros Drive-E, da própria Volvo, com câmbio automático Aisin de 8 marchas.",
          ],
        },
        {
          engineId: "t6",
          notes: [
            "No lançamento, 6 cilindros de 285 cv. Depois veio uma evolução mais potente do mesmo 6 cilindros.",
            "Em 2015 chegou o T6 Drive-E: 4 cilindros com turbo e compressor, câmbio de 8 marchas e só tração dianteira.",
          ],
        },
        { engineId: "d5" },
      ],
      "xc60-2": [
        {
          engineId: "t5",
          fuel: "gasolina",
          notes: [
            "O mesmo 4 cilindros Drive-E, com câmbio de 8 marchas, do fim da 1ª geração. Era o motor mais forte do XC60 até a chegada do T8.",
          ],
        },
        { engineId: "t8" },
        { engineId: "d5" },
      ],
    },
    engineNotes: {
      "xc60-2": "O T6 ficou só na 1ª geração.",
    },
  },
  {
    slug: "xc40",
    modelIds: ["xc40", "ex40"],
    name: "XC40 e EX40",
    reviewed: true,
    updatedAt: "2026-12-05",
    intro: [
      "O XC40 é o SUV compacto da Volvo, com cinco lugares. Teve versões a gasolina, híbrida plug-in e 100% elétrica. A elétrica, antes chamada XC40 Recharge Pure Electric, passou a se chamar EX40 em 2024: é o mesmo carro com outro nome, por isso os dois estão neste guia.",
      "Ao comparar anúncios, um XC40 elétrico de 2023 e um EX40 de 2024 são o mesmo modelo. Na busca do site, “xc40 elétrico” já traz os dois.",
    ],
    generationNotes: {
      xc40: "Usa a mesma plataforma do C40 e do EC40.",
      ex40: "Novo nome do XC40 elétrico.",
    },
    engines: {
      xc40: [
        { engineId: "t4" },
        { engineId: "t5" },
        {
          engineId: "twin-motor",
          notes: ["Nos anúncios do XC40 elétrico, também aparece como P8."],
        },
        {
          engineId: "single-motor",
          notes: ["Nos anúncios do XC40 elétrico, também aparece como P6."],
        },
      ],
    },
  },
  {
    slug: "xc90",
    modelIds: ["xc90"],
    name: "XC90",
    reviewed: true,
    updatedAt: "2026-12-05",
    intro: [
      "O XC90 é o SUV grande da Volvo, com até sete lugares. Este guia reúne o que muda entre as gerações, os motores e as versões vendidos no Brasil e o que conferir antes de comprar um usado.",
    ],
    generationNotes: {
      "xc90-1": "Primeiro SUV da Volvo. Usa a mesma plataforma do S80 e do V70 da época.",
      "xc90-2":
        "Estreou a plataforma usada depois pelo XC60, pelo S90 e pelo V90, e trouxe o híbrido plug-in T8.",
    },
    engines: {
      "xc90-1": [
        { name: "3.2", notes: ["6 cilindros."] },
        { engineId: "t6", notes: ["6 cilindros de 2,9 litros, com dois turbos (biturbo)."] },
        { name: "V8", notes: ["8 cilindros em V."] },
      ],
      "xc90-2": [
        {
          engineId: "t6",
          notes: ["Outro motor com o mesmo nome: 4 cilindros Drive-E, com turbo e compressor."],
        },
        { engineId: "t8" },
        { engineId: "d5" },
      ],
    },
    engineNotes: {
      "xc90-1": "O XC90 não teve o motor T5 no Brasil, em nenhuma geração.",
    },
    trimNote:
      "Na 2ª geração, a Momentum era a versão de entrada, e a Inscription e a R-Design eram as mais completas: uma de estilo mais clássico, a outra mais esportivo.",
  },
  {
    slug: "v40",
    modelIds: ["v40", "v40-cc"],
    name: "V40 e V40 Cross Country",
    reviewed: true,
    updatedAt: "2026-12-05",
    intro: [
      "O nome V40 teve duas vidas: primeiro uma perua média e, depois, um hatch compacto. O V40 Cross Country é a variante do hatch com visual aventureiro e suspensão um pouco mais alta.",
      "Os dois saíram de linha, então todo anúncio é de usado. Na busca do site, “v40” já inclui o Cross Country.",
    ],
    generationNotes: {
      "v40-1": "Perua média.",
      "v40-2": "Hatch compacto.",
      "v40-cc": "Variante do hatch, com visual aventureiro e suspensão mais alta.",
    },
    engines: {
      "v40-1": [
        { name: "2.0", notes: ["Aspirado (sem turbo), de 136 cv."] },
        { name: "2.0 Turbo", notes: ["Turbo de baixa pressão."] },
        { name: "T4", notes: ["Turbo de alta pressão, de 200 cv. Era o topo de linha."] },
      ],
      "v40-2": [{ engineId: "t3" }, { engineId: "t4" }, { engineId: "t5", fuel: "gasolina" }],
      "v40-cc": [{ engineId: "t4" }, { engineId: "t5", fuel: "gasolina" }],
    },
    engineNotes: {
      "v40-1": "Todos tiveram câmbio manual de 5 marchas ou automático.",
      "v40-cc": "O Cross Country não teve o T3 no Brasil.",
    },
  },
];
