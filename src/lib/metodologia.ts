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
  evento?: 'ARR' | 'DEP';
  adep?: string;
  ades?: string;
  /** Tráfego desmarcado (não entra no cálculo). Persistido no voo (Flight.excluidoCalculo). */
  excluido?: boolean;
  motivoExclusao?: string;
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
  paresOrdenados: Array<{ a: number; d: number; total: number; isBalanced?: boolean; regime?: 'A>=D' | 'A<D' }>;
}

export interface RunwayObraDisplacement {
  distanciaArrMetros: number; // Distância acrescentada no pouso em metros
  distanciaDepMetros: number; // Distância acrescentada na decolagem em metros
  backtrackArr?: boolean;     // Pouso exige backtrack (giro de 180° na pista)
  backtrackDep?: boolean;     // Decolagem exige backtrack (giro de 180° na pista)
}

/** Tempo médio de referência do giro de 180° (backtrack) na pista, em segundos (editável no estudo). */
export const BACKTRACK_PADRAO_SEC = 25;

export interface ObrasReductionConfig {
  taxiSpeedKt: number;        // Velocidade de taxiamento (padrão 20 kt)
  backtrackSec?: number;      // Tempo do giro de 180° (backtrack) acrescido quando marcado (padrão 25 s)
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
  paresOrdenados: Array<{ a: number; d: number; total: number; isBalanced?: boolean; regime?: 'A>=D' | 'A<D' }>;
}

// ---------------------------------------------------------------------------
// ARREDONDAMENTOS (iguais aos da planilha de cálculo: ARRED do Excel, ≥ 0,5 sobe)
// ---------------------------------------------------------------------------
export function roundHalfUp(value: number, decimals = 0): number {
  if (!isFinite(value)) return 0;
  const f = Math.pow(10, decimals);
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * f + 1e-9)) / f;
}

// ---------------------------------------------------------------------------
// MATRIZES PADRÃO
// Linhas (i) = aeronave da frente (líder), colunas (j) = seguidora. Ordem: [SUPER, H, M, L]
// ---------------------------------------------------------------------------

// Mínimos de separação por esteira de turbulência na aproximação (radar, NM) –
// Doc 4444 / ICA 100-37. 0 = não há mínimo de esteira para o par (vale o mínimo radar).
export const WAKE_SIJ_NM: number[][] = [
  [0, 6, 7, 8], // SUPER → SUPER, H, M, L
  [0, 4, 5, 6], // H
  [0, 0, 0, 5], // M
  [0, 0, 0, 0]  // L
];

export type RadarSeparationNm = 3 | 5;

/**
 * Matriz Sij (MCA 100-26, Anexo III, item 2.13): para cada par, o maior valor entre o
 * mínimo de esteira e a separação mínima do serviço de vigilância ATS na final (3 ou 5 NM).
 */
export function buildSij(radarNm: number): number[][] {
  return WAKE_SIJ_NM.map(row => row.map(w => Math.max(w, radarNm)));
}

// Matriz Sij padrão (cenário 3 NM)
export const DEFAULT_SIJ: number[][] = buildSij(3);

// Matriz base Tij de decolagem (s) – MCA 100-26, Anexo III, item 3.2, com os mínimos de
// esteira na decolagem do Doc 4444 / ICA 100-37 (2 min L/M atrás de H e L atrás de M;
// 2 min H atrás de SUPER; 3 min L/M atrás de SUPER). Os demais elementos são tempos ATC estimados.
export const DEFAULT_TIJ_DEP: number[][] = [
  [100, 120, 180, 180], // SUPER
  [120, 100, 120, 120], // H
  [120, 120, 80, 120],  // M
  [300, 300, 180, 80]   // L
];

export const WAKE_ORDER: WakeCategory[] = ['SUPER', 'H', 'M', 'L'];

