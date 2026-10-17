// Motor Matemático e Metodologia Atualizada conforme MCA 100-26 (Capacidade ATC - Pistas)
// Alinhado à planilha padrão atualizada (sem buffers redundantes; uso exclusivo do Fator K para o Buffer 2A1D)

export type WakeCategory = 'SUPER' | 'H' | 'M' | 'L';

export interface WakeMix {
  super: number; // 0 a 1
  h: number;     // 0 a 1
  m: number;     // 0 a 1
  l: number;     // 0 a 1
}

export interface RunwayParam {
  id: string;
  name: string;
  pu: number; // Percentual de utilização (0 a 1)
  cNm: number; // Comprimento da aproximação final (NM), ex: 3.1 ou 5.0
  // Velocidades na aproximação por esteira (kt)
  speedsArr: Record<WakeCategory, number>;
  // Velocidades na decolagem por esteira (kt)
  speedsDep: Record<WakeCategory, number>;
  // Tempo de ocupação de pista no pouso (TOPP) em segundos
  topp: Record<WakeCategory, number>;
  // Tempo de ocupação de pista na decolagem (TOPD) em segundos
  topd: Record<WakeCategory, number>;
}

export interface ColetaRow {
  id: string;
  matricula: string;
  tipo: string;
  esteira: WakeCategory;
  runway: string;
  twy?: string;
  toppSec?: number;
  omThrSec?: number; // OM/THR ou TFINAL
  fafSec?: number;   // Tempo FAF até THR (s)
  faf1Sec?: number;  // Tempo FAF1 até THR (s)
  faf2Sec?: number;  // Tempo FAF2 até THR (s)
  ingressoSec?: number;
  corridaSec?: number;
  topdSec?: number;
  observacao?: string;
  regra?: 'VFR' | 'IFR';
  data?: string;
  eobt?: string;
  eldt?: string;
}

export const AD_NAMES: Record<string, string> = {
  SBFZ: 'Aeroporto Internacional de Fortaleza – Pinto Martins',
  SBSP: 'Aeroporto de São Paulo / Congonhas',
  SBGR: 'Aeroporto Internacional de São Paulo / Guarulhos',
  SBRJ: 'Aeroporto Santos Dumont',
  SBGL: 'Aeroporto Internacional Tom Jobim / Galeão',
  SBBR: 'Aeroporto Internacional de Brasília – Pres. Juscelino Kubitschek',
  SBCF: 'Aeroporto Internacional de Confins – Tancredo Neves',
  SBKP: 'Aeroporto Internacional de Viracopos',
  SBCT: 'Aeroporto Internacional Afonso Pena – Curitiba',
  SBPA: 'Aeroporto Internacional Salgado Filho – Porto Alegre',
  SBEG: 'Aeroporto Internacional Eduardo Gomes – Manaus',
  SBSV: 'Aeroporto Internacional de Salvador – Dep. Luís Eduardo Magalhães',
  SBRF: 'Aeroporto Internacional do Recife – Guararapes',
  SBBH: 'Aeroporto da Pampulha – Carlos Drummond de Andrade',
  SBJR: 'Aeroporto de Jacarepaguá – Roberto Marinho',
  SBBE: 'Aeroporto Internacional Val-de-Cans – Belém',
  SBGO: 'Aeroporto Internacional Santa Genoveva – Goiânia',
  SBCY: 'Aeroporto Internacional de Cuiabá – Marechal Rondon',
  SBNF: 'Aeroporto Internacional de Navegantes',
  SBFL: 'Aeroporto Internacional Hercílio Luz – Florianópolis',
  SBMG: 'Aeroporto Regional de Maringá',
  SBLO: 'Aeroporto de Londrina',
  SBVT: 'Aeroporto de Vitória – Eurico de Aguiar Salles',
  SBPS: 'Aeroporto Internacional de Porto Seguro',
  SBIL: 'Aeroporto Jorge Amado – Ilhéus',
  SBDN: 'Aeroporto Estadual de Presidente Prudente',
  SBUR: 'Aeroporto de Uberaba',
  SBMK: 'Aeroporto de Montes Claros',
  SBPV: 'Aeroporto Internacional Gov. Jorge Teixeira de Oliveira – Porto Velho',
  SBRB: 'Aeroporto Internacional de Rio Branco – Plácido de Castro',
  SBMQ: 'Aeroporto Internacional de Macapá',
  SBSL: 'Aeroporto Internacional de São Luís – Mal. Cunha Machado',
  SBTE: 'Aeroporto Senador Petrônio Portella – Teresina',
  SBJP: 'Aeroporto Internacional Presidente Castro Pinto – João Pessoa',
  SBMO: 'Aeroporto Internacional Zumbi dos Palmares – Maceió',
  SBAJ: 'Aeroporto Internacional Santa Maria – Aracaju',
  SBCG: 'Aeroporto Internacional de Campo Grande',
  SBBW: 'Aeroporto de Barra do Garças',
  SBUG: 'Aeroporto Rubem Berta – Uruguaiana'
};

