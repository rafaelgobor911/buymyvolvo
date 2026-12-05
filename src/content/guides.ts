/**
 * Model guides (/guia/<slug>). DRAFT editorial texts (REVISAR), to be reviewed
 * by the product owner before `reviewed: true`, which turns on indexing, the
 * sitemap and the links from the rest of the site.
 *
 * Facts (generations, platforms, engines, versions, years) are not written
 * here: lib/guides builds them from the taxonomy, so a fix there fixes every
 * page. Here only what the taxonomy cannot say, kept descriptive: no market
 * data (prices, FIPE, depreciation) and no claims about defect rates.
 */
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
}

export const GUIDES: GuideContent[] = [
  {
    slug: "xc60",
    modelIds: ["xc60"],
    name: "XC60",
    reviewed: false,
    updatedAt: "2026-12-05",
    intro: [
      "O XC60 é o SUV médio da Volvo, com cinco lugares. Este guia reúne o que muda entre as gerações, os motores e as versões vendidos no Brasil e o que conferir antes de comprar um usado.",
    ],
    generationNotes: {
      "xc60-1": "Usa a mesma plataforma do S60 e do V60 da época.",
      "xc60-2":
        "Usa a mesma plataforma do XC90, do S90 e do V90. É a geração que trouxe o híbrido plug-in T8 ao XC60.",
    },
  },
  {
    slug: "xc40",
    modelIds: ["xc40", "ex40"],
    name: "XC40 e EX40",
    reviewed: false,
    updatedAt: "2026-12-05",
    intro: [
      "O XC40 é o SUV compacto da Volvo, com cinco lugares. Teve versões a gasolina, híbrida plug-in e 100% elétrica. A elétrica, antes chamada XC40 Recharge Pure Electric, passou a se chamar EX40 em 2024: é o mesmo carro com outro nome, por isso os dois estão neste guia.",
      "Ao comparar anúncios, um XC40 elétrico de 2023 e um EX40 de 2024 são o mesmo modelo. Na busca do site, “xc40 elétrico” já traz os dois.",
    ],
    generationNotes: {
      xc40: "Usa a mesma plataforma do C40 e do EC40.",
      ex40: "Novo nome do XC40 elétrico.",
    },
  },
  {
    slug: "xc90",
    modelIds: ["xc90"],
    name: "XC90",
    reviewed: false,
    updatedAt: "2026-12-05",
    intro: [
      "O XC90 é o SUV grande da Volvo, com até sete lugares. Este guia reúne o que muda entre as gerações, os motores e as versões vendidos no Brasil e o que conferir antes de comprar um usado.",
    ],
    generationNotes: {
      "xc90-1": "Primeiro SUV da Volvo. Usa a mesma plataforma do S80 e do V70 da época.",
      "xc90-2":
        "Estreou a plataforma usada depois pelo XC60, pelo S90 e pelo V90, e trouxe o híbrido plug-in T8.",
    },
  },
  {
    slug: "v40",
    modelIds: ["v40", "v40-cc"],
    name: "V40 e V40 Cross Country",
    reviewed: false,
    updatedAt: "2026-12-05",
    intro: [
      "O nome V40 teve duas vidas: primeiro uma perua média e, depois, um hatch compacto. O V40 Cross Country é a variante do hatch com visual aventureiro e suspensão um pouco mais alta.",
      "Os dois saíram de linha, então todo anúncio é de usado. Na busca do site, “v40” já inclui o Cross Country.",
    ],
    generationNotes: {
      "v40-1": "Perua média, produzida na Holanda.",
      "v40-2": "Hatch compacto.",
      "v40-cc": "Variante do hatch, com visual aventureiro e suspensão mais alta.",
    },
  },
];