export interface RunwayOverrides {
  sij?: number[][];
  tijArr?: number[][];
  tijDep?: number[][];
  tijDepBase?: number[][];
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

const has = (m: number[][] | undefined, i: number, j: number) =>
  m?.[i]?.[j] !== undefined && m[i][j] !== null && !Number.isNaN(m[i][j]);

/**
 * Cálculo de uma cabeceira conforme a MCA 100-26 (Anexo III), com os mesmos passos e
 * arredondamentos da planilha de cálculo exportada:
 *  1. Tij pouso: Caso 1 (Vi > Vj) = (C+Sij)/Vj − C/Vi; Caso 2 (Vi ≤ Vj) = Sij/Vj; ×3600, ARRED 0,
 *     com piso no TOPP da aeronave da frente. Categoria sem velocidade → 0.
 *  2. α = ARRED(Σ pij·tij; 0) s; α(min) = ARRED(α/60; 2); A = ARRED(3600/α; 0)
 *  3. Tij decolagem = MÁX(Tij base; TOPD da aeronave da frente); β e D idem ao α.
 *  4. K = ARRED(MÁX(TOPP; TOPD) × V / 3600; 2); Sijb = Sij + K da aeronave da frente
 *  5. Sb = ARRED(Σ pij·Sijb; 2) NM; Vm = Σ pi·Vi; Sb(min) = ARRED(Sb·60/Vm; 2)
 *  6. b = MÁX(0; Sb(min) − MÁX(α; β))
 * Qualquer etapa pode ser sobrescrita (override) e as seguintes são recalculadas em cascata.
 */
export function calculateRunway(
  runway: RunwayParam,
  mix: WakeMix,
  overrides?: RunwayOverrides,
  baseSij: number[][] = DEFAULT_SIJ,
  baseTijDep: number[][] = DEFAULT_TIJ_DEP
): RunwayCalculationResult {
  const mixArray = [mix.super, mix.h, mix.m, mix.l];
  const keys = WAKE_ORDER;
  const C = runway.cNm;

  const sij: number[][] = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j =>
    has(overrides?.sij, i, j) ? overrides!.sij![i][j] : baseSij[i][j]));

  const pij: number[][] = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j =>
    has(overrides?.pij, i, j) ? overrides!.pij![i][j] : mixArray[i] * mixArray[j]));

  // 1. Tij de pouso
  const tijArr: number[][] = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => {
    if (has(overrides?.tijArr, i, j)) return overrides!.tijArr![i][j];
    const vi = runway.speedsArr[keys[i]];
    const vj = runway.speedsArr[keys[j]];
    if (!(vi > 0) || !(vj > 0)) return 0;
    const s = sij[i][j];
    const t = vi > vj ? ((C + s) / vj - C / vi) * 3600 : (s / vj) * 3600;
    return Math.max(roundHalfUp(t, 0), runway.topp[keys[i]] || 0);
  }));

  // 2. α
  let sumA = 0;
  let sumB = 0;
  const tijDep: number[][] = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => {
    if (has(overrides?.tijDep, i, j)) return overrides!.tijDep![i][j];
    const base = has(overrides?.tijDepBase, i, j) ? overrides!.tijDepBase![i][j] : baseTijDep[i][j];
    return Math.max(base, runway.topd[keys[i]] || 0);
  }));
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      sumA += pij[i][j] * tijArr[i][j];
      sumB += pij[i][j] * tijDep[i][j];
    }
  }

  let alphaSec: number;
  let alphaMin: number;
  if (overrides?.alphaMin !== undefined) {
    alphaMin = overrides.alphaMin;
    alphaSec = alphaMin * 60;
  } else {
    alphaSec = overrides?.alphaSec !== undefined ? overrides.alphaSec : roundHalfUp(sumA, 0);
    alphaMin = roundHalfUp(alphaSec / 60, 2);
  }

  let betaSec: number;
  let betaMin: number;
  if (overrides?.betaMin !== undefined) {
    betaMin = overrides.betaMin;
    betaSec = betaMin * 60;
  } else {
    betaSec = overrides?.betaSec !== undefined ? overrides.betaSec : roundHalfUp(sumB, 0);
    betaMin = roundHalfUp(betaSec / 60, 2);
  }

  const capArrHora = overrides?.capArrHora ?? (alphaSec > 0 ? roundHalfUp(3600 / alphaSec, 0) : 0);
  const capDepHora = overrides?.capDepHora ?? (betaSec > 0 ? roundHalfUp(3600 / betaSec, 0) : 0);

  // 4. Fator K
  const fatorK = {} as Record<WakeCategory, number>;
  keys.forEach(w => {
    const ov = overrides?.fatorK?.[w];
    fatorK[w] = ov !== undefined
      ? ov
      : roundHalfUp((Math.max(runway.topp[w] || 0, runway.topd[w] || 0) * (runway.speedsArr[w] || 0)) / 3600, 2);
  });

  const sijb: number[][] = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j =>
    has(overrides?.sijb, i, j) ? overrides!.sijb![i][j] : sij[i][j] + fatorK[keys[i]]));

  // 5. Vm, Sb
  let calcVm = 0;
  for (let i = 0; i < 4; i++) calcVm += mixArray[i] * (runway.speedsArr[keys[i]] || 0);
  const velMediaPonderadaKt = overrides?.velMediaPonderadaKt ?? calcVm;

  let calcSb = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) calcSb += pij[i][j] * sijb[i][j];
  const sbNm = overrides?.sbNm ?? roundHalfUp(calcSb, 2);
  const sbMin = overrides?.sbMin ?? (velMediaPonderadaKt > 0 ? roundHalfUp((sbNm * 60) / velMediaPonderadaKt, 2) : 0);
  const sbSec = sbMin * 60;

  // 6. Buffer
  const bMin = overrides?.bMin ?? Math.max(0, roundHalfUp(sbMin - Math.max(alphaMin, betaMin), 2));
  const bSec = bMin * 60;

  const ab = Math.max(alphaMin, betaMin);
  const capMistaPousos = overrides?.capMistaPousos ?? (ab + bMin > 0 ? roundHalfUp(60 / (ab + bMin), 0) : 0);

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
 * Decolagens correspondentes a A pousos (MCA 100-26, Anexo III, item 4.7):
 * usa αA + bD = 60 enquanto A ≥ D; se o D obtido passar de A, usa bA + αD = 60.
 */
