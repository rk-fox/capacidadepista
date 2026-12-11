/**
 * Exportação do estudo de capacidade de pista no formato da planilha de cálculo
 * (MCA 100-26, Anexo III): aba de cálculo com fórmulas vivas, estilos e gráfico dos
 * pares ordenados, mais as bases de dados nos formatos padrão e detalhado.
 *
 * - Uma seção de amostras e um bloco de cálculo por cabeceira.
 * - Uma seção de capacidade (pares ordenados + gráfico) por pista física; com mais de uma
 *   pista, também o resultado do sistema (soma ou ponderação única).
 * - Valores alterados manualmente no app entram como valor fixo, destacados em amarelo.
 */
import JSZip from 'jszip';
import stylesXml from './xlsxTemplate/styles.xml?raw';
import themeXml from './xlsxTemplate/theme1.xml?raw';
import chartTpl from './xlsxTemplate/chart.xml?raw';
import {
  ColetaRow,
  ModoSistema,
  RunwayCalculationResult,
  RunwayParam,
  SistemaCompletoResult,
  SystemPistasResult,
  WakeCategory,
  WakeMix,
  WAKE_ORDER,
  DEFAULT_TIJ_DEP,
  decolagensParaPousos
} from './metodologia';

// ---------------------------------------------------------------------------
// Estilos (índices de cellXfs em xlsxTemplate/styles.xml)
// ---------------------------------------------------------------------------
const S = {
  header: 1, inputC: 2, cell: 3, mixF: 4, f2: 6, pct1: 7, base: 10, mixIn: 11, pij: 13, fInt: 14,
  label: 16, totalPct: 17, meansHdr: 18, resInt: 19, aRow: 20, totRow: 21, labelStrong: 22,
  res2: 23, meansF: 24, buffer: 25, baseHdr: 26, excl: 27, note: 28, title: 30, section: 31, capLbl: 32
};
const HL: Record<number, number> = { 2: 35, 3: 36, 4: 37, 6: 38, 7: 39, 11: 40, 13: 41, 14: 42, 19: 43, 23: 44, 24: 45, 25: 46, 10: 47 };

export interface Amostra { v: number; editado?: boolean }
export type AmostrasCabeceira = Record<'topp' | 'topd' | 'tfinal', Record<WakeCategory, Amostra[]>>;

export interface ColetaExport extends ColetaRow {
  incluido: boolean;
  motivo?: string;
}

export interface CapacidadeExportInput {
  icao: string;
  nomeAeroporto: string;
  radarNm: number;
  fafLabel: string;
  mix: WakeMix;
  runways: RunwayParam[];
  results: RunwayCalculationResult[];
  pistaDe: Record<string, string>;
  modo: ModoSistema;
  sistema: SistemaCompletoResult;
  /** Overrides manuais do app (mesmas chaves do MetodologiaModal) */
  overrides: Record<string, number>;
  /** true quando as pistas são independentes e há mais de uma (overrides com prefixo pista_) */
  multiPistaIndep: boolean;
  amostras: Record<string, AmostrasCabeceira>;
  coletas: ColetaExport[];
}

