import * as XLSX from 'xlsx';
import {
  ColetaRow,
  WakeCategory,
  WakeMix,
  RunwayParam,
  RunwayCalculationResult,
  SystemPistasResult,
  ObrasReductionResult,
  WAKE_ORDER
} from './metodologia';

export interface Assinante {
  nome: string;
  cargo: string;
}

export interface SecaoCustomizada {
  id: string;
  titulo: string;
  conteudo: string;
  imagemUrl?: string;
  imagemLegenda?: string;
}

export interface ParecerMetadata {
  numero: string;
  data: string;
  emitente: string;
  solicitante: string;
  icao: string;
  nomeAeroporto: string;
  sistemaPistas: string;
  assunto?: string;
  periodoAnalise: string;
  elaboradores: Assinante[];
  elaboradoPorNome?: string;
  elaboradoPorCargo?: string;
  revisadoPorNome: string;
  revisadoPorCargo: string;
  aprovadoPorNome: string;
  aprovadoPorCargo: string;
  documentacaoAnalisada: string[];
  acoesRecomendadas: string[];
  secoesCustomizadas: SecaoCustomizada[];
}

export const DEFAULT_PARECER_METADATA: ParecerMetadata = {
  numero: 'XX\\DO-SEST\\2026',
  data: new Date().toLocaleDateString('pt-BR'),
  emitente: 'Subdivisão Estratégica',
  solicitante: 'CGNA',
  icao: '',
  nomeAeroporto: '',
  sistemaPistas: '',
  periodoAnalise: 'Período de coleta operacional recente',
  elaboradores: [
    {
      nome: 'Robson Costa Cassemiro',
      cargo: '1S QSS BCT - Encarregado da Seção de Capacidade ATC'
    }
  ],
  elaboradoPorNome: 'Robson Costa Cassemiro',
  elaboradoPorCargo: '1S QSS BCT - Encarregado da Seção de Capacidade ATC',
  revisadoPorNome: 'Bruno Furtado Sá',
  revisadoPorCargo: '1T Esp Aer CTA - Chefe da Seção de Capacidade ATC',
  aprovadoPorNome: 'Eliseu Cavalcanti de Albuquerque',
  aprovadoPorCargo: 'Cap Esp CTA - Chefe da Subdivisão Estratégica',
  documentacaoAnalisada: [
    'Anuário Estatístico de Tráfego Aéreo do Departamento de Controle do Espaço Aéreo;',
    'Informações Aeronáuticas do portal AISWEB (aisweb.decea.mil.br);',
    'Modelo Operacional e Cartas de Acordo Operacional do aeródromo;',
    'Manual do Comando da Aeronáutica – MCA 100-26 (Capacidade ATC);',
    'Instrução do Comando da Aeronáutica – ICA 100-37 (Serviços de Tráfego Aéreo); e',
    'Portaria DECEA/DNOR1 Nº 1.788, de 18 de junho de 2025.'
  ],
  acoesRecomendadas: [
    'Avaliar a possibilidade de otimização das pistas de táxi para minimizar a necessidade de backtrack.',
    'Recomendar às empresas aéreas que iniciem o backtrack após o pouso na primeira área de giro disponível, visando à redução do TOPP.',
    'Manter o monitoramento contínuo da demanda de tráfego aéreo pelo CGNA para aplicação de medidas ATFM preventivas.'
  ],
  secoesCustomizadas: []
};

/**
 * Exporta a planilha completa do estudo para XLSX com todas as abas oficiais
 */
/**
 * Exporta a planilha completa do estudo para XLSX com todas as abas oficiais
 * na ordem exata solicitada:
 * 1. DADOS COLETADOS
 * 2. MIX E PU
 * 3. DADOS DE PISTA
 * 4. CÁLCULO POR CABECEIRA
 * 5. ALFA/BETA E SISTEMA
 * 6. REDUÇÃO OBRAS
 * 7. RESUMO
 */