export function decolagensParaPousos(a: number, alfabeta: number, buffer: number): number {
  if (alfabeta <= 0) return 0;
  const dNormal = buffer > 0 ? roundHalfUp((60 - a * alfabeta) / buffer, 0) : Number.POSITIVE_INFINITY;
  const d = dNormal > a ? roundHalfUp((60 - a * buffer) / alfabeta, 0) : dNormal;
  return Math.max(0, d);
}

export interface ParOrdenado { a: number; d: number; total: number; isBalanced?: boolean; regime?: 'A>=D' | 'A<D' }

/**
 * Pares ordenados centrados no par balanceado: A = A_eq + amplitude … A_eq − amplitude
 * (9 pares com amplitude 4, como na planilha de cálculo), com o regime de cada par.
 */
export function paresOrdenados(alfabeta: number, buffer: number, aEq: number, dEq: number, amplitude = 4): ParOrdenado[] {
  if (alfabeta <= 0) return [];
  const out: ParOrdenado[] = [];
  for (let a = aEq + amplitude; a >= Math.max(0, aEq - amplitude); a--) {
    const d = decolagensParaPousos(a, alfabeta, buffer);
    out.push({ a, d, total: a + d, isBalanced: a === aEq && d === dEq, regime: d <= a ? 'A>=D' : 'A<D' });
  }
  return out;
}

/**
 * Pondera as cabeceiras de UMA pista (ou de um sistema dependente) pelo PU
 * (MCA 100-26, Anexo III, itens 4.6 e 4.7):
 *  alfabeta = Σ MÁX(α;β)·PU / ΣPU; b = Σ b·PU / ΣPU
 *  A = ARRED(60/(alfabeta+b); 0); D = decolagensParaPousos(A); CSP = A + D (par balanceado)
 */