export function getAdFullName(icao: string): string {
  if (!icao) return 'Aeroporto';
  const clean = icao.trim().toUpperCase();
  return AD_NAMES[clean] || `Aeroporto de ${clean}`;
}

export interface RunwayCalculationResult {
  runwayId: string;
  runwayName: string;
  pu: number;
  cNm: number;
  // Matrizes 4x4 [i=líder, j=seguidor]
  sij: number[][];       // Mínimos regulamentares de separação (ICA 100-37 / MCA 100-26)
  tijArr: number[][];    // Tempos de separação de pouso (Casos 1 e 2)
  tijDep: number[][];    // Tempos de separação de decolagem (considerando TOPD)
  pij: number[][];       // Matriz de probabilidades (pi × pj)
  // Fator K por categoria (NM) calculado a partir de MAX(TOPD, TOPP) * Va / 3600
  fatorK: Record<WakeCategory, number>;
  // Matriz Sijb para 2A1D (Sijb = Sij + K)
  sijb: number[][];

  // Resultados por cabeceira
  alphaSec: number;
  alphaMin: number;
  capArrHora: number; // A exclusivo

  betaSec: number;
  betaMin: number;
  capDepHora: number; // D exclusivo

  // Buffer 2A1D da cabeceira
  velMediaPonderadaKt: number; // Vm
  sbNm: number;                // Sb em NM
  sbMin: number;               // Sb em minutos
  sbSec: number;               // Sb em segundos
  bMin: number;                // Buffer b em minutos
  bSec: number;                // Buffer b em segundos
  capMistaPousos: number;      // 60 / (alpha + b)
}

export interface SystemPistasResult {
  alfabetaGlobalMin: number;
  alfabetaGlobalSec: number;
  bufferGlobalMin: number;
  bufferGlobalSec: number;
  alphaGlobalMin: number;
  alphaGlobalSec: number;
  betaGlobalMin: number;
  betaGlobalSec: number;
  bGlobalMin: number;
  bGlobalSec: number;
  capBalanceadaArr: number;
  capBalanceadaDep: number;
  cspBalanceada: number;
  csp80Percent: number; // 80% da CSP (planejamento de fluxo ATFM)
  // Pares ordenados de capacidade dinâmica (A, D)
  paresOrdenados: Array<{ a: number; d: number; total: number; isBalanced?: boolean }>;
}

export interface RunwayObraDisplacement {
  distanciaArrMetros: number; // Distância acrescentada no pouso em metros
  distanciaDepMetros: number; // Distância acrescentada na decolagem em metros
}

export interface ObrasReductionConfig {
  taxiSpeedKt: number;        // Velocidade de taxiamento (padrão 20 kt)
  referenceRwyId?: string;    // Cabeceira de referência
  runwayDisplacements?: Record<string, RunwayObraDisplacement>; // Deslocamento específico por cabeceira
  distanciaArrMetros?: number; // Compatibilidade legado
  distanciaDepMetros?: number; // Compatibilidade legado
}

