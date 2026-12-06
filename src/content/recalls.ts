/**
 * Recall campaigns of Volvo Car Brasil, from its notices ("comunicados de recall") published
 * since 2016 on the official recall page. Each campaign is summarized in our own words: the
 * notices (PDFs with the brand's name and product photos) are not copied or hosted here, and
 * the site links to the official page, where the chassis lookup also is.
 *
 * Years are model years: the notice's title, or the 10th character of the chassis range when
 * the title is broader. A campaign covers only the chassis the notice lists ("chassis não
 * sequenciais"), so the years say where to look, not that every car of those years was called.
 *
 * src/content/recalls.test.ts checks every model, engine and year against the taxonomy.
 */
import type { Fuel } from "@/lib/taxonomy";

/** Volvo Car Brasil's recall page: every notice and the lookup by chassis. */
export const VOLVO_RECALLS_URL = "https://www.volvocars.com/br/l/proprietario/recalls/";

/** Year of the first notice in this list (nº 00001). Older recalls are not here. */
export const RECALLS_SINCE = 2016;

export interface RecallVehicle {
  modelId: string;
  yearStart: number;
  yearEnd: number;
  /** Only part of the model, as the notice says: "híbridos plug-in (T8)", "versão Excellence". */
  only?: string;
  /** Engines and fuels the notice implies, for matching (the `only` text says it on the page). */
  engineIds?: string[];
  fuels?: Fuel[];
  /** The notice lists so few chassis (1 to 4) that the guide groups them in one line. */
  units?: number;
}

export interface RecallCampaign {
  /** The notice's number ("00025"). */
  number: string;
  /**
   * Start of the free repair as the notice gives it: a day ("2021-08-02"), a month ("2019-03")
   * or null when it says "imediato" without a date.
   */
  start: string | null;
  /** The repair had not started when the notice came out (parts still on the way). */
  planned?: boolean;
  vehicles: RecallVehicle[];
  /** The part, short ("Cintos da 2ª fileira"). */
  part: string;
  /** The defect and its risk. */
  problem: string;
  /** The free repair and how long it takes. */
  repair: string;
  /** What the notice asks owners to do until the repair. */
  meanwhile?: string;
}

const PLUGIN_T8 = {
  only: "híbridos plug-in (T8)",
  engineIds: ["t8"],
  fuels: ["hibrido_plugin"],
} satisfies Partial<RecallVehicle>;
const ELECTRIC = { only: "elétricos", fuels: ["eletrico"] } satisfies Partial<RecallVehicle>;