export function calculateSystemPistas(
  runwaysResults: RunwayCalculationResult[],
  overrides?: SystemOverrides
): SystemPistasResult {
  const totalPu = runwaysResults.reduce((acc, r) => acc + (r.pu || 0), 0);

  let calcAlfaBeta = 0;
  let calcBuffer = 0;
  if (totalPu > 0) {
    for (const r of runwaysResults) {
      const w = (r.pu || 0) / totalPu;
      calcAlfaBeta += Math.max(r.alphaMin, r.betaMin) * w;
      calcBuffer += r.bMin * w;
    }
  }

  const alfabetaGlobalMin = overrides?.alfabetaGlobalMin ?? calcAlfaBeta;
  const bufferGlobalMin = overrides?.bufferGlobalMin ?? calcBuffer;

  const sum = alfabetaGlobalMin + bufferGlobalMin;
  const capBalanceadaArr = overrides?.capBalanceadaArr ?? (sum > 0 ? roundHalfUp(60 / sum, 0) : 0);
  const capBalanceadaDep = overrides?.capBalanceadaDep ?? decolagensParaPousos(capBalanceadaArr, alfabetaGlobalMin, bufferGlobalMin);
  const cspBalanceada = overrides?.cspBalanceada ?? capBalanceadaArr + capBalanceadaDep;
  const csp80Percent = overrides?.csp80Percent ?? roundHalfUp(cspBalanceada * 0.8, 0);

  return {
    alfabetaGlobalMin,
    alfabetaGlobalSec: alfabetaGlobalMin * 60,
    bufferGlobalMin,
    bufferGlobalSec: bufferGlobalMin * 60,
    alphaGlobalMin: alfabetaGlobalMin,
    alphaGlobalSec: alfabetaGlobalMin * 60,
    betaGlobalMin: alfabetaGlobalMin,
    betaGlobalSec: alfabetaGlobalMin * 60,
    bGlobalMin: bufferGlobalMin,
    bGlobalSec: bufferGlobalMin * 60,
    capBalanceadaArr,
    capBalanceadaDep,
    cspBalanceada,
    csp80Percent,
    paresOrdenados: paresOrdenados(alfabetaGlobalMin, bufferGlobalMin, capBalanceadaArr, capBalanceadaDep)
  };
}

// ---------------------------------------------------------------------------
// PISTAS FÍSICAS E SISTEMA DE PISTAS
// ---------------------------------------------------------------------------

/** Número da cabeceira oposta (13 → 31, 09L → 27R). */
export function oppositeThreshold(id: string): string {
  const m = id.toUpperCase().replace(/^RWY\s*/, '').match(/^(\d{1,2})([LCR]?)$/);
  if (!m) return '';
  const n = (parseInt(m[1], 10) + 18) % 36 || 36;
  const side = m[2] === 'L' ? 'R' : m[2] === 'R' ? 'L' : m[2];
  return `${n.toString().padStart(2, '0')}${side}`;
}

/** Pista física padrão de cada cabeceira: agrupa a cabeceira com a oposta (ex.: "13/31"). */
export function defaultPistaId(id: string, allIds: string[]): string {
  const clean = id.toUpperCase().replace(/^RWY\s*/, '');
  const opp = oppositeThreshold(clean);
  const norm = (x: string) => x.toUpperCase().replace(/^RWY\s*/, '').replace(/^0(\d[LCR]?)$/, '$1');
  const found = allIds.find(o => norm(o) === norm(opp));
  if (!found) return clean;
  const a = clean;
  const b = found.toUpperCase().replace(/^RWY\s*/, '');
  return parseInt(a, 10) <= parseInt(b, 10) ? `${a}/${b}` : `${b}/${a}`;
}

export type ModoSistema = 'INDEPENDENTES' | 'DEPENDENTES';

export interface PistaResult {
  pistaId: string;
  cabeceiras: string[];
  result: SystemPistasResult;
}

export interface SistemaCompletoResult {
  modo: ModoSistema;
  pistas: PistaResult[];
  /** Resultado final do sistema de pistas. Em INDEPENDENTES é a soma das pistas. */
  sistema: SystemPistasResult;
}

/**
 * Resultado por pista física e do sistema:
 * - INDEPENDENTES: cada pista pondera as próprias cabeceiras; A, D e CSP do sistema = soma das pistas.
 * - DEPENDENTES: uma única ponderação com todas as cabeceiras (como se fosse uma pista só).
 * Overrides: `pistaOverrides[pistaId]` (pista) e `sistemaOverrides` (resultado final).
 */