export interface ObrasReductionResult {
  runwaysReduzidas: Array<{
    runwayId: string;
    runwayName: string;
    distanciaArrMetros: number;
    distanciaDepMetros: number;
    tempoAdicionalArrSec: number;
    tempoAdicionalDepSec: number;
    alphaOriginalSec: number;
    alphaReduzidoSec: number;
    alphaReduzidoMin: number;
    betaOriginalSec: number;
    betaReduzidoSec: number;
    betaReduzidoMin: number;
    capArrOriginal: number;
    capArrReduzida: number;
    capDepOriginal: number;
    capDepReduzida: number;
  }>;
  alfabetaGlobalReduzidoMin: number;
  bufferGlobalReduzidoMin: number;
  capBalanceadaArr: number;
  capBalanceadaDep: number;
  cspBalanceada: number;
  perdaCapacidadeTotal: number;
  paresOrdenados: Array<{ a: number; d: number; total: number; isBalanced?: boolean }>;
}

// Matriz padrão Sij (ICA 100-37 / MCA 100-26)
// Linhas (i) = líder, Colunas (j) = seguidor
// Ordem: [SUPER, H, M, L]
export const DEFAULT_SIJ: number[][] = [
  [4, 5, 6, 8], // SUPER
  [4, 4, 5, 6], // H
  [3, 3, 4, 4], // M
  [3, 3, 3, 3]  // L
];

// Matriz padrão de decolagem Tij (ICA 100-37 / MCA 100-26 / Planilha SBJR)
export const DEFAULT_TIJ_DEP: number[][] = [
  [100, 120, 140, 160], // SUPER
  [120, 100, 100, 120], // H
  [120, 120, 80, 120],  // M
  [300, 300, 180, 80]   // L
];

export const WAKE_ORDER: WakeCategory[] = ['SUPER', 'H', 'M', 'L'];



export interface RunwayOverrides {
  sij?: number[][];
  tijArr?: number[][];
  tijDep?: number[][];
  pij?: number[][];
  fatorK?: Partial<Record<WakeCategory, number>>;
  sijb?: number[][];
  velMediaPonderadaKt?: number;
  sbNm?: number;
  sbMin?: number;
  bMin?: number;
  alphaSec?: number;
  alphaMin?: number;
  betaSec?: number;
  betaMin?: number;
  capArrHora?: number;
  capDepHora?: number;
  capMistaPousos?: number;
}

export interface SystemOverrides {
  alfabetaGlobalMin?: number;
  bufferGlobalMin?: number;
  capBalanceadaArr?: number;
  capBalanceadaDep?: number;
  cspBalanceada?: number;
  csp80Percent?: number;
}

/**
 * Executa todos os cálculos metodológicos da pista conforme MCA 100-26 (Anexo III)
 * e alinhado rigorosamente à planilha CAPACIDADE DE PISTA - SBJR.xlsx:
 * 1. Fator K = MAX(TOPD, TOPP) * Va / 3600 (em NM)
 * 2. Sijb = Sij + K_i
 * 3. Vm = sum(pi * Vi)
 * 4. Sb = sum(pij * sijb)
 * 5. Sb(Min) = (Sb / Vm) * 60
 * 6. buffer b(Min) = Sb(Min) - alpha(Min)
 * Permite sobrescrita individual de qualquer etapa com recálculo em cascata.
 */