export function exportMetodologiaToXlsx(
  icao: string,
  nomeAeroporto: string,
  mix: WakeMix,
  runwaysCalculations: RunwayCalculationResult[],
  systemResult: SystemPistasResult,
  coletas: ColetaRow[],
  obrasResult?: ObrasReductionResult
) {
  const wb = XLSX.utils.book_new();

  // 1. ABA DADOS COLETADOS
  const coletasHeader = [
    ['CGNA - DADOS DE COLETAS OPERACIONAIS'],
    [`AERÓDROMO: ${icao} - ${nomeAeroporto}`],
    ['DATA DA EXPORTAÇÃO:', new Date().toLocaleString('pt-BR')],
    [],
    ['#', 'Matrícula', 'Tipo', 'Esteira', 'Pista', 'TWY', 'TOPP (s)', 'FAF2 (s)', 'FAF1 (s)', 'FAF (s)', 'TOPD (s)', 'Ingresso (s)', 'Corrida (s)', 'Regra', 'Observação', 'Data']
  ];
  const coletasRows = coletas.map((c, i) => [
    i + 1,
    c.matricula,
    c.tipo,
    c.esteira,
    c.runway,
    c.twy || '',
    c.toppSec !== undefined ? c.toppSec : '',
    c.faf2Sec !== undefined ? c.faf2Sec : '',
    c.faf1Sec !== undefined ? c.faf1Sec : '',
    c.fafSec !== undefined ? c.fafSec : (c.omThrSec !== undefined ? c.omThrSec : ''),
    c.topdSec !== undefined ? c.topdSec : '',
    c.ingressoSec !== undefined ? c.ingressoSec : '',
    c.corridaSec !== undefined ? c.corridaSec : '',
    c.regra || 'IFR',
    c.observacao || '',
    c.data || ''
  ]);
  const wsColetas = XLSX.utils.aoa_to_sheet([...coletasHeader, ...coletasRows]);
  XLSX.utils.book_append_sheet(wb, wsColetas, 'DADOS COLETADOS');

  // 2. ABA MIX E PU
  const mixPuData = [
    ['MIX DE AERONAVES POR ESTEIRA DE TURBULÊNCIA'],
    ['Esteira', 'Categoria OACI', 'Percentual do Mix'],
    ['SUPER', 'A', (mix.super * 100).toFixed(2) + '%'],
    ['PESADA (H)', 'B / C', (mix.h * 100).toFixed(2) + '%'],
    ['MÉDIA (M)', 'D', (mix.m * 100).toFixed(2) + '%'],
    ['LEVE (L)', 'E', (mix.l * 100).toFixed(2) + '%'],
    ['TOTAL', '', '100.00%'],
    [],
    ['PERCENTUAL DE UTILIZAÇÃO DAS PISTAS (PU)'],
    ['Pista / Cabeceira', 'Percentual de Utilização (PU)'],
    ...runwaysCalculations.map(r => [r.runwayName, (r.pu * 100).toFixed(2) + '%'])
  ];
  const wsMixPu = XLSX.utils.aoa_to_sheet(mixPuData);
  XLSX.utils.book_append_sheet(wb, wsMixPu, 'MIX E PU');

  // 3. ABA DADOS DE PISTA (Sem buffers obsoletos; com Fator K, C e parâmetros operacionais)
  const dadosPistasData: any[][] = [
    ['PARÂMETROS OPERACIONAIS DAS PISTAS (MCA 100-26)'],
    []
  ];
  runwaysCalculations.forEach(r => {
    dadosPistasData.push([`DADOS DA ${r.runwayName.toUpperCase()}`]);
    dadosPistasData.push(['Esteira', 'Mix (%)', 'Vel. Aproximação (kt)', 'Fator K (NM)', 'C (NM)', 'Vm Ponderada (kt)']);
    WAKE_ORDER.forEach(w => {
      const mixPct =
        w === 'SUPER' ? mix.super :
        w === 'H' ? mix.h :
        w === 'M' ? mix.m : mix.l;
      dadosPistasData.push([
        w,
        (mixPct * 100).toFixed(2) + '%',
        // Velocidade
        '',
        r.fatorK[w].toFixed(2),
        r.cNm,
        r.velMediaPonderadaKt.toFixed(1)
      ]);
    });
    dadosPistasData.push([]);
  });
  const wsDadosPistas = XLSX.utils.aoa_to_sheet(dadosPistasData);
  XLSX.utils.book_append_sheet(wb, wsDadosPistas, 'DADOS DE PISTA');

  // 4. ABA CÁLCULO POR CABECEIRA (Matrizes Sij, Tij, Pij e Totais de Alfa e Beta)
  const calculosRwyData: any[][] = [
    ['CÁLCULOS POR CABECEIRA - SEPARAÇÃO E CAPACIDADE EXCLUSIVA (MCA 100-26)'],
    []
  ];
  runwaysCalculations.forEach(r => {
    calculosRwyData.push([`=== CÁLCULOS DA ${r.runwayName.toUpperCase()} ===`]);
    calculosRwyData.push([]);
    
    // Alfa (Pousos)
    calculosRwyData.push([`CÁLCULO DO α (POUSOS) - ${r.runwayName}`]);
    calculosRwyData.push(['Sij (Milhas Náuticas)', ...WAKE_ORDER]);
    WAKE_ORDER.forEach((w, i) => {
      calculosRwyData.push([w, ...r.sij[i].map(v => v.toFixed(0))]);
    });
    calculosRwyData.push([]);
    calculosRwyData.push(['Tij ARR (segundos)', ...WAKE_ORDER]);
    WAKE_ORDER.forEach((w, i) => {
      calculosRwyData.push([w, ...r.tijArr[i].map(v => v.toFixed(0))]);
    });
    calculosRwyData.push([]);
    calculosRwyData.push(['Pij (Probabilidade)', ...WAKE_ORDER]);
    WAKE_ORDER.forEach((w, i) => {
      calculosRwyData.push([w, ...r.pij[i].map(v => (v * 100).toFixed(1) + '%')]);
    });
    calculosRwyData.push(['Alfa (segundos)', r.alphaSec.toFixed(2), 'Alfa (minutos)', r.alphaMin.toFixed(2), 'Capacidade Exclusiva ARR (A)', r.capArrHora]);
    calculosRwyData.push([]);

    // Beta (Decolagens)
    calculosRwyData.push([`CÁLCULO DO β (DECOLAGENS) - ${r.runwayName}`]);
    calculosRwyData.push(['Tij DEP (segundos)', ...WAKE_ORDER]);
    WAKE_ORDER.forEach((w, i) => {
      calculosRwyData.push([w, ...r.tijDep[i].map(v => v.toFixed(0))]);
    });
    calculosRwyData.push(['Beta (segundos)', r.betaSec.toFixed(2), 'Beta (minutos)', r.betaMin.toFixed(2), 'Capacidade Exclusiva DEP (D)', r.capDepHora]);
    calculosRwyData.push([]);
  });
  const wsCalculosRwy = XLSX.utils.aoa_to_sheet(calculosRwyData);
  XLSX.utils.book_append_sheet(wb, wsCalculosRwy, 'CÁLCULO POR CABECEIRA');

  // 5. ABA ALFA/BETA E SISTEMA (Fator K, Sijb, Sb, Buffer b, Sistema e Pares Ordenados)
  const sistemaData: any[][] = [
    ['ALFA/BETA E SISTEMA DE PISTAS - BUFFER 2A1D E CAPACIDADE BALANCEADA'],
    []
  ];
  runwaysCalculations.forEach(r => {
    sistemaData.push([`CÁLCULOS 2A1D DA ${r.runwayName.toUpperCase()}`]);
    sistemaData.push(['KH (NM)', r.fatorK.H.toFixed(2), 'KM (NM)', r.fatorK.M.toFixed(2), 'KL (NM)', r.fatorK.L.toFixed(2), 'Vm (kt)', r.velMediaPonderadaKt.toFixed(1)]);
    sistemaData.push(['Matriz Sijb (Milhas)', ...WAKE_ORDER]);
    WAKE_ORDER.forEach((w, i) => {
      sistemaData.push([w, ...r.sijb[i].map(v => v.toFixed(2))]);
    });
    sistemaData.push(['Sb (NM)', r.sbNm.toFixed(2), 'Sb Min (min)', r.sbMin.toFixed(2), 'Buffer b (min)', r.bMin.toFixed(2), 'Cap. Pousos 2A1D', r.capMistaPousos]);
    sistemaData.push([]);
  });

  // Tabela Global do Sistema
  sistemaData.push(['=== CAPACIDADE DO SISTEMA DE PISTAS ===']);
  sistemaData.push(['Cabeceira', 'alfa/beta (min)', 'PU', 'Buffer b (min)']);
  runwaysCalculations.forEach(r => {
    sistemaData.push([r.runwayName, Math.max(r.alphaMin, r.betaMin).toFixed(2), (r.pu * 100).toFixed(1) + '%', r.bMin.toFixed(2)]);
  });
  sistemaData.push(['MÉDIA PONDERADA SISTEMA', systemResult.alfabetaGlobalMin.toFixed(2), '100%', systemResult.bufferGlobalMin.toFixed(2)]);
  sistemaData.push([]);
  sistemaData.push(['Indicador', 'Valor', 'Unidade', 'Observação']);
  sistemaData.push(['Alfa/Beta Global', systemResult.alfabetaGlobalMin.toFixed(2), 'minutos', `${systemResult.alfabetaGlobalSec.toFixed(1)} segundos`]);
  sistemaData.push(['Buffer 2A1D Global', systemResult.bufferGlobalMin.toFixed(2), 'minutos', `${systemResult.bufferGlobalSec.toFixed(1)} segundos`]);
  sistemaData.push(['Pousos Balanceados (A)', systemResult.capBalanceadaArr, 'pousos/hora', 'A = round(60 / (alfabeta + b))']);
  sistemaData.push(['Decolagens Balanceadas (D)', systemResult.capBalanceadaDep, 'dep/hora', 'D = round((60 - A*b) / alfabeta)']);
  sistemaData.push(['Capacidade do Sistema (CSP 100%)', systemResult.cspBalanceada, 'mov/hora', 'A + D']);
  sistemaData.push(['Capacidade ATFM (80%)', systemResult.csp80Percent.toFixed(1), 'mov/hora', '80% da CSP']);
  sistemaData.push([]);

  // Pares Ordenados
  sistemaData.push(['=== PARES ORDENADOS DA CAPACIDADE DINÂMICA (A, D) ===']);
  sistemaData.push(['Pousos / Hora (A)', 'Decolagens / Hora (D)', 'Capacidade Total (A+D)', 'Condição']);
  systemResult.paresOrdenados.forEach(p => {
    sistemaData.push([
      p.a,
      p.d,
      p.total,
      p.isBalanced ? 'CAPACIDADE BALANCEADA' : p.a >= p.d ? 'ARR >= DEP' : 'DEP > ARR'
    ]);
  });
  const wsSistema = XLSX.utils.aoa_to_sheet(sistemaData);
  XLSX.utils.book_append_sheet(wb, wsSistema, 'ALFA-BETA E SISTEMA');

  // 6. ABA REDUÇÃO OBRAS
  if (obrasResult) {
    const obrasData = [
      ['ESTUDO DE REDUÇÃO DE CAPACIDADE DEVIDO A OBRAS'],
      ['Nova Capacidade Balanceada', obrasResult.cspBalanceada, 'mov/hora'],
      ['Perda de Capacidade Total', `-${obrasResult.perdaCapacidadeTotal}`, 'mov/hora'],
      [],
      ['Pista', 'Desloc. ARR (m)', 'Acréscimo ARR (s)', 'α Original (s)', 'α com Obra (s)', 'Cap. ARR Original', 'Cap. ARR com Obra', 'Desloc. DEP (m)', 'Acréscimo DEP (s)', 'β Original (s)', 'β com Obra (s)', 'Cap. DEP Original', 'Cap. DEP com Obra'],
      ...obrasResult.runwaysReduzidas.map(r => [
        r.runwayName,
        r.distanciaArrMetros,
        r.tempoAdicionalArrSec.toFixed(1),
        r.alphaOriginalSec.toFixed(1),
        r.alphaReduzidoSec.toFixed(1),
        r.capArrOriginal,
        r.capArrReduzida,
        r.distanciaDepMetros,
        r.tempoAdicionalDepSec.toFixed(1),
        r.betaOriginalSec.toFixed(1),
        r.betaReduzidoSec.toFixed(1),
        r.capDepOriginal,
        r.capDepReduzida
      ])
    ];
    const wsObras = XLSX.utils.aoa_to_sheet(obrasData);
    XLSX.utils.book_append_sheet(wb, wsObras, 'REDUÇÃO OBRAS');
  }

  // 7. ABA RESUMO (Geral)
  const resumoData = [
    ['CGNA - CENTRO DE GERENCIAMENTO DA NAVEGAÇÃO AÉREA'],
    ['ESTUDO DE CAPACIDADE DE PISTA (MCA 100-26)'],
    [`AERÓDROMO: ${icao} - ${nomeAeroporto}`],
    ['DATA DA EXPORTAÇÃO:', new Date().toLocaleString('pt-BR')],
    [],
    ['=== RESUMO DA CAPACIDADE DO SISTEMA DE PISTAS ==='],
    ['Indicador', 'Valor', 'Unidade', 'Observação'],
    ['Alfa/Beta Ponderado (alfabeta)', systemResult.alfabetaGlobalSec.toFixed(2), 'segundos', `${systemResult.alfabetaGlobalMin.toFixed(2)} minutos`],
    ['Buffer 2A1D Ponderado (b)', systemResult.bufferGlobalSec.toFixed(2), 'segundos', `${systemResult.bufferGlobalMin.toFixed(2)} minutos`],
    ['Capacidade Balanceada de Pousos (A)', systemResult.capBalanceadaArr, 'pousos/hora', 'A = D no ponto balanceado'],
    ['Capacidade Balanceada de Decolagens (D)', systemResult.capBalanceadaDep, 'dep/hora', 'A = D no ponto balanceado'],
    ['Capacidade do Sistema de Pistas (CSP 100%)', systemResult.cspBalanceada, 'mov/hora', 'A + D'],
    ['Capacidade de Planejamento ATFM (80%)', systemResult.csp80Percent.toFixed(1), 'mov/hora', '80% da CSP declarada'],
    [],
    ['=== RESUMO POR CABECEIRA ==='],
    ['Pista', 'Utilização (PU)', 'α (s)', 'α (min)', 'β (s)', 'β (min)', 'Buffer b (s)', 'Buffer b (min)', 'Cap. ARR Exclusiva', 'Cap. DEP Exclusiva', 'Cap. 2A1D (Pousos)'],
    ...runwaysCalculations.map(r => [
      r.runwayName,
      (r.pu * 100).toFixed(1) + '%',
      r.alphaSec.toFixed(2),
      r.alphaMin.toFixed(2),
      r.betaSec.toFixed(2),
      r.betaMin.toFixed(2),
      r.bSec.toFixed(2),
      r.bMin.toFixed(2),
      r.capArrHora,
      r.capDepHora,
      r.capMistaPousos
    ])
  ];
  const wsResumo = XLSX.utils.aoa_to_sheet(resumoData);
  XLSX.utils.book_append_sheet(wb, wsResumo, 'RESUMO');

  // Gera e salva o arquivo
  const filename = `Estudo_Capacidade_Pista_${icao}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Lê uma planilha (.xlsx, .xls, .csv) de coletas de dados e retorna os registros e pistas detectadas
 */
export async function parseColetasFile(file: File): Promise<{
  rows: ColetaRow[];
  detectedIcao?: string;
  detectedRwys: string[];
  detectedFafs: Array<'FAF' | 'FAF1' | 'FAF2'>;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array', raw: true, cellDates: false });

        // Procura a aba de coletas prioritária
        let sheetName = wb.SheetNames.find(s =>
          s.toUpperCase().includes('COLETA') ||
          s.toUpperCase().includes('DADOS') ||
          s.toUpperCase().includes('ARR') ||
          s.toUpperCase().includes('DEP')
        ) || wb.SheetNames[0];

        const ws = wb.Sheets[sheetName];
        const rawJson: any[] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });

        let headerRowIndex = -1;
        let colMap: Record<string, number> = {};

        // Varre as primeiras 25 linhas para encontrar a linha de cabeçalho
        for (let r = 0; r < Math.min(rawJson.length, 25); r++) {
          const row = rawJson[r].map((c: any) => String(c).toUpperCase().trim());
          const hasMatricula = row.some((c: string) =>
            c.includes('MATR') || c.includes('CALLSIGN') || c === 'ACFT' || c === 'REGMARK' || c === 'INDICATIVO'
          );
          const hasTipo = row.some((c: string) =>
            c.includes('TIPO') || c.includes('TYPE') || c.includes('MODELO') || c === 'ACTYPE'
          );

          if (hasMatricula && hasTipo) {
            headerRowIndex = r;
            row.forEach((colName: string, idx: number) => {
              const c = colName.toUpperCase().replace(/\s+/g, ' ').trim();
              if (colMap.matricula === undefined && (c.includes('MATR') || c.includes('CALLSIGN') || c === 'ACFT' || c === 'REGMARK' || c === 'INDICATIVO')) colMap.matricula = idx;
              else if (c === 'ACTYPE' || c === 'AC_TYPE' || c === 'TIPO' || c === 'TYPE' || c === 'MODELO' || (c.includes('TIPO') && !c.includes('VOO') && !c.includes('OPERA'))) colMap.tipo = idx;
              else if (c.includes('ESTEIRA') || c.includes('WAKE') || c.includes('TURBUL') || c === 'CAT' || c === 'WAKETURB') colMap.esteira = idx;
              else if (c.includes('PISTA') || c.includes('RWY') || c.includes('CABECEIRA')) colMap.runway = idx;
              else if (c.includes('TAXIWAY') || c.includes('TWY') || c.includes('TAXI') || c.includes('SAIDA')) colMap.twy = idx;
              else if (c === 'TOPP' || c === 'P_LIVRE' || (c.includes('ARR') && c.includes('TEMPO')) || (c.includes('TEMPO') && !c.includes('DEP') && !c.includes('TOTAL') && !c.includes('FINAL'))) colMap.topp = idx;
              else if (c === 'TOPD' || c.includes('TOTAL') || (c.includes('DEP') && c.includes('TEMPO'))) colMap.topd = idx;
              else if (c.includes('INGRESSO')) colMap.ingresso = idx;
              else if (c.includes('CORRIDA')) colMap.corrida = idx;
              else if (c === 'CALCULO' || c === 'CÁLCULO' || c === 'INCLUIR' || c === 'NO CALCULO' || c === 'NO CÁLCULO') colMap.calculo = idx;
              else if (c.startsWith('MOTIVO')) colMap.motivo = idx;
              else if (c === 'EVENTO' || c === 'OPERAÇÃO' || c === 'OPERACAO') colMap.evento = idx;
              else if (c === 'TFINAL8') { /* sem uso */ }
              else if (c === 'TFINAL7' || c === 'FAF2' || c.includes('FAF 2') || c.includes('FAF2')) colMap.faf2 = idx;
              else if (c === 'TFINAL6' || c === 'FAF1' || c.includes('FAF 1') || c.includes('FAF1')) colMap.faf1 = idx;
              else if (c === 'TFINAL' || c === 'FAF' || c.includes('OM/THR') || c.includes('OM_THR') || c.includes('OM') || c.includes('THR') || c.includes('TFINAL')) {
                if (colMap.omThr === undefined) colMap.omThr = idx;
                if (colMap.faf === undefined) colMap.faf = idx;
              }
              else if (c === 'EOBT' || c === 'DOBT' || c === 'ATOT' || c.includes('EOBT')) colMap.eobt = idx;
              else if (c === 'ELDT' || c === 'DLDT' || c === 'ALDT' || c.includes('ELDT')) colMap.eldt = idx;
              else if (c === 'ADEP' || c.includes('ORIGEM')) colMap.adep = idx;
              else if (c === 'ADES' || c.includes('DESTINO')) colMap.ades = idx;
              else if (c === 'DATA' || c === 'DATE' || c.includes('PERIODO')) colMap.data = idx;
              else if (c === 'REGRA' || c === 'MET' || c.includes('FLIGHT RULE')) colMap.regra = idx;
              else if (c.includes('OBS') || c.includes('REMARKS') || c.includes('CIA AEREA')) colMap.observacao = idx;
            });
            break;
          }
        }

        const extractDateStr = (val: any): string | undefined => {
          if (val === undefined || val === null || val === '') return undefined;
          if (typeof val === 'number') {
            if (val > 35000 && val < 65000) {
              const date = new Date(Math.round((val - 25569) * 86400 * 1000));
              const day = String(date.getUTCDate()).padStart(2, '0');
              const month = String(date.getUTCMonth() + 1).padStart(2, '0');
              const year = date.getUTCFullYear();
              return `${day}/${month}/${year}`;
            }
          }
          const s = String(val).trim();
          if (!s) return undefined;
          const m1 = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
          if (m1) {
            const day = m1[1].padStart(2, '0');
            const month = m1[2].padStart(2, '0');
            let year = m1[3];
            if (year.length === 2) year = `20${year}`;
            return `${day}/${month}/${year}`;
          }
          const m2 = s.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
          if (m2) {
            return `${m2[3].padStart(2, '0')}/${m2[2].padStart(2, '0')}/${m2[1]}`;
          }
          return undefined;
        };

        const rows: ColetaRow[] = [];
        const rwySet = new Set<string>();
        const icaoCounts: Record<string, number> = {};

        const startR = headerRowIndex !== -1 ? headerRowIndex + 1 : 1;
        for (let r = startR; r < rawJson.length; r++) {
          const row = rawJson[r];
          if (!row || row.length === 0) continue;

          const matricula = String(row[colMap.matricula !== undefined ? colMap.matricula : 0] || '').trim();
          if (!matricula || matricula.toUpperCase() === 'TOTAL') continue;

          const tipo = String(row[colMap.tipo !== undefined ? colMap.tipo : 1] || 'A320').trim();
          let esteiraRaw = String(row[colMap.esteira !== undefined ? colMap.esteira : 2] || 'M').trim().toUpperCase();

          let esteira: WakeCategory = 'M';
          if (esteiraRaw === 'SUPER' || esteiraRaw === 'S' || esteiraRaw === 'A') esteira = 'SUPER';
          else if (esteiraRaw === 'H' || esteiraRaw === 'HEAVY' || esteiraRaw === 'B' || esteiraRaw === 'C') esteira = 'H';
          else if (esteiraRaw === 'L' || esteiraRaw === 'LIGHT' || esteiraRaw === 'E') esteira = 'L';
          else esteira = 'M';

          const runwayRaw = String(row[colMap.runway !== undefined ? colMap.runway : 3] || '').trim().toUpperCase();
          const runway = runwayRaw.replace(/^RWY\s*/i, '');
          if (runway) rwySet.add(runway);

          const twy = colMap.twy !== undefined ? String(row[colMap.twy] || '').trim() : undefined;

          const parseNum = (val: any) => {
            if (val === undefined || val === null || val === '') return undefined;
            const n = parseFloat(String(val).replace(',', '.'));
            return isNaN(n) ? undefined : n;
          };

          const toppSec = colMap.topp !== undefined ? parseNum(row[colMap.topp]) : undefined;
          const faf2Sec = colMap.faf2 !== undefined ? parseNum(row[colMap.faf2]) : undefined;
          const faf1Sec = colMap.faf1 !== undefined ? parseNum(row[colMap.faf1]) : undefined;
          const fafSec = colMap.faf !== undefined ? parseNum(row[colMap.faf]) : undefined;
          const rawOmThr = colMap.omThr !== undefined ? parseNum(row[colMap.omThr]) : undefined;
          const omThrSec = rawOmThr !== undefined ? rawOmThr : (fafSec ?? faf1Sec ?? faf2Sec);

          const topdSec = colMap.topd !== undefined ? parseNum(row[colMap.topd]) : undefined;
          const ingressoSec = colMap.ingresso !== undefined ? parseNum(row[colMap.ingresso]) : undefined;
          const corridaSec = colMap.corrida !== undefined ? parseNum(row[colMap.corrida]) : undefined;

          const observacao = colMap.observacao !== undefined ? String(row[colMap.observacao] || '').trim() : '';
          const regra = colMap.regra !== undefined && String(row[colMap.regra]).toUpperCase().includes('VFR') ? 'VFR' : 'IFR';

          const eobtVal = colMap.eobt !== undefined ? row[colMap.eobt] : undefined;
          const eldtVal = colMap.eldt !== undefined ? row[colMap.eldt] : undefined;
          const dataVal = colMap.data !== undefined ? row[colMap.data] : undefined;

          const dataStr =
            extractDateStr(dataVal) ||
            extractDateStr(eldtVal) ||
            extractDateStr(eobtVal) ||
            '';

          // Rastreia aeródromo pelos campos ADEP e ADES
          if (colMap.adep !== undefined) {
            const adepStr = String(row[colMap.adep] || '').trim().toUpperCase();
            if (/^SB[A-Z]{2}$/.test(adepStr)) icaoCounts[adepStr] = (icaoCounts[adepStr] || 0) + 1;
          }
          if (colMap.ades !== undefined) {
            const adesStr = String(row[colMap.ades] || '').trim().toUpperCase();
            if (/^SB[A-Z]{2}$/.test(adesStr)) icaoCounts[adesStr] = (icaoCounts[adesStr] || 0) + 1;
          }

          const calcRaw = colMap.calculo !== undefined ? String(row[colMap.calculo] ?? '').trim().toUpperCase() : '';
          const excluido = ['N', 'NAO', 'NÃO', 'NO', '0', 'FALSE', 'EXCLUIDO', 'EXCLUÍDO'].includes(calcRaw);
          const motivoExclusao = colMap.motivo !== undefined ? String(row[colMap.motivo] ?? '').trim() : '';
          const eventoRaw = colMap.evento !== undefined ? String(row[colMap.evento] ?? '').trim().toUpperCase() : '';
          const evento: 'ARR' | 'DEP' | undefined =
            eventoRaw.startsWith('ARR') || eventoRaw.startsWith('POUSO') ? 'ARR'
              : eventoRaw.startsWith('DEP') || eventoRaw.startsWith('DECOL') ? 'DEP'
                : (toppSec !== undefined || omThrSec !== undefined) ? 'ARR'
                  : (topdSec !== undefined || ingressoSec !== undefined) ? 'DEP' : undefined;

          rows.push({
            id: `imp-${r}-${Date.now()}`,
            evento,
            adep: colMap.adep !== undefined ? String(row[colMap.adep] || '').trim().toUpperCase() : undefined,
            ades: colMap.ades !== undefined ? String(row[colMap.ades] || '').trim().toUpperCase() : undefined,
            excluido,
            motivoExclusao: motivoExclusao || undefined,
            matricula,
            tipo,
            esteira,
            runway: runway || '',
            twy,
            toppSec,
            omThrSec,
            fafSec,
            faf1Sec,
            faf2Sec,
            topdSec,
            ingressoSec,
            corridaSec,
            observacao,
            regra,
            data: dataStr,
            eobt: eobtVal ? String(eobtVal) : undefined,
            eldt: eldtVal ? String(eldtVal) : undefined
          });
        }

        // Determina o ICAO mais prevalente (ou busca regex nas linhas iniciais)
        let detectedIcao: string | undefined;
        let maxCount = 0;
        for (const [code, count] of Object.entries(icaoCounts)) {
          if (count > maxCount) {
            maxCount = count;
            detectedIcao = code;
          }
        }
        if (!detectedIcao) {
          for (let r = 0; r < Math.min(rawJson.length, 10); r++) {
            const rowText = rawJson[r].join(' ').toUpperCase();
            const match = rowText.match(/SB[A-Z]{2}/);
            if (match) {
              detectedIcao = match[0];
              break;
            }
          }
        }

        // FAFs detectados com dados
        const detectedFafs: Array<'FAF' | 'FAF1' | 'FAF2'> = [];
        if (rows.some(r => r.fafSec !== undefined || r.omThrSec !== undefined)) detectedFafs.push('FAF');
        if (rows.some(r => r.faf1Sec !== undefined)) detectedFafs.push('FAF1');
        if (rows.some(r => r.faf2Sec !== undefined)) detectedFafs.push('FAF2');

        resolve({
          rows,
          detectedIcao,
          detectedRwys: Array.from(rwySet),
          detectedFafs
        });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}