export const RECALLS: RecallCampaign[] = [
  {
    number: "00001",
    start: "2016-10-07",
    vehicles: [{ modelId: "xc90", yearStart: 2016, yearEnd: 2017 }],
    part: "Dreno do ar-condicionado",
    problem:
      "A água do ar-condicionado pode vazar para dentro do carro. A umidade pode afetar a parte elétrica: avisos no painel, motor que desliga e falha no controle dos airbags.",
    repair: "Inspeção e, se preciso, troca da mangueira do dreno (cerca de 1 hora).",
  },
  {
    number: "00002",
    start: "2016-11-09",
    vehicles: [
      { modelId: "s60", yearStart: 2011, yearEnd: 2014 },
      { modelId: "v60", yearStart: 2012, yearEnd: 2012, units: 1 },
      { modelId: "v40", yearStart: 2013, yearEnd: 2013, units: 2 },
    ],
    part: "Superaquecimento do cabeçote",
    problem:
      "Com o motor muito exigido (subida forte, reboque) ou acelerado logo depois da partida no frio, o cabeçote pode esquentar demais e vazar óleo ou líquido de arrefecimento, com risco de incêndio no cofre do motor.",
    repair:
      "Junta nova no coletor de escapamento e ajuste na válvula do arrefecimento (cerca de 2 horas).",
  },
  {
    number: "00003",
    start: "2017-01-16",
    vehicles: [
      { modelId: "v40", yearStart: 2017, yearEnd: 2017 },
      { modelId: "v40-cc", yearStart: 2017, yearEnd: 2017, units: 1 },
      { modelId: "s60", yearStart: 2017, yearEnd: 2017, units: 2 },
      { modelId: "v60", yearStart: 2017, yearEnd: 2017, units: 1 },
      { modelId: "xc60", yearStart: 2017, yearEnd: 2017 },
    ],
    part: "Airbags dianteiros e lateral do banco",
    problem:
      "A carga que enche alguns airbags (motorista, passageiro e o lateral, no encosto do banco) pode estar fora da especificação, e o airbag pode não abrir numa colisão.",
    repair: "Troca desses airbags (cerca de 2 horas).",
  },
  {
    number: "00004",
    start: "2017-03-15",
    vehicles: [{ modelId: "xc90", yearStart: 2017, yearEnd: 2017 }],
    part: "Parafusos dos airbags de cortina",
    problem:
      "Os parafusos que prendem os airbags de cortina, no teto, podem ter ficado frágeis no tratamento da superfície e quebrar. Numa colisão, a cortina pode proteger menos do que deveria.",
    repair: "Troca dos parafusos (cerca de 3 horas).",
  },
  {
    number: "00005",
    start: "2017-07-05",
    vehicles: [{ modelId: "xc90", yearStart: 2017, yearEnd: 2017 }],
    part: "Cinto da 3ª fileira (lado direito)",
    problem:
      "O gerador de gás do pré-tensionador do cinto direito da 3ª fileira pode se soltar quando dispara numa colisão e ser lançado para o porta-malas, atravessando o acabamento lateral.",
    repair: "Troca do cinto com o gerador de gás (cerca de 1 hora).",
  },
  {
    number: "00006",
    start: "2018-08-30",
    vehicles: [{ modelId: "xc40", yearStart: 2019, yearEnd: 2019 }],
    part: "Pedal do freio",
    problem:
      "O rebite do eixo do pedal do freio pode estar mal fixado, e o pedal pode sair de posição, prejudicando a frenagem.",
    repair: "Verificação e, se preciso, troca do pedal (cerca de 1 hora).",
  },
  {
    number: "00007",
    start: "2018-11-12",
    vehicles: [
      { modelId: "v60", yearStart: 2019, yearEnd: 2019 },
      { modelId: "xc40", yearStart: 2018, yearEnd: 2019 },
      { modelId: "xc60", yearStart: 2018, yearEnd: 2019 },
      { modelId: "xc90", yearStart: 2017, yearEnd: 2019 },
      { modelId: "s90", yearStart: 2017, yearEnd: 2019 },
    ],
    part: "Chamada de emergência (Volvo On Call)",
    problem:
      "Uma falha no software do módulo de conectividade pode impedir a chamada automática de emergência e o envio da localização do carro depois de um acidente.",
    repair: "Atualização do software (cerca de 1 hora).",
  },
  {
    number: "00009",
    start: "2019-03",
    vehicles: [
      { modelId: "xc60", yearStart: 2018, yearEnd: 2019 },
      { modelId: "s90", yearStart: 2018, yearEnd: 2019 },
    ],
    part: "Porcas dos trilhos dos bancos dianteiros",
    problem:
      "Podem faltar porcas nos parafusos que prendem os bancos dianteiros aos trilhos. Numa colisão, o banco pode sair de posição.",
    repair: "Conferência das porcas e colocação das que faltam (cerca de 30 minutos).",
  },
  {
    number: "00010",
    start: "2019-04-24",
    vehicles: [{ modelId: "xc90", yearStart: 2016, yearEnd: 2016 }],
    part: "Mangueira de sangria do arrefecimento",
    problem:
      "Com o calor e a umidade, a mangueira pode rachar. O líquido de arrefecimento se acumula no isolamento perto do catalisador e pode causar incêndio no cofre do motor, mesmo com o carro parado.",
    repair: "Troca por uma mangueira de material mais resistente (cerca de 3 horas).",
  },
  {
    number: "00011",
    start: "2019-10-28",
    vehicles: [
      {
        // The notice says model years 2016 to 2017; the owner confirmed the XC90 D5 only from
        // model year 2017 (built in 2016), so the diesel cars it calls are 2017.
        modelId: "xc90",
        yearStart: 2017,
        yearEnd: 2017,
        only: "diesel (D5)",
        engineIds: ["d5"],
        fuels: ["diesel"],
      },
    ],
    part: "Válvula EGR e software do motor diesel",
    problem:
      "No frio e com diesel de má qualidade, a válvula EGR e o software podem não dar conta: acumula fuligem, o motor perde força e acende a luz de falha. Em casos extremos, o coletor de admissão, de plástico, deforma.",
    repair: "Válvula EGR nova e atualização do software do motor.",
    meanwhile:
      "Se o motor perder força ou a luz de falha acender, pare o carro e chame a assistência.",
  },
  {
    number: "00012",
    start: null,
    vehicles: [
      { modelId: "s60", yearStart: 2020, yearEnd: 2020 },
      { modelId: "xc40", yearStart: 2019, yearEnd: 2020 },
      { modelId: "s90", yearStart: 2019, yearEnd: 2020 },
      { modelId: "xc60", yearStart: 2019, yearEnd: 2020 },
      { modelId: "v60", yearStart: 2019, yearEnd: 2020 },
      { modelId: "xc90", yearStart: 2019, yearEnd: 2020 },
    ],
    part: "Frenagem automática (City Safety)",
    problem:
      "O software do City Safety não acompanhou uma peça nova do sistema e lê mal a câmera. A frenagem automática de emergência fica menos eficaz; o freio comum não é afetado.",
    repair: "Atualização do software (cerca de 1 hora).",
  },
  {
    number: "00013",
    start: "2020-11-23",
    vehicles: [
      { modelId: "s60", yearStart: 2012, yearEnd: 2012, units: 1 },
      { modelId: "xc60", yearStart: 2010, yearEnd: 2013, units: 3 },
    ],
    part: "Fixação dos cintos dianteiros",
    problem:
      "O cabo de aço que prende a base do cinto dianteiro à carroceria pode se esticar com o uso e romper. Numa colisão, o cinto pode não segurar.",
    repair: "Troca de um dos pontos de fixação dos cintos (cerca de 1 hora).",
  },
  {
    number: "00014",
    start: null,
    vehicles: [{ modelId: "xc60", yearStart: 2018, yearEnd: 2020 }],
    part: "Braço do limpador do para-brisa",
    problem:
      "A porca do braço do limpador pode ter ficado com aperto abaixo do certo. O braço fica com folga e limpa mal, atrapalhando a visão; ele não chega a se soltar.",
    repair: "Reaperto da porca (cerca de 30 minutos).",
  },
  {
    number: "00015",
    start: "2021-03-22",
    vehicles: [
      { modelId: "s60", yearStart: 2001, yearEnd: 2003 },
      { modelId: "s80", yearStart: 2001, yearEnd: 2003 },
    ],
    part: "Airbag do motorista",
    problem:
      "Com calor e umidade, a carga do airbag do motorista se degrada. Ao disparar, a pressão pode romper o gerador de gás e lançar fragmentos contra quem está no carro.",
    repair:
      "Troca do airbag do motorista (cerca de 30 minutos). No S80 ano 2001, desde dezembro de 2021.",
  },
  {
    number: "00016",
    start: null,
    vehicles: [{ modelId: "xc90", yearStart: 2021, yearEnd: 2021 }],
    part: "Módulo de controle dos airbags",
    problem:
      "Os parafusos do módulo que comanda os airbags podem ter ficado com aperto errado. Numa colisão, airbags, pré-tensionadores dos cintos e o desligamento da bateria de alta tensão podem não ser acionados.",
    repair: "Conferência da fixação e ajuste do aperto (cerca de 1h30).",
  },
  {
    number: "00017",
    start: "2021-07",
    vehicles: [{ modelId: "xc90", yearStart: 2017, yearEnd: 2020, only: "versão Excellence" }],
    part: "Tela de controle dos bancos",
    problem:
      "Líquido sobre a tela que comanda os bancos elétricos pode ser lido como um toque contínuo. O banco se mexe sozinho, e quem vai atrás pode ser atingido pelo banco da frente.",
    repair: "Atualização do software da tela (cerca de 30 minutos).",
  },
  {
    number: "00018",
    start: "2021-06-07",
    vehicles: [
      { modelId: "s60", yearStart: 2020, yearEnd: 2020 },
      { modelId: "v60", yearStart: 2019, yearEnd: 2020 },
      { modelId: "s90", yearStart: 2019, yearEnd: 2019 },
      { modelId: "xc60", yearStart: 2019, yearEnd: 2019 },
      { modelId: "xc90", yearStart: 2019, yearEnd: 2019 },
    ],
    part: "Fusível do módulo de combustível",
    problem:
      "O fusível de 15 A do módulo de combustível pode queimar com picos de corrente, por exemplo ao pisar no freio quando a central desliga o motor. Aí o motor não volta a funcionar.",
    repair: "Troca por um fusível de 20 A (cerca de 30 minutos).",
  },
  {
    number: "00019",
    start: "2021-08-02",
    vehicles: [
      { modelId: "v40", yearStart: 2015, yearEnd: 2016 },
      { modelId: "v40-cc", yearStart: 2015, yearEnd: 2016 },
      { modelId: "s60", yearStart: 2013, yearEnd: 2016 },
      { modelId: "v60", yearStart: 2013, yearEnd: 2016 },
      { modelId: "xc60", yearStart: 2013, yearEnd: 2016 },
      { modelId: "xc90", yearStart: 2016, yearEnd: 2016 },
    ],
    part: "Sensor de pressão do combustível × etanol",
    problem:
      "O sensor de baixa pressão do combustível não resiste ao teor de etanol do combustível brasileiro. Pode vazar vapor, que corrói os fios e causa curto; em casos extremos, vaza combustível, com risco de princípio de incêndio.",
    repair: "Troca do sensor (cerca de 1 hora).",
  },
  {
    number: "00020",
    start: "2021-10-01",
    vehicles: [{ modelId: "xc90", yearStart: 2020, yearEnd: 2020, units: 1 }],
    part: "Unidade hidráulica do freio",
    problem:
      "A unidade hidráulica do freio pode ter solda falha entre as peças internas. Sem aviso, as assistências do freio param (menos a distribuição de força), e é preciso pisar mais forte para frear.",
    repair: "Troca da unidade hidráulica (cerca de 3h30).",
  },
  {
    number: "00021",
    start: null,
    vehicles: [
      { modelId: "s60", yearStart: 2001, yearEnd: 2009 },
      { modelId: "s80", yearStart: 2001, yearEnd: 2006 },
      { modelId: "v70", yearStart: 2001, yearEnd: 2007 },
      { modelId: "xc70", yearStart: 2001, yearEnd: 2007 },
    ],
    part: "Airbag do motorista",
    problem:
      "A mesma falha do comunicado 00015, ampliada: com calor e umidade, a carga do airbag do motorista se degrada e, ao disparar, o gerador de gás pode romper e lançar fragmentos.",
    repair:
      "Troca do airbag do motorista (cerca de 30 minutos). No S80 2002 a 2006 e no V70 e XC70 2001, desde novembro de 2021; no S80 2001, desde abril de 2022.",
  },
  {
    number: "00022",
    start: "2022-06-27",
    vehicles: [{ modelId: "xc40", yearStart: 2022, yearEnd: 2022, ...ELECTRIC }],
    part: "Chicote do pedal do acelerador",
    problem:
      "Com chuva forte ou lavagem, a água pode entrar por um chicote do cofre com o isolamento danificado e chegar ao chicote do acelerador. A corrosão reduz ou corta a aceleração.",
    repair: "Verificação e, se preciso, troca do chicote do acelerador (cerca de 1 hora).",
  },
  {
    number: "00023",
    start: "2022-10-31",
    vehicles: [
      { modelId: "xc60", yearStart: 2022, yearEnd: 2023, ...PLUGIN_T8 },
      { modelId: "xc90", yearStart: 2022, yearEnd: 2023, ...PLUGIN_T8 },
    ],
    part: "Motor a combustão que não liga",
    problem:
      "Rodando no modo elétrico, em certas condições a central não deixa o motor a combustão ligar. O carro anda só com a bateria até ela acabar e pode perder força ou parar.",
    repair:
      "Atualização do módulo do motor, na concessionária ou pela internet desde 04/11/2022 (cerca de 1 hora).",
  },
  {
    number: "00024",
    start: "2023-01-05",
    vehicles: [{ modelId: "xc90", yearStart: 2022, yearEnd: 2022, units: 1 }],
    part: "Caixa de direção",
    problem:
      "Na montagem, um parafuso caiu dentro da caixa de direção, que pode travar ao dirigir ou manobrar.",
    repair: "Troca da caixa de direção (cerca de 4 horas).",
  },
  {
    number: "00025",
    start: null,
    vehicles: [{ modelId: "xc90", yearStart: 2015, yearEnd: 2024 }],
    part: "Cintos da 2ª fileira",
    problem:
      "Os parafusos das fivelas e das fixações de baixo dos cintos da 2ª fileira podem ter ficado frouxos na montagem. Numa colisão média ou forte, a fivela ou a fixação pode se soltar.",
    repair: "Conferência e reaperto dos parafusos (cerca de 1 hora).",
  },
  {
    number: "00026",
    start: null,
    vehicles: [
      { modelId: "xc40", yearStart: 2024, yearEnd: 2024 },
      // The notice says XC40 2024; the owner confirmed the EX40 2024 is the same car (06/12/2026).
      { modelId: "ex40", yearStart: 2024, yearEnd: 2024 },
    ],
    part: "Pisca traseiro esquerdo",
    problem:
      "Uma falha no software que controla o pisca da lanterna traseira esquerda pode, às vezes, impedir que ele acenda. O painel avisa quando acontece.",
    repair:
      "Atualização do software, na concessionária ou pela internet desde 15/01/2024 (cerca de 1h30).",
  },
  {
    number: "00028",
    start: null,
    vehicles: [
      { modelId: "xc60", yearStart: 2023, yearEnd: 2024, only: "blindados pela Carbon" },
      { modelId: "xc90", yearStart: 2023, yearEnd: 2024, only: "blindados pela Carbon" },
    ],
    part: "Cintos e bancos em carros blindados",
    problem:
      "Na instalação da blindagem pela empresa Carbon, parafusos dos cintos e dos bancos podem ter ficado frouxos. Numa colisão, a fivela ou a fixação pode se soltar.",
    repair: "Conferência e reaperto dos parafusos (cerca de 1 hora).",
  },
  {
    number: "00029",
    start: null,
    vehicles: [{ modelId: "ex30", yearStart: 2024, yearEnd: 2024 }],
    part: "Tela central",
    problem:
      "Uma falha de software pode deixar a tela central em modo de teste (só uma cor), sem mostrar velocidade e autonomia, e sem aviso de falha.",
    repair: "Atualização do software, pela internet ou na concessionária (cerca de 1h30).",
  },
  {
    number: "00030",
    start: "2024-10-29",
    vehicles: [
      { modelId: "s60", yearStart: 2020, yearEnd: 2021 },
      { modelId: "s90", yearStart: 2020, yearEnd: 2021 },
      { modelId: "xc60", yearStart: 2020, yearEnd: 2021 },
      { modelId: "xc90", yearStart: 2020, yearEnd: 2021 },
    ],
    part: "Haste do pedal do freio",
    problem:
      "Os parafusos da haste que liga o pedal do freio ao servo-freio podem ter ficado frouxos. O pedal ganha folga e fica mais longe do acelerador; nos casos mais sérios, o freio demora a agir.",
    repair: "Conferência e reaperto (cerca de 1 hora).",
  },
  {
    number: "00031",
    start: null,
    vehicles: [{ modelId: "ex90", yearStart: 2025, yearEnd: 2025 }],
    part: "Faróis",
    problem:
      "Depois de um reinício do sistema, os faróis podem fazer um teste sozinhos e apagar o farol baixo ou alto por 2 a 3 segundos.",
    repair: "Atualização do software, pela internet ou na concessionária (cerca de 1 hora).",
  },
  {
    number: "00032",
    start: "2025-03-31",
    vehicles: [
      { modelId: "s60", yearStart: 2020, yearEnd: 2022, ...PLUGIN_T8 },
      { modelId: "s90", yearStart: 2020, yearEnd: 2021, ...PLUGIN_T8 },
      { modelId: "xc60", yearStart: 2020, yearEnd: 2022, ...PLUGIN_T8 },
      { modelId: "xc90", yearStart: 2020, yearEnd: 2022, ...PLUGIN_T8 },
    ],
    part: "Bateria de alta tensão",
    problem:
      "Um defeito de fabricação em módulos da bateria pode causar curto interno com a bateria cheia e o carro parado. As células esquentam e, em casos extremos, podem pegar fogo.",
    repair:
      "Verificação, troca dos módulos com defeito e software de monitoramento da bateria em todos (cerca de 1 dia).",
    meanwhile: "Não carregue a bateria até a verificação; use só o modo a combustão.",
  },
  {
    number: "00033",
    start: "2025-06-16",
    vehicles: [
      { modelId: "c40", yearStart: 2022, yearEnd: 2024 },
      { modelId: "ec40", yearStart: 2024, yearEnd: 2026 },
      // The electric XC40 started in model year 2022 (owner, 06/12/2026): built from 2021, so the
      // notice's chassis range starts in 2021.
      { modelId: "xc40", yearStart: 2022, yearEnd: 2024, ...ELECTRIC },
      { modelId: "ex40", yearStart: 2024, yearEnd: 2026 },
      { modelId: "xc60", yearStart: 2020, yearEnd: 2026, ...PLUGIN_T8 },
      { modelId: "xc90", yearStart: 2020, yearEnd: 2026, ...PLUGIN_T8 },
    ],
    part: "Freio no Modo B e no One Pedal Drive",
    problem:
      "Uma falha no software do módulo do freio: descendo por um minuto e meio ou mais no Modo B (híbridos plug-in) ou no One Pedal Drive (elétricos) sem tocar no freio, o pedal pode não ter pressão. O freio falha por um momento, sem aviso.",
    repair: "Atualização do software do módulo do freio (cerca de 1 hora).",
    meanwhile: "Não use o Modo B nem o One Pedal Drive até a atualização.",
  },
  {
    number: "00034",
    start: "2025-10-06",
    vehicles: [
      { modelId: "xc40", yearStart: 2026, yearEnd: 2026 },
      { modelId: "ex40", yearStart: 2026, yearEnd: 2026 },
      { modelId: "ec40", yearStart: 2026, yearEnd: 2026 },
    ],
    part: "Retrator do cinto",
    problem:
      "A barra de torção dentro do retrator do cinto pode ter sido danificada na fábrica. Se ela romper numa colisão, o cinto desenrola sem controle e não segura direito.",
    repair: "Troca do cinto afetado (cerca de 1 hora).",
  },
  {
    number: "00035",
    start: "2026-07-01",
    vehicles: [
      {
        modelId: "ex30",
        yearStart: 2024,
        yearEnd: 2025,
        only: "Single Motor Extended Range",
        engineIds: ["single-motor"],
        fuels: ["eletrico"],
      },
    ],
    part: "Bateria de alta tensão",
    problem:
      "Uma falha na fabricação das células pode formar depósitos de lítio e causar curto interno. A bateria esquenta e, em casos extremos, pode pegar fogo; o painel avisa de superaquecimento.",
    repair: "Troca dos módulos da bateria afetados (cerca de 1 hora).",
    meanwhile: "Limite a carga da bateria a 70% até o reparo.",
  },
  {
    number: "00036",
    start: "2026-06-22",
    vehicles: [
      {
        modelId: "xc40",
        yearStart: 2020,
        yearEnd: 2022,
        only: "híbridos plug-in (T5)",
        engineIds: ["t5"],
        fuels: ["hibrido_plugin"],
      },
    ],
    part: "Bateria de alta tensão",
    problem:
      "O mesmo defeito do comunicado 00032: módulos da bateria podem ter curto interno com a bateria cheia e o carro parado, com risco de fogo em casos extremos.",
    repair:
      "Verificação, troca dos módulos com defeito e software de monitoramento da bateria em todos (cerca de 2 dias).",
    meanwhile: "Não carregue a bateria até a verificação; use só o modo a combustão.",
  },
  {
    number: "00037",
    start: "2026-12-23",
    planned: true,
    vehicles: [{ modelId: "ex30", yearStart: 2024, yearEnd: 2027 }],
    part: "Apoio de cabeça",
    problem:
      "No EX30 e no EX30 Cross Country, a almofada do apoio de cabeça pode estar mal fixada e se soltar num impacto forte, vindo de mais de uma direção. A Volvo diz não ter relatos de feridos.",
    repair:
      "Cola epóxi em três pontos da fixação (cerca de 3 horas). O início depende da chegada das peças; a Volvo avisa de novo quando começar.",
  },
];