export function calculateRunway(
  runway: RunwayParam,
  mix: WakeMix,
  overrides?: RunwayOverrides
): RunwayCalculationResult {
  const mixArray = [mix.super, mix.h, mix.m, mix.l];
  const wakeKeys: WakeCategory[] = ['SUPER', 'H', 'M', 'L'];

  // 1. Matriz Sij (Separação Mínima Radar ICA 100-37 / MCA 100-26)
  const sij: number[][] = [];
  for (let i = 0; i < 4; i++) {
    sij[i] = [];
    for (let j = 0; j < 4; j++) {
      sij[i][j] = overrides?.sij?.[i]?.[j] !== undefined
        ? overrides.sij[i][j]
        : DEFAULT_SIJ[i][j];
    }
  }

  // 2. Matriz Pij = pi * pj (Probabilidade de ocorrência)
  const pij: number[][] = [];
  for (let i = 0; i < 4; i++) {
    pij[i] = [];
    for (let j = 0; j < 4; j++) {
      pij[i][j] = overrides?.pij?.[i]?.[j] !== undefined
        ? overrides.pij[i][j]
        : mixArray[i] * mixArray[j];
    }
  }

  // 3. Matriz Tij de Aproximação
  const tijArr: number[][] = [];
  for (let i = 0; i < 4; i++) {
    tijArr[i] = [];
    const vi = runway.speedsArr[wakeKeys[i]];
    const oi = runway.topp[wakeKeys[i]];

    for (let j = 0; j < 4; j++) {
      if (overrides?.tijArr?.[i]?.[j] !== undefined) {
        tijArr[i][j] = overrides.tijArr[i][j];
        continue;
      }
      const vj = runway.speedsArr[wakeKeys[j]];
      const s = sij[i][j];

      let t = 0;
      if (vi > 0 && vj > 0) {
        if (vi > vj) {
          const tTime = ((runway.cNm + s) / vj - runway.cNm / vi) * 3600;
          t = Math.max(tTime, oi);
        } else {
          const tTime = (s / vj) * 3600;
          t = Math.max(tTime, oi);
        }
      } else if (vj > 0) {
        t = Math.max((s / vj) * 3600, oi);
      }
      tijArr[i][j] = t;
    }
  }

  // 4. Matriz Tij de Decolagem (considerando TOPD)
  const tijDep: number[][] = [];
  for (let i = 0; i < 4; i++) {
    tijDep[i] = [];
    const topd = runway.topd[wakeKeys[i]];

    for (let j = 0; j < 4; j++) {
      if (overrides?.tijDep?.[i]?.[j] !== undefined) {
        tijDep[i][j] = overrides.tijDep[i][j];
        continue;
      }
      const base = DEFAULT_TIJ_DEP[i][j];
      tijDep[i][j] = Math.max(base, topd);
    }
  }

  // 5. Somatório alpha e beta
  let calcAlphaSec = 0;
  let calcBetaSec = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      calcAlphaSec += pij[i][j] * tijArr[i][j];
      calcBetaSec += pij[i][j] * tijDep[i][j];
    }
  }

  const alphaSec = overrides?.alphaSec !== undefined
    ? overrides.alphaSec
    : overrides?.alphaMin !== undefined
      ? overrides.alphaMin * 60
      : calcAlphaSec;
  const alphaMin = alphaSec / 60;

  const betaSec = overrides?.betaSec !== undefined
    ? overrides.betaSec
    : overrides?.betaMin !== undefined
      ? overrides.betaMin * 60
      : calcBetaSec;
  const betaMin = betaSec / 60;

  const capArrHora = overrides?.capArrHora !== undefined
    ? overrides.capArrHora
    : alphaSec > 0 ? Math.floor(3600 / alphaSec) : 0;
  const capDepHora = overrides?.capDepHora !== undefined
    ? overrides.capDepHora
    : betaSec > 0 ? Math.floor(3600 / betaSec) : 0;

  // 6. Fator K (calculado conforme a planilha: MAX(TOPD, TOPP) * Va / 3600 em NM)
  const fatorK: Record<WakeCategory, number> = {
    SUPER: overrides?.fatorK?.SUPER !== undefined
      ? overrides.fatorK.SUPER
      : (Math.max(runway.topd.SUPER, runway.topp.SUPER) * runway.speedsArr.SUPER) / 3600,
    H: overrides?.fatorK?.H !== undefined
      ? overrides.fatorK.H
      : (Math.max(runway.topd.H, runway.topp.H) * runway.speedsArr.H) / 3600,
    M: overrides?.fatorK?.M !== undefined
      ? overrides.fatorK.M
      : (Math.max(runway.topd.M, runway.topp.M) * runway.speedsArr.M) / 3600,
    L: overrides?.fatorK?.L !== undefined
      ? overrides.fatorK.L
      : (Math.max(runway.topd.L, runway.topp.L) * runway.speedsArr.L) / 3600
  };

  // 7. Matriz Sijb para 2A1D: adiciona o Fator K do líder i
  const sijb: number[][] = [];
  for (let i = 0; i < 4; i++) {
    sijb[i] = [];
    const kVal = fatorK[wakeKeys[i]];
    for (let j = 0; j < 4; j++) {
      sijb[i][j] = overrides?.sijb?.[i]?.[j] !== undefined
        ? overrides.sijb[i][j]
        : sij[i][j] + kVal;
    }
  }

  // 8. Velocidade média ponderada na aproximação: Vm = sum(pi * Vi)
  let calcVm = 0;
  for (let i = 0; i < 4; i++) {
    calcVm += mixArray[i] * runway.speedsArr[wakeKeys[i]];
  }
  const velMediaPonderadaKt = overrides?.velMediaPonderadaKt !== undefined
    ? overrides.velMediaPonderadaKt
    : calcVm;

  // 9. Sb = sum(pij * sijb) em NM
  let calcSbNm = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      calcSbNm += pij[i][j] * sijb[i][j];
    }
  }
  const sbNm = overrides?.sbNm !== undefined ? overrides.sbNm : calcSbNm;

  // 10. Sb em minutos: (Sb / Vm) * 60
  const calcSbMin = velMediaPonderadaKt > 0 ? (sbNm / velMediaPonderadaKt) * 60 : 0;
  const sbMin = overrides?.sbMin !== undefined ? overrides.sbMin : calcSbMin;
  const sbSec = sbMin * 60;

  // 11. Buffer b em minutos: Sb(Min) - max(alpha, beta) ou Sb(Min) - alpha
  const baseAlphaMin = Math.max(alphaMin, betaMin);
  const calcBMin = Math.max(0, sbMin - baseAlphaMin);
  const bMin = overrides?.bMin !== undefined ? overrides.bMin : calcBMin;
  const bSec = bMin * 60;

  // 12. Capacidade mista de pousos (A = 60 / (alpha + b))
  const calcCapMista = (alphaMin + bMin) > 0 ? Math.floor(60 / (alphaMin + bMin)) : 0;
  const capMistaPousos = overrides?.capMistaPousos !== undefined ? overrides.capMistaPousos : calcCapMista;

  return {
    runwayId: runway.id,
    runwayName: runway.name,
    pu: runway.pu,
    cNm: runway.cNm,
    sij,
    tijArr,
    tijDep,
    pij,
    fatorK,
    sijb,
    alphaSec,
    alphaMin,
    capArrHora,
    betaSec,
    betaMin,
    capDepHora,
    velMediaPonderadaKt,
    sbNm,
    sbMin,
    sbSec,
    bMin,
    bSec,
    capMistaPousos
  };
}