export function calculateSistemaCompleto(
  runwaysResults: RunwayCalculationResult[],
  pistaDe: Record<string, string>,
  modo: ModoSistema,
  pistaOverrides: Record<string, SystemOverrides> = {},
  sistemaOverrides: SystemOverrides = {}
): SistemaCompletoResult {
  const ids: string[] = [];
  const grupos: Record<string, RunwayCalculationResult[]> = {};
  runwaysResults.forEach(r => {
    const p = pistaDe[r.runwayId] || r.runwayId;
    if (!grupos[p]) { grupos[p] = []; ids.push(p); }
    grupos[p].push(r);
  });

  const pistas: PistaResult[] = ids.map(p => ({
    pistaId: p,
    cabeceiras: grupos[p].map(r => r.runwayId),
    result: calculateSystemPistas(grupos[p], pistaOverrides[p])
  }));

  let sistema: SystemPistasResult;
  if (modo === 'DEPENDENTES' || pistas.length <= 1) {
    sistema = calculateSystemPistas(runwaysResults, { ...(pistas.length === 1 ? pistaOverrides[pistas[0].pistaId] : {}), ...sistemaOverrides });
  } else {
    const ativas = pistas.filter(p => p.result.cspBalanceada > 0);
    const A = sistemaOverrides.capBalanceadaArr ?? ativas.reduce((s, p) => s + p.result.capBalanceadaArr, 0);
    const D = sistemaOverrides.capBalanceadaDep ?? ativas.reduce((s, p) => s + p.result.capBalanceadaDep, 0);
    const csp = sistemaOverrides.cspBalanceada ?? A + D;
    const pond = (f: (r: SystemPistasResult) => number) =>
      ativas.length ? ativas.reduce((s, p) => s + f(p.result), 0) / ativas.length : 0;
    sistema = {
      alfabetaGlobalMin: pond(r => r.alfabetaGlobalMin),
      alfabetaGlobalSec: pond(r => r.alfabetaGlobalSec),
      bufferGlobalMin: pond(r => r.bufferGlobalMin),
      bufferGlobalSec: pond(r => r.bufferGlobalSec),
      alphaGlobalMin: pond(r => r.alphaGlobalMin),
      alphaGlobalSec: pond(r => r.alphaGlobalSec),
      betaGlobalMin: pond(r => r.betaGlobalMin),
      betaGlobalSec: pond(r => r.betaGlobalSec),
      bGlobalMin: pond(r => r.bGlobalMin),
      bGlobalSec: pond(r => r.bGlobalSec),
      capBalanceadaArr: A,
      capBalanceadaDep: D,
      cspBalanceada: csp,
      csp80Percent: sistemaOverrides.csp80Percent ?? roundHalfUp(csp * 0.8, 0),
      paresOrdenados: []
    };
  }

  return { modo, pistas, sistema };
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
    const btSec = config.backtrackSec ?? BACKTRACK_PADRAO_SEC;
    const tempoAdicionalArrSec = ((distArr / 1852) / taxiSpeed) * 3600 + (disp.backtrackArr ? btSec : 0);
    const tempoAdicionalDepSec = ((distDep / 1852) / taxiSpeed) * 3600 + (disp.backtrackDep ? btSec : 0);

    const alphaReduzidoSec = r.alphaSec + tempoAdicionalArrSec;
    const betaReduzidoSec = r.betaSec + tempoAdicionalDepSec;
    const alphaReduzidoMin = roundHalfUp(alphaReduzidoSec / 60, 2);
    const betaReduzidoMin = roundHalfUp(betaReduzidoSec / 60, 2);

    const capArrOriginal = r.capArrHora;
    const capDepOriginal = r.capDepHora;
    // Cabeceira sem dados (α/β = 0) continua sem capacidade calculada
    const capArrReduzida = r.alphaSec > 0 && alphaReduzidoSec > 0 ? roundHalfUp(3600 / alphaReduzidoSec, 0) : 0;
    const capDepReduzida = r.betaSec > 0 && betaReduzidoSec > 0 ? roundHalfUp(3600 / betaReduzidoSec, 0) : 0;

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
  const capBalanceadaArr = sumAlphaBuffer > 0 ? roundHalfUp(60 / sumAlphaBuffer, 0) : 0;
  const capBalanceadaDep = decolagensParaPousos(capBalanceadaArr, alfabetaGlobalReduzidoMin, bufferGlobalReduzidoMin);
  const cspBalanceada = capBalanceadaArr + capBalanceadaDep;
  const pares = paresOrdenados(alfabetaGlobalReduzidoMin, bufferGlobalReduzidoMin, capBalanceadaArr, capBalanceadaDep);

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