// ---------------------------------------------------------------------------
// Utilidades de planilha
// ---------------------------------------------------------------------------
export function colName(n: number): string {
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
const ref = (c: number, r: number, absC = false, absR = false) => `${absC ? '$' : ''}${colName(c)}${absR ? '$' : ''}${r}`;
const abs = (c: number, r: number) => ref(c, r, true, true);
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sheetQ = (name: string) => `'${name.replace(/'/g, "''")}'`;

class SheetBuilder {
  rows = new Map<number, Map<number, string>>();
  merges: string[] = [];
  heights = new Map<number, number>();
  maxC = 1;
  maxR = 1;

  private put(r: number, c: number, xml: string) {
    if (!this.rows.has(r)) this.rows.set(r, new Map());
    this.rows.get(r)!.set(c, xml);
    this.maxC = Math.max(this.maxC, c);
    this.maxR = Math.max(this.maxR, r);
  }
  style(r: number, c: number, s: number) {
    this.put(r, c, `<c r="${ref(c, r)}" s="${s}"/>`);
  }
  str(r: number, c: number, t: string | undefined | null, s: number) {
    if (t === undefined || t === null || t === '') return this.style(r, c, s);
    this.put(r, c, `<c r="${ref(c, r)}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(String(t))}</t></is></c>`);
  }
  num(r: number, c: number, v: number | undefined | null, s: number) {
    if (v === undefined || v === null || !isFinite(v)) return this.style(r, c, s);
    this.put(r, c, `<c r="${ref(c, r)}" s="${s}"><v>${+v.toFixed(10)}</v></c>`);
  }
  f(r: number, c: number, formula: string, s: number, isText = false) {
    this.put(r, c, `<c r="${ref(c, r)}" s="${s}"${isText ? ' t="str"' : ''}><f>${esc(formula)}</f></c>`);
  }
  /** Fórmula, ou valor fixo destacado quando houver override */
  fOrOv(r: number, c: number, formula: string, s: number, ov: number | undefined) {
    if (ov !== undefined) this.num(r, c, ov, HL[s] ?? s);
    else this.f(r, c, formula, s);
  }
  merge(c1: number, r1: number, c2: number, r2: number) {
    this.merges.push(`${ref(c1, r1)}:${ref(c2, r2)}`);
  }
  height(r: number, h: number) {
    this.heights.set(r, h);
  }
  xml(opts: { cols: string; frozen?: boolean; drawingRid?: string; autoFilter?: string; tabSelected?: boolean }) {
    const rowsXml = Array.from(this.rows.keys()).sort((a, b) => a - b).map(r => {
      const cells = this.rows.get(r)!;
      const cx = Array.from(cells.keys()).sort((a, b) => a - b).map(c => cells.get(c)).join('');
      const h = this.heights.get(r) ?? 15;
      return `<row r="${r}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cx}</row>`;
    }).join('');
    const view = opts.frozen
      ? `<sheetView workbookViewId="0"${opts.tabSelected ? ' tabSelected="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/></sheetView>`
      : `<sheetView workbookViewId="0"${opts.tabSelected ? ' tabSelected="1"' : ''}/>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:${ref(this.maxC, this.maxR)}"/><sheetViews>${view}</sheetViews><sheetFormatPr defaultRowHeight="15"/>${opts.cols}<sheetData>${rowsXml}</sheetData>${opts.autoFilter ? `<autoFilter ref="${opts.autoFilter}"/>` : ''}${this.merges.length ? `<mergeCells count="${this.merges.length}">${this.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>${opts.drawingRid ? `<drawing r:id="${opts.drawingRid}"/>` : ''}</worksheet>`;
  }
}

// ---------------------------------------------------------------------------
// Aba de cálculo
// ---------------------------------------------------------------------------
const WK_LABEL: Record<WakeCategory, string> = { SUPER: 'SUPER', H: 'H', M: 'M', L: 'L' };
const MIX_ROW0 = 4; // Y4..Y7 = SUPER, H, M, L
const MIX_COL = 25; // Y

interface ChartSpec { title: string; labelCol: number; firstCol: number; rowA: number; rowD: number; anchorCol: number; anchorRow: number; a: number[]; d: number[] }

function buildCalcSheet(inp: CapacidadeExportInput, sheetName: string) {
  const sh = new SheetBuilder();
  const ov = (k: string) => (k in inp.overrides ? inp.overrides[k] : undefined);
  const rwys = inp.results.map(r => inp.runways.find(x => x.id === r.runwayId)!).filter(Boolean);

  // ---------------- Amostras por cabeceira (colunas A–U) ----------------
  type MeanRefs = { topp: string[]; topd: string[]; tfinal: string[] };
  const meanRefs: Record<string, MeanRefs> = {};
  let r0 = 1;
  rwys.forEach(rwy => {
    const am = inp.amostras[rwy.id] || { topp: {}, topd: {}, tfinal: {} } as any;
    const blocks: Array<{ key: 'topp' | 'topd' | 'tfinal'; c0: number; title: string; meanLbl: string }> = [
      { key: 'topp', c0: 1, title: 'AMOSTRAS TOPP - POUSO (s)', meanLbl: 'TOPP (s)' },
      { key: 'topd', c0: 8, title: 'AMOSTRAS TOPD - DECOLAGEM (s)', meanLbl: 'TOPD (s)' },
      { key: 'tfinal', c0: 17, title: `AMOSTRAS TFINAL - ${inp.fafLabel} (s)`, meanLbl: 'TFINAL (s)' }
    ];
    const n = Math.max(1, ...blocks.flatMap(b => WAKE_ORDER.map(w => (am[b.key]?.[w] || []).length)));
    const first = r0 + 2;
    const last = first + n - 1;
    const meanRow = last + 2;
    meanRefs[rwy.id] = { topp: [], topd: [], tfinal: [] };
    blocks.forEach(b => {
      sh.str(r0, b.c0, `${b.title} - ${rwy.name}`, S.title);
      sh.merge(b.c0, r0, b.c0 + 4, r0);
      sh.str(r0 + 1, b.c0, 'Nº', S.header);
      WAKE_ORDER.forEach((w, k) => sh.str(r0 + 1, b.c0 + 1 + k, WK_LABEL[w], S.header));
      for (let i = 0; i < n; i++) {
        sh.num(first + i, b.c0, i + 1, S.base);
        WAKE_ORDER.forEach((w, k) => {
          const a = (am[b.key]?.[w] || [])[i] as Amostra | undefined;
          sh.num(first + i, b.c0 + 1 + k, a?.v, a?.editado ? HL[S.cell] : S.cell);
        });
      }
      sh.str(meanRow, b.c0, `MÉDIAS ${rwy.name}`, S.meansHdr);
      sh.str(meanRow, b.c0 + 1, b.meanLbl, S.meansHdr);
      WAKE_ORDER.forEach((w, k) => {
        const rr = meanRow + 1 + k;
        sh.str(rr, b.c0, WK_LABEL[w], S.meansF);
        const col = colName(b.c0 + 1 + k);
        const oKey = b.key === 'tfinal' ? undefined : `${b.key}_${rwy.id}_${w}`;
        sh.fOrOv(rr, b.c0 + 1, `IFERROR(ROUND(AVERAGE(${col}${first}:${col}${last}),0),0)`, S.meansF, oKey ? ov(oKey) : undefined);
        meanRefs[rwy.id][b.key].push(abs(b.c0 + 1, rr));
      });
    });
    sh.height(meanRow, 25.5);
    r0 = meanRow + 7;
  });

  // ---------------- Mix (W2:Y8) ----------------
  sh.str(2, 23, `MIX DE AERONAVES (${inp.icao})`, S.title);
  sh.merge(23, 2, 25, 2);
  sh.str(3, 23, 'ESTEIRA', S.header);
  sh.str(3, 24, 'DESCRIÇÃO', S.header);
  sh.str(3, 25, 'MIX (%)', S.header);
  const mixDesc: Record<WakeCategory, string> = { SUPER: 'SUPER (J)', H: 'PESADA', M: 'MÉDIA', L: 'LEVE' };
  const mixVal: Record<WakeCategory, number> = { SUPER: inp.mix.super, H: inp.mix.h, M: inp.mix.m, L: inp.mix.l };
  WAKE_ORDER.forEach((w, k) => {
    sh.str(MIX_ROW0 + k, 23, w, S.cell);
    sh.str(MIX_ROW0 + k, 24, mixDesc[w], S.cell);
    sh.num(MIX_ROW0 + k, 25, mixVal[w], S.mixIn);
  });
  sh.str(8, 23, 'TOTAL', S.label);
  sh.str(8, 24, '-', S.label);
  sh.f(8, 25, 'SUM(Y4:Y7)', S.totalPct);
  sh.str(10, 23, `Separação radar na final: ${inp.radarNm} NM`, S.note);
  sh.str(11, 23, `Fixo de referência do TFINAL: ${inp.fafLabel}`, S.note);
  sh.str(12, 23, 'Células em amarelo: valores alterados manualmente no app.', S.note);

  // ---------------- Blocos por cabeceira (a partir de AD) ----------------
  type BlockRefs = { ab: string; buffer: string; pu: number };
  const blockRefs: Record<string, BlockRefs> = {};
  inp.results.forEach((res, k) => {
    const rwy = inp.runways.find(x => x.id === res.runwayId)!;
    const id = rwy.id;
    const c0 = 30 + 7 * k;
    const mc = (j: number) => c0 + 1 + j; // coluna da categoria j
    const means = meanRefs[id];
    const Cref = abs(c0 + 4, 2);
    const velRef = (i: number) => abs(c0 + 2, 3 + i);

    sh.str(1, c0, `CÁLCULO DE CAPACIDADE - ${rwy.name} (${inp.radarNm} NM)`, S.title);
    sh.merge(c0, 1, c0 + 5, 1);
    sh.height(1, 20);
    sh.str(2, c0, 'ESTEIRA', S.header);
    sh.str(2, c0 + 1, 'MIX', S.header);
    sh.str(2, c0 + 2, 'VEL (kt)', S.header);
    sh.str(2, c0 + 3, 'C (NM)', S.header);
    sh.num(2, c0 + 4, rwy.cNm, ov(`c_${id}`) !== undefined ? HL[S.inputC] : S.inputC);
    WAKE_ORDER.forEach((w, i) => {
      sh.str(3 + i, c0, w, S.cell);
      sh.f(3 + i, c0 + 1, abs(MIX_COL, MIX_ROW0 + i), S.mixF);
      sh.fOrOv(3 + i, c0 + 2, `IFERROR(ROUND((3600*${Cref})/${means.tfinal[i]},0),0)`, S.fInt, ov(`spdArr_${id}_${w}`));
    });

    const matrixHeader = (r: number, label: string) => {
      sh.str(r, c0, label, S.header);
      WAKE_ORDER.forEach((w, j) => sh.str(r, mc(j), w, S.header));
    };
    const rowLabels = (r: number) => WAKE_ORDER.forEach((w, i) => sh.str(r + i, c0, w, S.header));

    // 1. Pouso
    sh.str(9, c0, '1. ESTUDO DO POUSO (ALFA)', S.section);
    sh.merge(c0, 9, c0 + 5, 9);
    matrixHeader(10, 'Sij (NM)');
    sh.str(10, c0 + 5, `Mín. vigilância na final: ${inp.radarNm} NM`, S.note);
    rowLabels(11);
    WAKE_ORDER.forEach((_, i) => WAKE_ORDER.forEach((__, j) => {
      const o = ov(`sij_${id}_${i}_${j}`);
      sh.num(11 + i, mc(j), res.sij[i][j], o !== undefined ? HL[S.cell] : S.cell);
    }));

    matrixHeader(16, 'Tij (s)');
    rowLabels(17);
    WAKE_ORDER.forEach((_, i) => WAKE_ORDER.forEach((__, j) => {
      const Vi = velRef(i), Vj = velRef(j), Sij = ref(mc(j), 11 + i), Oi = means.topp[i];
      const formula = `IFERROR(IF(OR(${Vi}=0,${Vj}=0),0,MAX(ROUND(IF(${Vi}>${Vj},(${Cref}+${Sij})/${Vj}-${Cref}/${Vi},${Sij}/${Vj})*3600,0),${Oi})),0)`;
      sh.fOrOv(17 + i, mc(j), formula, S.fInt, ov(`tijArr_${id}_${i}_${j}`));
    }));

    matrixHeader(22, 'Pij');
    rowLabels(23);
    WAKE_ORDER.forEach((_, i) => WAKE_ORDER.forEach((__, j) => {
      sh.fOrOv(23 + i, mc(j), `${abs(c0 + 1, 3 + i)}*${abs(c0 + 1, 3 + j)}`, S.pij, ov(`pij_${id}_${i}_${j}`));
    }));

    const tij = `${ref(mc(0), 17)}:${ref(mc(3), 20)}`;
    const pijA = `${ref(mc(0), 23)}:${ref(mc(3), 26)}`;
    sh.str(28, c0, 'alfa (s)', S.labelStrong);
    const aMinOv = ov(`alphaMin_${id}`);
    if (aMinOv !== undefined) sh.num(28, c0 + 1, aMinOv * 60, HL[S.resInt]);
    else sh.f(28, c0 + 1, `ROUND(SUMPRODUCT(${tij},${pijA}),0)`, S.resInt);
    sh.str(28, c0 + 2, 'Cap. Pouso (A)', S.capLbl);
    sh.merge(c0 + 2, 28, c0 + 3, 28);
    sh.fOrOv(28, c0 + 5, `IFERROR(ROUND(3600/${ref(c0 + 1, 28)},0),0)`, S.resInt, ov(`capArrHora_${id}`));
    sh.str(29, c0, 'alfa (min)', S.label);
    sh.fOrOv(29, c0 + 1, `ROUND(${ref(c0 + 1, 28)}/60,2)`, S.res2, aMinOv);

    // 2. Decolagem
    sh.str(31, c0, '2. ESTUDO DA DECOLAGEM (BETA)', S.section);
    sh.merge(c0, 31, c0 + 5, 31);
    matrixHeader(32, 'Tij Base (s)');
    rowLabels(33);
    WAKE_ORDER.forEach((_, i) => WAKE_ORDER.forEach((__, j) => {
      const o = ov(`tijDepBase_${id}_${i}_${j}`);
      sh.num(33 + i, mc(j), o ?? DEFAULT_TIJ_DEP[i][j], o !== undefined ? HL[S.cell] : S.cell);
    }));
    matrixHeader(38, 'Tij (s)');
    rowLabels(39);
    WAKE_ORDER.forEach((_, i) => WAKE_ORDER.forEach((__, j) => {
      sh.fOrOv(39 + i, mc(j), `MAX(${ref(mc(j), 33 + i)},${means.topd[i]})`, S.fInt, ov(`tijDep_${id}_${i}_${j}`));
    }));
    matrixHeader(44, 'Pij');
    rowLabels(45);
    WAKE_ORDER.forEach((_, i) => WAKE_ORDER.forEach((__, j) => {
      sh.fOrOv(45 + i, mc(j), `${abs(c0 + 1, 3 + i)}*${abs(c0 + 1, 3 + j)}`, S.pij, ov(`pij_${id}_${i}_${j}`));
    }));
    const tijD = `${ref(mc(0), 39)}:${ref(mc(3), 42)}`;
    const pijD = `${ref(mc(0), 45)}:${ref(mc(3), 48)}`;
    sh.str(50, c0, 'beta (s)', S.labelStrong);
    const bMinOvB = ov(`betaMin_${id}`);
    if (bMinOvB !== undefined) sh.num(50, c0 + 1, bMinOvB * 60, HL[S.resInt]);
    else sh.f(50, c0 + 1, `ROUND(SUMPRODUCT(${tijD},${pijD}),0)`, S.resInt);
    sh.str(50, c0 + 2, 'Cap. Decolagem (D)', S.capLbl);
    sh.merge(c0 + 2, 50, c0 + 3, 50);
    sh.fOrOv(50, c0 + 5, `IFERROR(ROUND(3600/${ref(c0 + 1, 50)},0),0)`, S.resInt, ov(`capDepHora_${id}`));
    sh.str(51, c0, 'beta (min)', S.label);
    sh.fOrOv(51, c0 + 1, `ROUND(${ref(c0 + 1, 50)}/60,2)`, S.res2, bMinOvB);

    // 3. Fator K, Sijb, Sb, buffer
    sh.str(52, c0, '3. FATOR K, MATRIZ Sijb E BUFFER', S.section);
    sh.merge(c0, 52, c0 + 5, 52);
    WAKE_ORDER.forEach((w, i) => {
      sh.str(53 + i, c0, `K${w === 'SUPER' ? 'S' : w} (NM)`, S.header);
      sh.fOrOv(53 + i, c0 + 1, `ROUND(MAX(${means.topp[i]},${means.topd[i]})*${velRef(i)}/3600,2)`, S.f2, ov(`fatorK_${id}_${w}`));
      sh.str(53 + i, c0 + 2, `MAX(TOPP; TOPD) x VEL - ${w}`, S.note);
      sh.merge(c0 + 2, 53 + i, c0 + 4, 53 + i);
    });
    matrixHeader(57, 'Sijb (NM)');
    rowLabels(58);
    WAKE_ORDER.forEach((_, i) => WAKE_ORDER.forEach((__, j) => {
      sh.fOrOv(58 + i, mc(j), `${ref(mc(j), 11 + i)}+${abs(c0 + 1, 53 + i)}`, S.f2, ov(`sijb_${id}_${i}_${j}`));
    }));
    const sijb = `${ref(mc(0), 58)}:${ref(mc(3), 61)}`;
    sh.str(63, c0, 'Sb (NM)', S.label);
    sh.fOrOv(63, c0 + 1, `ROUND(SUMPRODUCT(${sijb},${pijD}),2)`, S.res2, ov(`sbNm_${id}`));
    sh.str(64, c0, 'Vm (kt)', S.label);
    sh.fOrOv(64, c0 + 1, `SUMPRODUCT(${ref(c0 + 2, 3)}:${ref(c0 + 2, 6)},${ref(c0 + 1, 3)}:${ref(c0 + 1, 6)})`, S.res2, ov(`vm_${id}`));
    sh.str(65, c0, 'Sb (min)', S.label);
    sh.fOrOv(65, c0 + 1, `IFERROR(ROUND(${ref(c0 + 1, 63)}*60/${ref(c0 + 1, 64)},2),0)`, S.res2, ov(`sbMin_${id}`));
    sh.str(66, c0, 'buffer (min)', S.labelStrong);
    sh.fOrOv(66, c0 + 1, `MAX(0,ROUND(${ref(c0 + 1, 65)}-MAX(${ref(c0 + 1, 29)},${ref(c0 + 1, 51)}),2))`, S.buffer, ov(`bMin_${id}`));

    blockRefs[id] = {
      ab: `MAX(${abs(c0 + 1, 29)},${abs(c0 + 1, 51)})`,
      buffer: abs(c0 + 1, 66),
      pu: rwy.pu
    };
  });

  // ---------------- Capacidade por pista e do sistema ----------------
  const N = inp.results.length;
  const sc = 30 + 7 * N;     // primeira coluna da área de capacidade (AR com 2 cabeceiras)
  const lc = sc - 1;          // coluna de rótulos dos pares (AQ)
  const charts: ChartSpec[] = [];

  const pistas = inp.sistema.pistas;
  const ovSys = (prefix: string, f: string) => ov(prefix ? `${prefix}:${f}` : f);

  type Section = { title: string; cabeceiras: string[]; prefix: string; result: SystemPistasResult };
  const sections: Section[] = [];
  if (pistas.length <= 1) {
    sections.push({
      title: `CAPACIDADE DINÂMICA E DO SISTEMA DE PISTAS (${inp.icao}) - SEPARAÇÃO ${inp.radarNm} NM`,
      cabeceiras: inp.results.map(r => r.runwayId),
      prefix: '',
      result: inp.sistema.sistema
    });
  } else {
    pistas.forEach(p => sections.push({
      title: `CAPACIDADE DINÂMICA - PISTA ${p.pistaId} (${inp.icao}) - SEPARAÇÃO ${inp.radarNm} NM`,
      cabeceiras: p.cabeceiras,
      prefix: inp.multiPistaIndep ? `pista_${p.pistaId}` : '__none__',
      result: p.result
    }));
    if (inp.modo === 'DEPENDENTES') {
      sections.push({
        title: `SISTEMA DE PISTAS (${inp.icao}) - PISTAS DEPENDENTES - PONDERAÇÃO ÚNICA`,
        cabeceiras: inp.results.map(r => r.runwayId),
        prefix: '',
        result: inp.sistema.sistema
      });
    }
  }

  const SEC_H = 42;
  const aEqRefs: Array<{ a: string; d: string }> = [];
  sections.forEach((sec, si) => {
    const R = 1 + si * SEC_H;
    const nCols = Math.max(9, sec.cabeceiras.length * 3);
    sh.str(R, sc, sec.title, S.title);
    sh.merge(sc, R, sc + nCols - 1, R);
    sh.height(R, 20);
    sec.cabeceiras.forEach((id, k) => {
      const c = sc + 3 * k;
      const br = blockRefs[id];
      const nm = id;
      sh.str(R + 1, c, `alfa/beta ${nm}`, S.header);
      sh.str(R + 1, c + 1, `% Uso ${nm}`, S.header);
      sh.str(R + 1, c + 2, `buffer ${nm}`, S.header);
      sh.f(R + 2, c, br.ab, S.f2);
      sh.num(R + 2, c + 1, br.pu, ov(`pu_${id}`) !== undefined ? HL[S.pct1] : S.pct1);
      sh.f(R + 2, c + 2, br.buffer, S.f2);
    });
    const abTerms = sec.cabeceiras.map((_, k) => `${ref(sc + 3 * k, R + 2)}*${ref(sc + 3 * k + 1, R + 2)}`).join('+');
    const bTerms = sec.cabeceiras.map((_, k) => `${ref(sc + 3 * k + 2, R + 2)}*${ref(sc + 3 * k + 1, R + 2)}`).join('+');
    const puSum = sec.cabeceiras.map((_, k) => ref(sc + 3 * k + 1, R + 2)).join('+');
    const P = sec.prefix === '__none__' ? undefined : sec.prefix;
    const o = (f: string) => (P === undefined ? undefined : ovSys(P, f));

    [R + 4, R + 5, R + 9, R + 10, R + 11].forEach(r => sh.height(r, 25.5));
    const ABc = abs(sc + 1, R + 4);
    const Bc = abs(sc + 1, R + 5);
    sh.str(R + 4, sc, 'alfabeta pond.', S.header);
    sh.fOrOv(R + 4, sc + 1, `IFERROR((${abTerms})/(${puSum}),0)`, S.f2, o('alfabetaGlobalMin'));
    sh.str(R + 5, sc, 'buffer (b) pond.', S.header);
    sh.fOrOv(R + 5, sc + 1, `IFERROR((${bTerms})/(${puSum}),0)`, S.f2, o('bufferGlobalMin'));

    const dFor = (aRef: string) =>
      `MAX(0,IF(ROUND((60-${aRef}*${ABc})/${Bc},0)>${aRef},ROUND((60-${aRef}*${Bc})/${ABc},0),ROUND((60-${aRef}*${ABc})/${Bc},0)))`;
    const Aeq = ref(sc + 1, R + 8);
    const Deq = ref(sc + 1, R + 9);
    sh.str(R + 8, sc, 'A eq (Pousos)', S.header);
    sh.fOrOv(R + 8, sc + 1, `IFERROR(ROUND(60/(${ABc}+${Bc}),0),0)`, S.resInt, o('capBalanceadaArr'));
    sh.str(R + 9, sc, 'D eq (Decolagens)', S.header);
    sh.fOrOv(R + 9, sc + 1, `IFERROR(${dFor(Aeq)},0)`, S.resInt, o('capBalanceadaDep'));
    sh.str(R + 10, sc, 'Csp Total (100%)', S.header);
    sh.fOrOv(R + 10, sc + 1, `${Aeq}+${Deq}`, S.resInt, o('cspBalanceada'));
    sh.str(R + 11, sc, 'Csp Reduzida (80%)', S.header);
    sh.fOrOv(R + 11, sc + 1, `ROUND(${ref(sc + 1, R + 10)}*0.8,0)`, S.resInt, o('csp80Percent'));
    aEqRefs.push({ a: Aeq, d: Deq });

    // Pares ordenados (9 pares centrados no balanceado)
    sh.str(R + 13, sc, 'PARES ORDENADOS DA CAPACIDADE DINÂMICA (A, D)', S.section);
    sh.merge(sc, R + 13, sc + 8, R + 13);
    sh.str(R + 14, lc, 'Regime', S.header);
    sh.str(R + 15, lc, 'A (Pousos)', S.header);
    sh.str(R + 16, lc, 'D (Decol.)', S.header);
    sh.str(R + 17, lc, 'Total (A+D)', S.header);
    for (let k = 0; k < 9; k++) {
      const c = sc + k;
      const aCell = ref(c, R + 15);
      sh.f(R + 14, c, `IF(${ref(c, R + 16)}<=${aCell},"A >= D","A < D")`, S.header, true);
      if (k === 4) sh.f(R + 15, c, Aeq, S.aRow);
      else if (k < 4) sh.f(R + 15, c, `${ref(c + 1, R + 15)}+1`, S.aRow);
      else sh.f(R + 15, c, `MAX(0,${ref(c - 1, R + 15)}-1)`, S.aRow);
      sh.f(R + 16, c, dFor(aCell), S.fInt);
      sh.f(R + 17, c, `${aCell}+${ref(c, R + 16)}`, S.totRow);
    }
    // valores em cache para o gráfico
    const ab = sec.result.alfabetaGlobalMin;
    const b = sec.result.bufferGlobalMin;
    const aEq = sec.result.capBalanceadaArr;
    const aVals = Array.from({ length: 9 }, (_, k) => Math.max(0, aEq + 4 - k));
    const dVals = aVals.map(a => decolagensParaPousos(a, ab, b));
    charts.push({
      title: sec.title,
      labelCol: lc,
      firstCol: sc,
      rowA: R + 15,
      rowD: R + 16,
      anchorCol: sc - 1, // 0-based → coluna sc
      anchorRow: R + 18,
      a: aVals,
      d: dVals
    });
  });

  // Resumo do sistema com pistas independentes (soma)
  if (pistas.length > 1 && inp.modo === 'INDEPENDENTES') {
    const R = 1 + sections.length * SEC_H;
    sh.str(R, sc, `SISTEMA DE PISTAS (${inp.icao}) - PISTAS INDEPENDENTES (SOMA)`, S.title);
    sh.merge(sc, R, sc + 8, R);
    sh.str(R + 1, sc, 'PISTA', S.header);
    sh.str(R + 1, sc + 1, 'A', S.header);
    sh.str(R + 1, sc + 2, 'D', S.header);
    sh.str(R + 1, sc + 3, 'CSP', S.header);
    pistas.forEach((p, k) => {
      sh.str(R + 2 + k, sc, `PISTA ${p.pistaId}`, S.cell);
      sh.f(R + 2 + k, sc + 1, aEqRefs[k].a, S.resInt);
      sh.f(R + 2 + k, sc + 2, aEqRefs[k].d, S.resInt);
      sh.f(R + 2 + k, sc + 3, `${ref(sc + 1, R + 2 + k)}+${ref(sc + 2, R + 2 + k)}`, S.resInt);
    });
    const rt = R + 2 + pistas.length;
    const so = (f: string) => ov(f);
    sh.str(rt, sc, 'SISTEMA', S.labelStrong);
    sh.fOrOv(rt, sc + 1, `SUM(${ref(sc + 1, R + 2)}:${ref(sc + 1, rt - 1)})`, S.resInt, so('capBalanceadaArr'));
    sh.fOrOv(rt, sc + 2, `SUM(${ref(sc + 2, R + 2)}:${ref(sc + 2, rt - 1)})`, S.resInt, so('capBalanceadaDep'));
    sh.fOrOv(rt, sc + 3, `${ref(sc + 1, rt)}+${ref(sc + 2, rt)}`, S.resInt, so('cspBalanceada'));
    sh.str(rt + 1, sc, 'Csp Reduzida (80%)', S.header);
    sh.fOrOv(rt + 1, sc + 3, `ROUND(${ref(sc + 3, rt)}*0.8,0)`, S.resInt, so('csp80Percent'));
  }

  // Larguras de coluna (iguais à planilha-modelo)
  const widths: Array<[number, number, number]> = [
    [1, 5, 9], [6, 7, 3], [8, 12, 9], [13, 16, 3], [17, 21, 9], [22, 22, 3], [23, 25, 14], [26, 29, 3]
  ];
  for (let k = 0; k < N; k++) {
    const c0 = 30 + 7 * k;
    widths.push([c0, c0, 14], [c0 + 1, c0 + 5, 11]);
    widths.push([c0 + 6, c0 + 6, k === N - 1 ? 14 : 3]);
  }
  const lastSysCol = sc + Math.max(9, ...sections.map(s => s.cabeceiras.length * 3)) + 2;
  widths.push([sc, lastSysCol, 11]);
  const cols = `<cols>${widths.map(([a, b, w]) => `<col min="${a}" max="${b}" width="${w}" customWidth="1"/>`).join('')}</cols>`;

  return { xml: (drawingRid?: string) => sh.xml({ cols, drawingRid, tabSelected: true }), charts, sheetName };
}

function chartXml(sheetName: string, ch: ChartSpec) {
  const q = sheetQ(sheetName);
  const cache = (vals: number[]) =>
    `<c:numCache><c:formatCode>0</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache>`;
  return chartTpl
    .split('{{LBL_A}}').join(`${q}!${abs(ch.labelCol, ch.rowA)}`)
    .split('{{LBL_D}}').join(`${q}!${abs(ch.labelCol, ch.rowD)}`)
    .split('{{REF_A}}').join(`${q}!${abs(ch.firstCol, ch.rowA)}:${abs(ch.firstCol + 8, ch.rowA)}`)
    .split('{{REF_D}}').join(`${q}!${abs(ch.firstCol, ch.rowD)}:${abs(ch.firstCol + 8, ch.rowD)}`)
    .split('{{CACHE_A}}').join(cache(ch.a))
    .split('{{CACHE_D}}').join(cache(ch.d));
}

function drawingXml(charts: ChartSpec[]) {
  const anchors = charts.map((ch, i) => `<xdr:oneCellAnchor><xdr:from><xdr:col>${ch.anchorCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.anchorRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="6480000" cy="3500000"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${anchors}</xdr:wsDr>`;
}

// ---------------------------------------------------------------------------
// Bases de dados (formato padrão e detalhado do sistema)
// ---------------------------------------------------------------------------
export const BASE_PADRAO_HEADERS = [
  'CALLSIGN', 'REGMARK', 'EOBT', 'ELDT', 'ACTYPE', 'WAKETURB', 'ADEP', 'ADES', 'TIPO DE VOO', 'EVENTO', 'PISTA', 'MET',
  'TOPD', 'TAXIWAY', 'TFINAL', 'TFINAL6', 'TFINAL7', 'TFINAL8', 'TOPP', 'SID', 'IAP', 'THRspeed', 'CIA AEREA', 'CALCULO', 'MOTIVO'
];
export const BASE_DETALHADA_HEADERS = [
  'Indicativo', 'Tipo', 'Esteira', 'AD', 'RWY', 'Táxi', 'Operação', 'Ingresso', 'Corrida', 'TOPD', 'FAF2', 'FAF1', 'FAF', 'TOPP', 'HIRO', 'OBS', 'CALCULO', 'MOTIVO'
];
const NUM_PADRAO = new Set(['TOPD', 'TFINAL', 'TFINAL6', 'TFINAL7', 'TFINAL8', 'TOPP']);
const NUM_DET = new Set(['Ingresso', 'Corrida', 'TOPD', 'FAF2', 'FAF1', 'FAF', 'TOPP']);

function evento(c: ColetaRow): 'ARR' | 'DEP' | '' {
  if (c.evento) return c.evento;
  if (c.toppSec !== undefined || c.omThrSec !== undefined || c.fafSec !== undefined) return 'ARR';
  if (c.topdSec !== undefined) return 'DEP';
  return '';
}
const wakeCode = (w: WakeCategory) => (w === 'SUPER' ? 'J' : w);

function basePadraoRow(c: ColetaExport, icao: string): Array<string | number | undefined> {
  const ev = evento(c);
  return [
    c.matricula, c.matricula, ev === 'DEP' ? c.eobt : '', ev === 'ARR' ? c.eldt : '', c.tipo, wakeCode(c.esteira),
    c.adep || (ev === 'DEP' ? icao : ''), c.ades || (ev === 'ARR' ? icao : ''), 'G', ev, c.runway, c.regra === 'VFR' ? 'VMC' : 'VMC',
    ev === 'DEP' ? c.topdSec : undefined, c.twy, ev === 'ARR' ? (c.fafSec ?? c.omThrSec) : undefined, c.faf1Sec, c.faf2Sec, undefined,
    ev === 'ARR' ? c.toppSec : undefined, '', '', '', '', c.incluido ? 'S' : 'N', c.motivo || ''
  ];
}
function baseDetalhadaRow(c: ColetaExport, icao: string): Array<string | number | undefined> {
  const ev = evento(c);
  return [
    c.matricula, c.tipo, wakeCode(c.esteira), icao, c.runway, c.twy, ev, c.ingressoSec, c.corridaSec, c.topdSec,
    c.faf2Sec, c.faf1Sec, c.fafSec ?? c.omThrSec, c.toppSec, '', c.observacao || '', c.incluido ? 'S' : 'N', c.motivo || ''
  ];
}

function buildBaseSheet(headers: string[], rows: Array<Array<string | number | undefined>>, numCols: Set<string>, incl: boolean[]) {
  const sh = new SheetBuilder();
  headers.forEach((h, k) => sh.str(1, k + 1, h, S.baseHdr));
  rows.forEach((row, i) => {
    const r = i + 2;
    const st = !incl[i] ? S.excl : (r % 2 === 0 ? S.base : S.cell);
    row.forEach((v, k) => {
      if (numCols.has(headers[k]) && typeof v === 'number') sh.num(r, k + 1, v, st);
      else sh.str(r, k + 1, v === undefined || v === null ? '' : String(v), st);
    });
  });
  const last = colName(headers.length);
  return sh.xml({
    cols: `<cols><col min="1" max="${headers.length}" width="13" customWidth="1"/></cols>`,
    frozen: true,
    autoFilter: `A1:${last}${Math.max(2, rows.length + 1)}`
  });
}

// ---------------------------------------------------------------------------
// Pacote
// ---------------------------------------------------------------------------
export function buildCapacidadeZip(inp: CapacidadeExportInput): JSZip {
  const icao = (inp.icao || 'AD').toUpperCase();
  const calcName = `Calculo ${icao}`.slice(0, 31);
  const padraoName = 'Base padrao';
  const detName = 'Base detalhada';

  const calc = buildCalcSheet(inp, calcName);
  const incl = inp.coletas.map(c => c.incluido);
  const padrao = buildBaseSheet(BASE_PADRAO_HEADERS, inp.coletas.map(c => basePadraoRow(c, icao)), NUM_PADRAO, incl);
  const det = buildBaseSheet(BASE_DETALHADA_HEADERS, inp.coletas.map(c => baseDetalhadaRow(c, icao)), NUM_DET, incl);

  const zip = new JSZip();
  const nCharts = calc.charts.length;
  const ct = [
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    ...[1, 2, 3].map(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`),
    '<Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    ...(nCharts ? ['<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'] : []),
    ...calc.charts.map((_, i) => `<Override PartName="/xl/charts/chart${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`),
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
  ];
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${ct.join('')}</Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(`Capacidade de pista - ${icao}`)}</dc:title><dc:creator>Sistema de Coletas</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  zip.file('docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Microsoft Excel</Application><HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Planilhas</vt:lpstr></vt:variant><vt:variant><vt:i4>3</vt:i4></vt:variant></vt:vector></HeadingPairs><TitlesOfParts><vt:vector size="3" baseType="lpstr"><vt:lpstr>${esc(calcName)}</vt:lpstr><vt:lpstr>${padraoName}</vt:lpstr><vt:lpstr>${detName}</vt:lpstr></vt:vector></TitlesOfParts></Properties>`);
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000" activeTab="0"/></bookViews><sheets><sheet name="${esc(calcName)}" sheetId="1" r:id="rId1"/><sheet name="${padraoName}" sheetId="2" r:id="rId2"/><sheet name="${detName}" sheetId="3" r:id="rId3"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">'${padraoName}'!$A$1:$${colName(BASE_PADRAO_HEADERS.length)}$${Math.max(2, inp.coletas.length + 1)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="2" hidden="1">'${detName}'!$A$1:$${colName(BASE_DETALHADA_HEADERS.length)}$${Math.max(2, inp.coletas.length + 1)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', stylesXml);
  zip.file('xl/theme/theme1.xml', themeXml);
  zip.file('xl/worksheets/sheet1.xml', calc.xml(nCharts ? 'rId1' : undefined));
  zip.file('xl/worksheets/sheet2.xml', padrao);
  zip.file('xl/worksheets/sheet3.xml', det);
  if (nCharts) {
    zip.file('xl/worksheets/_rels/sheet1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>`);
    zip.file('xl/drawings/drawing1.xml', drawingXml(calc.charts));
    zip.file('xl/drawings/_rels/drawing1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${calc.charts.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${i + 1}.xml"/>`).join('')}</Relationships>`);
    calc.charts.forEach((ch, i) => zip.file(`xl/charts/chart${i + 1}.xml`, chartXml(calcName, ch)));
  }
  return zip;
}

export async function buildCapacidadeXlsx(inp: CapacidadeExportInput): Promise<Blob> {
  return buildCapacidadeZip(inp).generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', compression: 'DEFLATE' });
}

export async function downloadCapacidadeXlsx(inp: CapacidadeExportInput, filename?: string) {
  const blob = await buildCapacidadeXlsx(inp);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `Capacidade_${(inp.icao || 'AD').toUpperCase()}_${inp.radarNm}NM_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