/**
 * Pondera as cabeceiras pelo percentual de utilização (PU) e gera a capacidade global e pares ordenados
 * Formula exata de CAPACIDADE DE PISTA - SBJR.xlsx:
 * alfabeta = sum(alfa_k * PU_k)
 * buffer = sum(b_k * PU_k)
 * A_balanceado = round(60 / (alfabeta + buffer))
 * D_balanceado = round((60 - A * buffer) / alfabeta)
 * CSP = A + D
 * CSP_80 = CSP * 0.8
 * Suporta sobrescrita manual de alfabeta, buffer, A, D, CSP e CSP_80 com recálculo dos pares.
 */
export function calculateSystemPistas(
  runwaysResults: RunwayCalculationResult[],
  overrides?: SystemOverrides
): SystemPistasResult {
  const totalPu = runwaysResults.reduce((acc, r) => acc + r.pu, 0) || 1;

  let calcAlfaBeta = 0;
  let calcBuffer = 0;

  for (const r of runwaysResults) {
    const weight = r.pu / totalPu;
    const rwyAlfaBeta = Math.max(r.alphaMin, r.betaMin);
    calcAlfaBeta += rwyAlfaBeta * weight;
    calcBuffer += r.bMin * weight;
  }

  const alfabetaGlobalMin = overrides?.alfabetaGlobalMin !== undefined
    ? overrides.alfabetaGlobalMin
    : calcAlfaBeta;
  const bufferGlobalMin = overrides?.bufferGlobalMin !== undefined
    ? overrides.bufferGlobalMin
    : calcBuffer;

  const alfabetaGlobalSec = alfabetaGlobalMin * 60;
  const bufferGlobalSec = bufferGlobalMin * 60;

  // Pousos balanceados
  const sumAlphaBuffer = alfabetaGlobalMin + bufferGlobalMin;
  const calcA = sumAlphaBuffer > 0 ? Math.round(60 / sumAlphaBuffer) : 0;
  const capBalanceadaArr = overrides?.capBalanceadaArr !== undefined
    ? overrides.capBalanceadaArr
    : calcA;

  // Decolagens balanceadas
  const calcD = alfabetaGlobalMin > 0 ? Math.round((60 - (capBalanceadaArr * bufferGlobalMin)) / alfabetaGlobalMin) : 0;
  const capBalanceadaDep = overrides?.capBalanceadaDep !== undefined
    ? overrides.capBalanceadaDep
    : calcD;

  const cspBalanceada = overrides?.cspBalanceada !== undefined
    ? overrides.cspBalanceada
    : capBalanceadaArr + capBalanceadaDep;

  const csp80Percent = overrides?.csp80Percent !== undefined
    ? overrides.csp80Percent
    : cspBalanceada * 0.8;

  // Pares ordenados da capacidade dinâmica (A, D):
  // Se A >= D: D = (60 - A * alfabeta) / buffer
  // Se A < D:  D = (60 - A * buffer) / alfabeta
  const maxArr = alfabetaGlobalMin > 0 ? Math.floor(60 / alfabetaGlobalMin) : 40;
  const pares: Array<{ a: number; d: number; total: number; isBalanced?: boolean }> = [];

  for (let a = maxArr; a >= 0; a--) {
    let d = 0;
    if (a >= capBalanceadaArr) {
      if (bufferGlobalMin > 0) {
        d = Math.max(0, Math.round((60 - (a * alfabetaGlobalMin)) / bufferGlobalMin));
      }
    } else {
      if (alfabetaGlobalMin > 0) {
        d = Math.max(0, Math.round((60 - (a * bufferGlobalMin)) / alfabetaGlobalMin));
      }
    }

    const isBalanced = a === capBalanceadaArr && d === capBalanceadaDep;
    pares.push({
      a,
      d,
      total: a + d,
      isBalanced
    });
  }

  // Remove duplicações sucessivas se houver
  const uniquePares: Array<{ a: number; d: number; total: number; isBalanced?: boolean }> = [];
  const seen = new Set<string>();
  for (const p of pares) {
    const key = `${p.a}-${p.d}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniquePares.push(p);
    }
  }

  return {
    alfabetaGlobalMin,
    alfabetaGlobalSec,
    bufferGlobalMin,
    bufferGlobalSec,
    alphaGlobalMin: alfabetaGlobalMin,
    alphaGlobalSec: alfabetaGlobalSec,
    betaGlobalMin: alfabetaGlobalMin,
    betaGlobalSec: alfabetaGlobalSec,
    bGlobalMin: bufferGlobalMin,
    bGlobalSec: bufferGlobalSec,
    capBalanceadaArr,
    capBalanceadaDep,
    cspBalanceada,
    csp80Percent,
    paresOrdenados: uniquePares
  };
}

/**
 * Calcula o impacto de Redução Devido a Obras
 */
export function calculateObrasReduction(
  runwaysResults: RunwayCalculationResult[],
  config: ObrasReductionConfig
): ObrasReductionResult {
  const taxiSpeed = config.taxiSpeedKt > 0 ? config.taxiSpeedKt : 20;
  const totalPu = runwaysResults.reduce((acc, r) => acc + r.pu, 0) || 1;

  let alfabetaGlobalReduzidoMin = 0;
  let bufferGlobalReduzidoMin = 0;

  const runwaysReduzidas = runwaysResults.map(r => {
    // Obter deslocamento específico da cabeceira ou fallback
    const disp = config.runwayDisplacements?.[r.runwayId] ?? {
      distanciaArrMetros: config.distanciaArrMetros ?? 0,
      distanciaDepMetros: config.distanciaDepMetros ?? 0
    };

    const distArr = typeof disp.distanciaArrMetros === 'number' ? disp.distanciaArrMetros : 0;
    const distDep = typeof disp.distanciaDepMetros === 'number' ? disp.distanciaDepMetros : 0;

    // Tempo adicional em segundos: (Dist_m / 1852) / TaxiSpeed_kt * 3600
    const tempoAdicionalArrSec = ((distArr / 1852) / taxiSpeed) * 3600;
    const tempoAdicionalDepSec = ((distDep / 1852) / taxiSpeed) * 3600;

    const alphaReduzidoSec = r.alphaSec + tempoAdicionalArrSec;
    const betaReduzidoSec = r.betaSec + tempoAdicionalDepSec;
    const alphaReduzidoMin = alphaReduzidoSec / 60;
    const betaReduzidoMin = betaReduzidoSec / 60;

    const capArrOriginal = r.capArrHora;
    const capDepOriginal = r.capDepHora;
    const capArrReduzida = alphaReduzidoSec > 0 ? Math.floor(3600 / alphaReduzidoSec) : 0;
    const capDepReduzida = betaReduzidoSec > 0 ? Math.floor(3600 / betaReduzidoSec) : 0;

    const weight = r.pu / totalPu;
    const rwyAlfaBeta = Math.max(alphaReduzidoMin, betaReduzidoMin);
    alfabetaGlobalReduzidoMin += rwyAlfaBeta * weight;
    bufferGlobalReduzidoMin += r.bMin * weight;

    return {
      runwayId: r.runwayId,
      runwayName: r.runwayName,
      distanciaArrMetros: distArr,
      distanciaDepMetros: distDep,
      tempoAdicionalArrSec,
      tempoAdicionalDepSec,
      alphaOriginalSec: r.alphaSec,
      alphaReduzidoSec,
      alphaReduzidoMin,
      betaOriginalSec: r.betaSec,
      betaReduzidoSec,
      betaReduzidoMin,
      capArrOriginal,
      capArrReduzida,
      capDepOriginal,
      capDepReduzida
    };
  });

  const sumAlphaBuffer = alfabetaGlobalReduzidoMin + bufferGlobalReduzidoMin;
  const rawA = sumAlphaBuffer > 0 ? 60 / sumAlphaBuffer : 0;
  const capBalanceadaArr = Math.round(rawA);

  const rawD = alfabetaGlobalReduzidoMin > 0 ? (60 - (capBalanceadaArr * bufferGlobalReduzidoMin)) / alfabetaGlobalReduzidoMin : 0;
  const capBalanceadaDep = Math.round(rawD);

  const cspBalanceada = capBalanceadaArr + capBalanceadaDep;

  const pares: Array<{ a: number; d: number; total: number; isBalanced?: boolean }> = [];
  const maxArr = alfabetaGlobalReduzidoMin > 0 ? Math.floor(60 / alfabetaGlobalReduzidoMin) : 30;

  for (let a = maxArr; a >= 0; a--) {
    let d = 0;
    if (a >= capBalanceadaArr) {
      if (bufferGlobalReduzidoMin > 0) {
        d = Math.max(0, Math.round((60 - (a * alfabetaGlobalReduzidoMin)) / bufferGlobalReduzidoMin));
      }
    } else {
      if (alfabetaGlobalReduzidoMin > 0) {
        d = Math.max(0, Math.round((60 - (a * bufferGlobalReduzidoMin)) / alfabetaGlobalReduzidoMin));
      }
    }
    const isBalanced = Math.abs(a - capBalanceadaArr) <= 1 && Math.abs(d - capBalanceadaDep) <= 1;
    pares.push({ a, d, total: a + d, isBalanced });
  }

  const originalSystem = calculateSystemPistas(runwaysResults);
  const perdaCapacidadeTotal = Math.max(0, originalSystem.cspBalanceada - cspBalanceada);

  return {
    runwaysReduzidas,
    alfabetaGlobalReduzidoMin,
    bufferGlobalReduzidoMin,
    capBalanceadaArr,
    capBalanceadaDep,
    cspBalanceada,
    perdaCapacidadeTotal,
    paresOrdenados: pares
  };
}
