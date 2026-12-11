import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  RotateCcw,
  Sliders,
  Plane,
  Layers,
  Activity,
  Maximize2,
  Minimize2,
  Table as TableIcon,
  HelpCircle,
  FileSpreadsheet,
  BarChart3,
  TrendingUp,
  Cpu,
  Construction,
  Filter,
  Eye,
  AlertTriangle,
  Info,
  ArrowRight,
  ShieldAlert,
  CheckSquare,
  Square,
  Upload,
  Download,
  FileText,
  Settings,
  Plus,
  Trash2,
  Printer,
  Sparkles,
  ArrowRightLeft,
  MapPin,
  Save,
  RefreshCcw,
  ArrowUp,
  ArrowDown,
  ArrowUpDown
} from 'lucide-react';
import { Flight } from '../types';
import { calcTopdSec, calcIngressoSec, calcCorridaSec } from '../lib/tempos';
import { db, auth } from '../lib/firebase';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import {
  WakeCategory,
  WakeMix,
  RunwayParam,
  RunwayCalculationResult,
  ColetaRow,
  WAKE_ORDER,
  DEFAULT_SIJ,
  DEFAULT_TIJ_DEP,
  getAdFullName,
  calculateRunway,
  roundHalfUp,
  calculateSystemPistas,
  calculateObrasReduction,
  BACKTRACK_PADRAO_SEC,
  calculateSistemaCompleto,
  buildSij,
  defaultPistaId,
  ModoSistema,
  RadarSeparationNm,
  ObrasReductionConfig,
  RunwayObraDisplacement,
  RunwayOverrides,
  SystemOverrides
} from '../lib/metodologia';
import { parseColetasFile } from '../lib/metodologiaExport';
import { downloadCapacidadeXlsx, AmostrasCabeceira, Amostra, ColetaExport } from '../lib/capacidadeXlsx';
import { ParecerTecnicoModal } from './ParecerTecnicoModal';
import { MetodologiaHelpCard } from './MetodologiaHelpCard';

type ColetaSortKey =
  | 'matricula' | 'tipo' | 'esteira' | 'runway' | 'twy'
  | 'topp' | 'faf2' | 'faf1' | 'faf' | 'topd'
  | 'regra' | 'situacao' | 'observacao' | 'data';

/** Título de coluna clicável: crescente → decrescente → ordem original. */
function SortableTh({ label, col, sortCol, sortDir, onSort, className = '', right = false }: {
  label: React.ReactNode;
  col: ColetaSortKey;
  sortCol: ColetaSortKey | null;
  sortDir: 'asc' | 'desc';
  onSort: (c: ColetaSortKey) => void;
  className?: string;
  right?: boolean;
}) {
  const active = sortCol === col;
  const Icon = !active ? ArrowUpDown : sortDir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th
      className={`${className} p-0`}
      aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(col)}
        title={!active ? 'Ordenar crescente' : sortDir === 'asc' ? 'Ordenar decrescente' : 'Voltar à ordem original'}
        className={`w-full flex items-center gap-1 py-2.5 px-3  whitespace-nowrap hover:bg-primary/10 transition-colors cursor-pointer select-none ${right ? 'justify-end' : 'justify-start'} ${active ? 'text-primary font-bold' : ''}`}
      >
        <span>{label}</span>
        <Icon size={11} className={active ? 'opacity-100' : 'opacity-40'} />
      </button>
    </th>
  );
}

interface MetodologiaModalProps {
  onClose: () => void;
  flights?: Flight[];
  /** Persiste alterações no voo (Firebase). Usado para gravar o estado incluído/excluído do cálculo. */
  onUpdateFlight?: (id: string, field: string | Partial<Flight>, value?: any) => void;
  currentAd?: string;
  rwys?: string[];
  fafs?: string[];
}

type TabType = 'COLETAS' | 'MIX_PU' | 'PISTAS' | 'CALCULOS_RWY' | 'SISTEMA_PARES' | 'OBRAS' | 'RESUMO';

function convertFlightToColeta(f: Flight): ColetaRow {
  const isArr = f.type === 'ARR';
  const isDep = f.type === 'DEP';

  let esteira: WakeCategory = 'M';
  const w = (f.wakeTurbulence || '').toUpperCase().trim();
  if (w === 'SUPER' || w === 'S' || w === 'J') esteira = 'SUPER';
  else if (w === 'H' || w === 'HEAVY') esteira = 'H';
  else if (w === 'L' || w === 'LIGHT') esteira = 'L';
  else esteira = 'M';

  const runway = (f.runway || '').trim().toUpperCase().replace(/^RWY\s*/i, '');
  const twy = isDep ? (f.taxiwayIn || f.taxiway) : (f.taxiwayOut || f.taxiway);

  let toppSec: number | undefined;
  let fafSec: number | undefined;
  let faf1Sec: number | undefined;
  let faf2Sec: number | undefined;
  let omThrSec: number | undefined;

  if (isArr) {
    if (f.thrTime && f.pLivreTime && f.pLivreTime > f.thrTime) {
      toppSec = Math.round((f.pLivreTime - f.thrTime) / 1000);
    }
    if (f.fafTime && f.thrTime && f.thrTime > f.fafTime) {
      fafSec = Math.round((f.thrTime - f.fafTime) / 1000);
    }
    if (f.faf1Time && f.thrTime && f.thrTime > f.faf1Time) {
      faf1Sec = Math.round((f.thrTime - f.faf1Time) / 1000);
    }
    if (f.faf2Time && f.thrTime && f.thrTime > f.faf2Time) {
      faf2Sec = Math.round((f.thrTime - f.faf2Time) / 1000);
    }
    omThrSec = fafSec ?? faf1Sec ?? faf2Sec;
  }

  let ingressoSec: number | undefined;
  let corridaSec: number | undefined;
  let topdSec: number | undefined;

  if (isDep) {
    // TOPD = corrida − início; ingresso e corrida são as parciais. Reação/autorização não entram.
    ingressoSec = calcIngressoSec(f, Math.round);
    corridaSec = calcCorridaSec(f, Math.round);
    topdSec = calcTopdSec(f, Math.round);
  }

  return {
    id: f.id || `flt-${Date.now()}-${Math.random()}`,
    matricula: f.callsign || 'N/A',
    tipo: f.aircraft || 'A320',
    esteira,
    runway,
    twy,
    toppSec,
    omThrSec,
    fafSec,
    faf1Sec,
    faf2Sec,
    topdSec,
    ingressoSec,
    corridaSec,
    observacao: f.observacao,
    regra: 'IFR',
    evento: isArr ? 'ARR' : isDep ? 'DEP' : undefined,
    adep: f.adep,
    ades: f.ades,
    eobt: isDep && f.inicioTime ? new Date(f.inicioTime).toLocaleString('pt-BR').slice(0, 17).replace(',', '') : undefined,
    eldt: isArr && f.pLivreTime ? new Date(f.pLivreTime).toLocaleString('pt-BR').slice(0, 17).replace(',', '') : undefined,
    data: (f.inicioTime || f.pLivreTime || f.createdAt) ? new Date((f.inicioTime || f.pLivreTime || f.createdAt)!).toLocaleDateString('pt-BR') : undefined,
    excluido: Boolean(f.excluidoCalculo),
    motivoExclusao: f.motivoExclusao
  };
}

function EmptyRunwayState({ onImport, onConfig }: { onImport: () => void; onConfig: () => void }) {
  return (
    <div className="p-12 text-center bg-surface-container border border-outline-variant rounded-xl space-y-4">
      <div className="w-14 h-14 mx-auto rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-800 dark:text-amber-400">
        <AlertTriangle size={28} />
      </div>
      <div>
        <h3 className="text-base font-bold text-on-surface">Nenhuma cabeceira configurada ou detectada</h3>
        <p className="text-xs text-on-surface-variant max-w-lg mx-auto mt-1 font-body-md">
          Não há pistas registradas neste estudo. Para realizar os cálculos da metodologia sem valores artificiais, importe uma planilha de coletas ou cadastre as cabeceiras reais do aeródromo.
        </p>
      </div>
      <div className="flex items-center justify-center gap-3 pt-2">
        <button
          onClick={onImport}
          className="px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-label-caps font-bold flex items-center gap-2 hover:opacity-90 shadow-sm cursor-pointer"
        >
          <Upload size={14} /> Importar Planilha de Coletas
        </button>
        <button
          onClick={onConfig}
          className="px-4 py-2 bg-surface-container-high border border-outline-variant text-on-surface rounded-lg text-xs font-label-caps font-bold flex items-center gap-2 hover:bg-surface-container-highest transition-colors cursor-pointer"
        >
          <Plus size={14} /> Cadastrar Cabeceiras
        </button>
      </div>
    </div>
  );
}

export function MetodologiaModal({
  onClose,
  flights = [],
  currentAd = '',
  rwys = [],
  fafs = [],
  onUpdateFlight
}: MetodologiaModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('COLETAS');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Coletas de dados locais (inicia a partir dos voos da sessão se existirem, ou vazia)
  const [coletas, setColetas] = useState<ColetaRow[]>(() => {
    if (flights && flights.length > 0) {
      return flights.map(convertFlightToColeta);
    }
    return [];
  });

  // Filtra apenas cabeceiras preenchidas e válidas (das props rwys ou detectadas dos voos)
  const initialValidRwys = useMemo(() => {
    const fromProps = (rwys || [])
      .map(r => (typeof r === 'string' ? r.trim().toUpperCase() : ''))
      .filter(r => r.length > 0);
    if (fromProps.length > 0) return fromProps;

    const fromFlights = new Set<string>();
    (flights || []).forEach(f => {
      const r = (f.runway || '').trim().toUpperCase().replace(/^RWY\s*/i, '');
      if (r) fromFlights.add(r);
    });
    return Array.from(fromFlights);
  }, [rwys, flights]);

  const [selectedRwyId, setSelectedRwyId] = useState<string>(() => {
    if (initialValidRwys.length > 0) {
      return initialValidRwys[0].replace(/^RWY\s*/i, '') || initialValidRwys[0];
    }
    return '';
  });

  // --- DADOS DO AERÓDROMO E CABECEIRAS (CUSTOMIZÁVEIS) ---
  const [icao, setIcao] = useState<string>(currentAd || '');
  const [nomeAeroporto, setNomeAeroporto] = useState<string>(
    currentAd ? getAdFullName(currentAd) : ''
  );
  const [sistemaPistas, setSistemaPistas] = useState<string>(() => {
    if (initialValidRwys.length >= 2) return initialValidRwys.join('/');
    if (initialValidRwys.length === 1) return initialValidRwys[0];
    return '';
  });

  // Lista dinâmica de pistas do estudo (apenas pistas reais detectadas; sem mock de Belém 07/25)
  const [studyRunways, setStudyRunways] = useState<RunwayParam[]>(() => {
    if (initialValidRwys.length > 0) {
      const puEach = 1 / initialValidRwys.length;
      return initialValidRwys.map(rwyName => {
        const cleanId = rwyName.replace(/^RWY\s*/i, '');
        return {
          id: cleanId,
          name: cleanId.startsWith('RWY') ? cleanId : `RWY ${cleanId}`,
          pu: puEach,
          cNm: 5,
          speedsArr: { SUPER: 0, H: 0, M: 0, L: 0 },
          speedsDep: { SUPER: 0, H: 0, M: 0, L: 0 },
          topp: { SUPER: 0, H: 0, M: 0, L: 0 },
          topd: { SUPER: 0, H: 0, M: 0, L: 0 }
        };
      });
    }
    return [];
  });

  // Modal para customizar aeródromo e cabeceiras
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [cfgTab, setCfgTab] = useState<'AD' | 'RWY' | 'FAF'>('AD');
  const [newRwyName, setNewRwyName] = useState('');
  const [newRwyPu, setNewRwyPu] = useState('');

  // Modal do Parecer Técnico Oficial
  const [showParecerModal, setShowParecerModal] = useState(false);

  // Ref do input de arquivo oculto para importação
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);

  // Fixo FAF selecionado como referência para C, TFINAL e velocidade de aproximação
  const [selectedFaf, setSelectedFaf] = useState<'FAF' | 'FAF1' | 'FAF2'>('FAF');

  // Mix baseline/padrão configurável no modal de aeródromo e pistas (zerado por padrão)
  const [configuredBaselineMix, setConfiguredBaselineMix] = useState<WakeMix>({
    super: 0,
    h: 0,
    m: 0,
    l: 0
  });

  // Configuração individual dos até 3 FAFs (distância C em NM e tempo de referência em segundos)
  const [fafConfigs, setFafConfigs] = useState<Record<'FAF' | 'FAF1' | 'FAF2', { distNm: number | ''; tempoSec: number | '' }>>(() => {
    const faf2Dist = fafs && fafs[0] ? parseFloat(fafs[0].replace(/[^0-9.]/g, '')) || '' : '';
    const faf1Dist = fafs && fafs[1] ? parseFloat(fafs[1].replace(/[^0-9.]/g, '')) || '' : '';
    const fafDist = fafs && fafs[2] ? parseFloat(fafs[2].replace(/[^0-9.]/g, '')) || 5.0 : 5.0;
    return {
      FAF2: { distNm: faf2Dist, tempoSec: '' },
      FAF1: { distNm: faf1Dist, tempoSec: '' },
      FAF: { distNm: fafDist, tempoSec: 130 }
    };
  });

  // Distância C efetiva do FAF selecionado (NM)
  const activeFafDistNm = useMemo(() => {
    const cfg = fafConfigs[selectedFaf];
    if (cfg && typeof cfg.distNm === 'number' && cfg.distNm > 0) {
      return cfg.distNm;
    }
    return 5.0;
  }, [fafConfigs, selectedFaf]);


  // --- FILTROS DE ESTUDO OPERACIONAL (Fechamento de Pista, TWY, Proibição de Esteira) ---
  const [filterActiveRwys, setFilterActiveRwys] = useState<Record<string, boolean>>({});
  const [filterActiveTwys, setFilterActiveTwys] = useState<Record<string, boolean>>({});
  const [filterActiveWakes, setFilterActiveWakes] = useState<Record<WakeCategory, boolean>>({
    SUPER: true,
    H: true,
    M: true,
    L: true
  });
  const [filterOpType, setFilterOpType] = useState<'ALL' | 'ARR' | 'DEP'>('ALL');
  const [searchFilter, setSearchFilter] = useState('');

  // Voos desmarcados (ignorados do cálculo). O estado vem do próprio registro (Flight.excluidoCalculo
  // ou coluna CALCULO da planilha importada) e é gravado de volta no voo quando alterado.
  const [ignoredColetaIds, setIgnoredColetaIds] = useState<Record<string, boolean>>(() => {
    const m: Record<string, boolean> = {};
    (flights || []).forEach(f => { if (f.excluidoCalculo && f.id) m[f.id] = true; });
    return m;
  });
  const [motivosExclusao, setMotivosExclusao] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    (flights || []).forEach(f => { if (f.motivoExclusao && f.id) m[f.id] = f.motivoExclusao; });
    return m;
  });
  const flightIdSet = useMemo(() => new Set((flights || []).map(f => f.id)), [flights]);

  /** Inclui/exclui tráfegos do cálculo e grava o estado no voo (Firebase) quando o tráfego vem da coleta do sistema. */
  const setExcluidos = useCallback((ids: string[], excluir: boolean, motivo?: string) => {
    if (ids.length === 0) return;
    setIgnoredColetaIds(prev => {
      const next = { ...prev };
      ids.forEach(id => { if (excluir) next[id] = true; else delete next[id]; });
      return next;
    });
    setMotivosExclusao(prev => {
      const next = { ...prev };
      ids.forEach(id => { if (excluir && motivo) next[id] = motivo; else if (!excluir) delete next[id]; });
      return next;
    });
    if (onUpdateFlight) {
      ids.filter(id => flightIdSet.has(id)).forEach(id => {
        onUpdateFlight(id, excluir
          ? { excluidoCalculo: true, ...(motivo ? { motivoExclusao: motivo } : {}) }
          : { excluidoCalculo: false, motivoExclusao: '' });
      });
    }
  }, [onUpdateFlight, flightIdSet]);
  // Overrides manuais de tempos de voos individuais
  const [coletaTimeOverrides, setColetaTimeOverrides] = useState<Record<string, { toppSec?: number; omThrSec?: number; topdSec?: number; faf2Sec?: number; faf1Sec?: number }>>({});

  // Overrides manuais das variáveis: key -> valor manual (number)
  const [manualOverrides, setManualOverrides] = useState<Record<string, number>>({});

  // Separação mínima radar na final (Sij = MÁX(esteira; radar)). Ao trocar, a Sij é regenerada.
  const [radarNm, setRadarNm] = useState<RadarSeparationNm>(3);
  const baseSij = useMemo(() => buildSij(radarNm), [radarNm]);
  const changeRadarNm = (nm: RadarSeparationNm) => {
    setRadarNm(nm);
    setManualOverrides(prev => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith('sij_'))));
  };

  // Pistas físicas (agrupamento de cabeceiras) e modo de combinação do sistema
  const [pistaManual, setPistaManual] = useState<Record<string, string>>({});
  const [modoSistema, setModoSistema] = useState<ModoSistema>('INDEPENDENTES');

  // Parâmetros de Redução Devido a Obras
  const [obrasConfig, setObrasConfig] = useState<ObrasReductionConfig>(() => ({
    distanciaArrMetros: 200,
    distanciaDepMetros: 200,
    taxiSpeedKt: 20,
    referenceRwyId: (initialValidRwys.length > 0) ? (initialValidRwys[0].replace(/^RWY\s*/i, '') || initialValidRwys[0]) : '',
    runwayDisplacements: {}
  }));

  // Helper de override manual
  const getOverride = (key: string, autoVal: number) => {
    const isManual = key in manualOverrides;
    const effective = isManual ? manualOverrides[key] : autoVal;
    return { effective, isManual, autoVal };
  };

  const setOverride = (key: string, val: number | null) => {
    setManualOverrides(prev => {
      const next = { ...prev };
      if (val === null || isNaN(val)) {
        delete next[key];
      } else {
        next[key] = val;
      }
      return next;
    });
  };

  // Restaura os valores automáticos (não altera a seleção de tráfegos, que é persistida no voo)
  const resetAllOverrides = () => {
    setManualOverrides({});
    setColetaTimeOverrides({});
  };

  const manualCount = Object.keys(manualOverrides).length +
    Object.keys(coletaTimeOverrides).length;
  const excluidosCount = coletas.filter(c => ignoredColetaIds[c.id]).length;

  // Lista única de taxiways presentes nas coletas
  const availableTwys = useMemo(() => {
    const set = new Set<string>();
    coletas.forEach(c => {
      if (c.twy) set.add(c.twy);
    });
    return Array.from(set).sort();
  }, [coletas]);

  // Tempos efetivos de um tráfego (com edições manuais)
  const effTimes = useCallback((c: ColetaRow) => {
    const ov = coletaTimeOverrides[c.id] || {};
    return {
      topp: ov.toppSec ?? c.toppSec,
      topd: ov.topdSec ?? c.topdSec,
      faf: ov.omThrSec ?? c.fafSec ?? c.omThrSec,
      faf1: ov.faf1Sec ?? c.faf1Sec,
      faf2: ov.faf2Sec ?? c.faf2Sec
    };
  }, [coletaTimeOverrides]);

  const eventoDe = useCallback((c: ColetaRow): 'ARR' | 'DEP' | undefined => {
    if (c.evento) return c.evento;
    const t = effTimes(c);
    if (t.topp !== undefined || t.faf !== undefined || t.faf1 !== undefined || t.faf2 !== undefined) return 'ARR';
    if (t.topd !== undefined || c.ingressoSec !== undefined) return 'DEP';
    return undefined;
  }, [effTimes]);

  // Tráfegos que entram no cálculo: marcados + cenário operacional (pista/TWY/esteira), com tempos editados.
  // Busca e filtro ARR/DEP são apenas de visualização e não alteram o resultado.
  const filteredColetas = useMemo(() => {
    return coletas
      .filter(c => !ignoredColetaIds[c.id])
      .filter(c => {
        if (filterActiveRwys[c.runway] === false) return false;
        if (c.twy && filterActiveTwys[c.twy] === false) return false;
        if (!filterActiveWakes[c.esteira]) return false;
        return true;
      })
      .map(c => (coletaTimeOverrides[c.id] ? { ...c, ...coletaTimeOverrides[c.id] } : c));
  }, [coletas, ignoredColetaIds, coletaTimeOverrides, filterActiveRwys, filterActiveTwys, filterActiveWakes]);

  // Lista exibida na tabela (inclui desmarcados)
  const viewColetas = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return coletas.filter(c => {
      const ev = eventoDe(c);
      if (filterOpType !== 'ALL' && ev !== filterOpType) return false;
      if (q) {
        const m = c.matricula.toLowerCase().includes(q) ||
          c.tipo.toLowerCase().includes(q) ||
          (c.runway || '').toLowerCase().includes(q) ||
          (c.data || '').toLowerCase().includes(q) ||
          (c.observacao || '').toLowerCase().includes(q);
        if (!m) return false;
      }
      return true;
    });
  }, [coletas, searchFilter, filterOpType, eventoDe]);

  // Quantidade de filtros operacionais ativos que restringem a amostra
  const hasOperationalRestrictions = useMemo(() => {
    const pistaRestrita = Object.values(filterActiveRwys).some(v => v === false);
    const twyRestrita = Object.values(filterActiveTwys).some(v => v === false);
    const esteiraRestrita = Object.values(filterActiveWakes).some(v => v === false);
    return pistaRestrita || twyRestrita || esteiraRestrita;
  }, [filterActiveRwys, filterActiveTwys, filterActiveWakes]);

  // 1. MIX: sempre informado pelo usuário (base oficial anual – MCA 100-26, Art. 11).
  // O mix da amostra é exibido apenas como referência.
  const autoMix: WakeMix = configuredBaselineMix;
  const sampleMix: WakeMix = useMemo(() => {
    const counts: Record<WakeCategory, number> = { SUPER: 0, H: 0, M: 0, L: 0 };
    filteredColetas.forEach(c => { counts[c.esteira] = (counts[c.esteira] || 0) + 1; });
    const total = filteredColetas.length || 1;
    return { super: counts.SUPER / total, h: counts.H / total, m: counts.M / total, l: counts.L / total };
  }, [filteredColetas]);

  // Mix efetivo com possíveis overrides
  const effectiveMix: WakeMix = useMemo(() => {
    return {
      super: getOverride('mix_super', autoMix.super).effective,
      h: getOverride('mix_h', autoMix.h).effective,
      m: getOverride('mix_m', autoMix.m).effective,
      l: getOverride('mix_l', autoMix.l).effective
    };
  }, [autoMix, manualOverrides]);

  // Helper para obter o tempo TFINAL da coleta conforme o FAF selecionado
  const getColetaTfinal = useCallback((c: ColetaRow, fafChoice: 'FAF' | 'FAF1' | 'FAF2'): number | undefined => {
    const ov = coletaTimeOverrides[c.id];
    if (fafChoice === 'FAF2') {
      const val = ov?.faf2Sec ?? c.faf2Sec;
      if (val !== undefined && val > 0) return val;
    } else if (fafChoice === 'FAF1') {
      const val = ov?.faf1Sec ?? c.faf1Sec;
      if (val !== undefined && val > 0) return val;
    } else {
      const val = ov?.omThrSec ?? c.fafSec ?? c.omThrSec;
      if (val !== undefined && val > 0) return val;
    }
    return undefined;
  }, [coletaTimeOverrides]);

  // 1.1 CÁLCULO AUTOMÁTICO DE VELOCIDADES (Vi / Vap), TOPP E TOPD A PARTIR DAS COLETAS
  // V = round( C / (Tfinal / 3600) ) = round( (C * 3600) / Tfinal )
  const autoRunwayParams = useMemo(() => {
    const result: Record<string, {
      speedsArr: Record<WakeCategory, number>;
      topp: Record<WakeCategory, number>;
      topd: Record<WakeCategory, number>;
      avgTfinal: Record<WakeCategory, number>;
      counts: Record<WakeCategory, { arr: number; dep: number }>;
    }> = {};

    studyRunways.forEach(rwy => {
      const rwyColetas = filteredColetas.filter(c => {
        const cleanR = c.runway.toUpperCase().replace(/^RWY\s*/i, '');
        const cleanRwyId = rwy.id.toUpperCase().replace(/^RWY\s*/i, '');
        return cleanR === cleanRwyId || c.runway === rwy.name;
      });

      const spd: Record<WakeCategory, number> = { ...rwy.speedsArr };
      const topp: Record<WakeCategory, number> = { ...rwy.topp };
      const topd: Record<WakeCategory, number> = { ...rwy.topd };
      const avgTfinal: Record<WakeCategory, number> = { SUPER: 0, H: 0, M: 0, L: 0 };
      const counts: Record<WakeCategory, { arr: number; dep: number }> = {
        SUPER: { arr: 0, dep: 0 },
        H: { arr: 0, dep: 0 },
        M: { arr: 0, dep: 0 },
        L: { arr: 0, dep: 0 }
      };

      WAKE_ORDER.forEach(w => {
        const wColetas = rwyColetas.filter(c => c.esteira === w);

        // ARR: TFINAL e TOPP
        const arrTfinals: number[] = [];
        const arrTopps: number[] = [];

        wColetas.forEach(c => {
          const tfin = getColetaTfinal(c, selectedFaf);
          if (tfin !== undefined && tfin > 0) arrTfinals.push(tfin);
          const toppVal = coletaTimeOverrides[c.id]?.toppSec ?? c.toppSec;
          if (toppVal !== undefined && toppVal > 0) arrTopps.push(toppVal);
        });

        // DEP: TOPD
        const depTopds: number[] = [];
        wColetas.forEach(c => {
          const topdVal = coletaTimeOverrides[c.id]?.topdSec ?? c.topdSec;
          if (topdVal !== undefined && topdVal > 0) depTopds.push(topdVal);
        });

        counts[w].arr = arrTfinals.length;
        counts[w].dep = depTopds.length;

        // Médias arredondadas ao segundo e velocidade = ARRED(C·3600 / TFINAL médio) – igual à planilha
        const effDist = activeFafDistNm;
        const mean = (v: number[]) => roundHalfUp(v.reduce((a, b) => a + b, 0) / v.length, 0);
        avgTfinal[w] = arrTfinals.length > 0 ? mean(arrTfinals) : 0;
        spd[w] = avgTfinal[w] > 0 ? roundHalfUp((effDist * 3600) / avgTfinal[w], 0) : 0;
        topp[w] = arrTopps.length > 0 ? mean(arrTopps) : 0;
        topd[w] = depTopds.length > 0 ? mean(depTopds) : 0;
      });

      result[rwy.id] = { speedsArr: spd, topp, topd, avgTfinal, counts };
    });

    return result;
  }, [studyRunways, filteredColetas, selectedFaf, getColetaTfinal, activeFafDistNm, fafConfigs, coletaTimeOverrides]);

  // Quantidade de tempos de final (> 0) coletados por fixo, considerando os tráfegos marcados
  const fafDataCount = useMemo(() => {
    const n: Record<'FAF' | 'FAF1' | 'FAF2', number> = { FAF: 0, FAF1: 0, FAF2: 0 };
    filteredColetas.forEach(c => {
      (['FAF', 'FAF1', 'FAF2'] as const).forEach(k => {
        const v = getColetaTfinal(c, k);
        if (v !== undefined && v > 0) n[k]++;
      });
    });
    return n;
  }, [filteredColetas, getColetaTfinal]);
  const fafSemDados = (k: 'FAF' | 'FAF1' | 'FAF2') => coletas.length > 0 && fafDataCount[k] === 0;
  const escolherFaf = (k: 'FAF' | 'FAF1' | 'FAF2') => { if (!fafSemDados(k)) setSelectedFaf(k); };

  useEffect(() => {
    if (coletas.length === 0 || fafDataCount[selectedFaf] > 0) return;
    const alt = (['FAF', 'FAF1', 'FAF2'] as const).find(k => fafDataCount[k] > 0);
    if (alt) setSelectedFaf(alt);
  }, [fafDataCount, selectedFaf, coletas.length]);

  // Tráfegos com valores inválidos (zerados ou velocidade na final fora de 60–250 kt)
  const invalidReasons = useMemo(() => {
    const m: Record<string, string> = {};
    coletas.forEach(c => {
      const t = effTimes(c);
      const ev = eventoDe(c);
      const motivos: string[] = [];
      if (ev === 'ARR') {
        if (t.topp !== undefined && t.topp <= 0) motivos.push('TOPP zerado');
        const tf = selectedFaf === 'FAF2' ? t.faf2 : selectedFaf === 'FAF1' ? t.faf1 : t.faf;
        if (tf !== undefined) {
          if (tf <= 0) motivos.push('TFINAL zerado');
          else {
            const v = (activeFafDistNm * 3600) / tf;
            if (v < 60 || v > 250) motivos.push(`Vel. final ${Math.round(v)} kt`);
          }
        }
        if (t.topp === undefined && tf === undefined) motivos.push('sem tempos de pouso');
      } else if (ev === 'DEP') {
        if (t.topd === undefined) motivos.push('sem TOPD');
        else if (t.topd <= 0) motivos.push('TOPD zerado');
      }
      if (motivos.length) m[c.id] = motivos.join(', ');
    });
    return m;
  }, [coletas, effTimes, eventoDe, selectedFaf, activeFafDistNm]);

  // Ordenação da tabela de tráfegos (clique no título: crescente → decrescente → ordem original).
  // Só muda a ordem de exibição; não altera o cálculo.
  const [sortCol, setSortCol] = useState<ColetaSortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const toggleSort = useCallback((key: ColetaSortKey) => {
    if (sortCol !== key) { setSortCol(key); setSortDir('asc'); }
    else if (sortDir === 'asc') setSortDir('desc');
    else setSortCol(null);
  }, [sortCol, sortDir]);

  const sortedColetas = useMemo(() => {
    if (!sortCol) return viewColetas;
    const wakeRank: Record<string, number> = { SUPER: 0, H: 1, M: 2, L: 3 };
    const dateKey = (s?: string) => {
      const m = (s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : undefined;
    };
    const valueOf = (c: ColetaRow): number | string | undefined => {
      const t = effTimes(c);
      switch (sortCol) {
        case 'matricula': return c.matricula;
        case 'tipo': return c.tipo;
        case 'esteira': return wakeRank[c.esteira];
        case 'runway': return c.runway;
        case 'twy': return c.twy || undefined;
        case 'topp': return t.topp;
        case 'faf2': return t.faf2;
        case 'faf1': return t.faf1;
        case 'faf': return t.faf;
        case 'topd': return t.topd;
        case 'regra': return c.regra || 'IFR';
        case 'situacao':
          return ignoredColetaIds[c.id]
            ? `2 ${motivosExclusao[c.id] || ''}`
            : invalidReasons[c.id] ? `1 ${invalidReasons[c.id]}` : '0 no cálculo';
        case 'observacao': return c.observacao || undefined;
        case 'data': return dateKey(c.data);
      }
    };
    const mult = sortDir === 'asc' ? 1 : -1;
    return viewColetas
      .map((c, i) => ({ c, i, v: valueOf(c) }))
      .sort((a, b) => {
        // Vazios sempre no fim, em qualquer sentido
        const aEmpty = a.v === undefined || a.v === '';
        const bEmpty = b.v === undefined || b.v === '';
        if (aEmpty || bEmpty) return aEmpty === bEmpty ? a.i - b.i : aEmpty ? 1 : -1;
        const cmp = typeof a.v === 'number' && typeof b.v === 'number'
          ? a.v - b.v
          : String(a.v).localeCompare(String(b.v), 'pt-BR', { numeric: true, sensitivity: 'base' });
        return cmp !== 0 ? cmp * mult : a.i - b.i;
      })
      .map(x => x.c);
  }, [viewColetas, sortCol, sortDir, effTimes, ignoredColetaIds, motivosExclusao, invalidReasons]);

  const sortProps = { sortCol, sortDir, onSort: toggleSort };

  // 2. PARÂMETROS EFETIVOS DAS PISTAS
  const effectiveRunways: RunwayParam[] = useMemo(() => {
    return studyRunways.map(r => {
      const isRwyClosed = filterActiveRwys[r.id] === false;
      const basePu = isRwyClosed ? 0 : r.pu;

      const puVal = getOverride(`pu_${r.id}`, basePu).effective;
      const cVal = getOverride(`c_${r.id}`, activeFafDistNm || r.cNm).effective;

      const autoP = autoRunwayParams[r.id] || {
        speedsArr: r.speedsArr,
        topp: r.topp,
        topd: r.topd
      };

      const speedsArr = {
        SUPER: getOverride(`spdArr_${r.id}_SUPER`, autoP.speedsArr.SUPER).effective,
        H: getOverride(`spdArr_${r.id}_H`, autoP.speedsArr.H).effective,
        M: getOverride(`spdArr_${r.id}_M`, autoP.speedsArr.M).effective,
        L: getOverride(`spdArr_${r.id}_L`, autoP.speedsArr.L).effective
      };

      const speedsDep = {
        SUPER: getOverride(`spdDep_${r.id}_SUPER`, r.speedsDep.SUPER).effective,
        H: getOverride(`spdDep_${r.id}_H`, r.speedsDep.H).effective,
        M: getOverride(`spdDep_${r.id}_M`, r.speedsDep.M).effective,
        L: getOverride(`spdDep_${r.id}_L`, r.speedsDep.L).effective
      };

      const topp = {
        SUPER: getOverride(`topp_${r.id}_SUPER`, autoP.topp.SUPER).effective,
        H: getOverride(`topp_${r.id}_H`, autoP.topp.H).effective,
        M: getOverride(`topp_${r.id}_M`, autoP.topp.M).effective,
        L: getOverride(`topp_${r.id}_L`, autoP.topp.L).effective
      };

      const topd = {
        SUPER: getOverride(`topd_${r.id}_SUPER`, autoP.topd.SUPER).effective,
        H: getOverride(`topd_${r.id}_H`, autoP.topd.H).effective,
        M: getOverride(`topd_${r.id}_M`, autoP.topd.M).effective,
        L: getOverride(`topd_${r.id}_L`, autoP.topd.L).effective
      };

      return {
        ...r,
        pu: puVal,
        cNm: cVal,
        speedsArr,
        speedsDep,
        topp,
        topd
      };
    });
  }, [studyRunways, manualOverrides, filterActiveRwys, activeFafDistNm, autoRunwayParams]);

  // Seletor de cabeceira atual (sem fallback artificial fixo de Jacarepaguá)
  const currentRwyParam: RunwayParam | undefined =
    effectiveRunways.find(r => r.id === selectedRwyId) || effectiveRunways[0];

  // Cálculos base automáticos (sem overrides) para referência e restauração
  const baseRunwaysCalculations = useMemo(() => {
    return studyRunways.map(rwy => {
      const autoP = autoRunwayParams[rwy.id] || {
        speedsArr: rwy.speedsArr,
        topp: rwy.topp,
        topd: rwy.topd
      };
      return calculateRunway({
        ...rwy,
        speedsArr: autoP.speedsArr,
        topp: autoP.topp,
        topd: autoP.topd
      }, autoMix, undefined, baseSij);
    });
  }, [studyRunways, autoRunwayParams, autoMix, baseSij]);

  const baseActiveRwyCalc: RunwayCalculationResult | undefined = useMemo(() => {
    return baseRunwaysCalculations.find(c => c.runwayId === selectedRwyId) || baseRunwaysCalculations[0];
  }, [baseRunwaysCalculations, selectedRwyId]);

  const baseSistemaCompleto = useMemo(() => {
    const ids = studyRunways.map(r => r.id);
    const pd = Object.fromEntries(ids.map(id => [id, (pistaManual[id] || '').trim() || defaultPistaId(id, ids)]));
    return calculateSistemaCompleto(baseRunwaysCalculations, pd, modoSistema);
  }, [baseRunwaysCalculations, studyRunways, pistaManual, modoSistema]);
  const baseSystemResult = baseSistemaCompleto.sistema;

  // 3. EXECUTA OS CÁLCULOS POR PISTA (MCA 100-26 ANEXO III) COM OVERRIDES EM CASCATA
  const runwaysCalculations = useMemo(() => {
    return effectiveRunways.map(rwy => {
      const rwyOverrides: RunwayOverrides = {};

      if (`vm_${rwy.id}` in manualOverrides) {
        rwyOverrides.velMediaPonderadaKt = manualOverrides[`vm_${rwy.id}`];
      }

      // Fator K por categoria
      const fatorKOverride: Partial<Record<WakeCategory, number>> = {};
      let hasK = false;
      WAKE_ORDER.forEach(w => {
        if (`fatorK_${rwy.id}_${w}` in manualOverrides) {
          fatorKOverride[w] = manualOverrides[`fatorK_${rwy.id}_${w}`];
          hasK = true;
        }
      });
      if (hasK) rwyOverrides.fatorK = fatorKOverride;

      // Matriz Sij
      const sijMatrix: number[][] = [];
      let hasSij = false;
      for (let i = 0; i < 4; i++) {
        sijMatrix[i] = [];
        for (let j = 0; j < 4; j++) {
          const key = `sij_${rwy.id}_${i}_${j}`;
          if (key in manualOverrides) {
            sijMatrix[i][j] = manualOverrides[key];
            hasSij = true;
          }
        }
      }
      if (hasSij) rwyOverrides.sij = sijMatrix;

      // Matriz Pij
      const pijMatrix: number[][] = [];
      let hasPij = false;
      for (let i = 0; i < 4; i++) {
        pijMatrix[i] = [];
        for (let j = 0; j < 4; j++) {
          const key = `pij_${rwy.id}_${i}_${j}`;
          if (key in manualOverrides) {
            pijMatrix[i][j] = manualOverrides[key];
            hasPij = true;
          }
        }
      }
      if (hasPij) rwyOverrides.pij = pijMatrix;

      // Matriz Tij Arr
      const tijArrMatrix: number[][] = [];
      let hasTijArr = false;
      for (let i = 0; i < 4; i++) {
        tijArrMatrix[i] = [];
        for (let j = 0; j < 4; j++) {
          const key = `tijArr_${rwy.id}_${i}_${j}`;
          if (key in manualOverrides) {
            tijArrMatrix[i][j] = manualOverrides[key];
            hasTijArr = true;
          }
        }
      }
      if (hasTijArr) rwyOverrides.tijArr = tijArrMatrix;

      // Matriz Tij Dep
      const tijDepMatrix: number[][] = [];
      let hasTijDep = false;
      for (let i = 0; i < 4; i++) {
        tijDepMatrix[i] = [];
        for (let j = 0; j < 4; j++) {
          const key = `tijDep_${rwy.id}_${i}_${j}`;
          if (key in manualOverrides) {
            tijDepMatrix[i][j] = manualOverrides[key];
            hasTijDep = true;
          }
        }
      }
      if (hasTijDep) rwyOverrides.tijDep = tijDepMatrix;

      // Matriz base de decolagem (antes do TOPD)
      const tijDepBaseMatrix: number[][] = [];
      let hasTijDepBase = false;
      for (let i = 0; i < 4; i++) {
        tijDepBaseMatrix[i] = [];
        for (let j = 0; j < 4; j++) {
          const key = `tijDepBase_${rwy.id}_${i}_${j}`;
          if (key in manualOverrides) {
            tijDepBaseMatrix[i][j] = manualOverrides[key];
            hasTijDepBase = true;
          }
        }
      }
      if (hasTijDepBase) rwyOverrides.tijDepBase = tijDepBaseMatrix;

      // Matriz Sijb
      const sijbMatrix: number[][] = [];
      let hasSijb = false;
      for (let i = 0; i < 4; i++) {
        sijbMatrix[i] = [];
        for (let j = 0; j < 4; j++) {
          const key = `sijb_${rwy.id}_${i}_${j}`;
          if (key in manualOverrides) {
            sijbMatrix[i][j] = manualOverrides[key];
            hasSijb = true;
          }
        }
      }
      if (hasSijb) rwyOverrides.sijb = sijbMatrix;

      // Alpha, Beta
      if (`alphaMin_${rwy.id}` in manualOverrides) {
        rwyOverrides.alphaMin = manualOverrides[`alphaMin_${rwy.id}`];
      }
      if (`betaMin_${rwy.id}` in manualOverrides) {
        rwyOverrides.betaMin = manualOverrides[`betaMin_${rwy.id}`];
      }
      if (`capArrHora_${rwy.id}` in manualOverrides) {
        rwyOverrides.capArrHora = manualOverrides[`capArrHora_${rwy.id}`];
      }
      if (`capDepHora_${rwy.id}` in manualOverrides) {
        rwyOverrides.capDepHora = manualOverrides[`capDepHora_${rwy.id}`];
      }

      // Sb(NM), Sb(Min), Buffer b, Cap Mista
      if (`sbNm_${rwy.id}` in manualOverrides) {
        rwyOverrides.sbNm = manualOverrides[`sbNm_${rwy.id}`];
      }
      if (`sbMin_${rwy.id}` in manualOverrides) {
        rwyOverrides.sbMin = manualOverrides[`sbMin_${rwy.id}`];
      }
      if (`bMin_${rwy.id}` in manualOverrides) {
        rwyOverrides.bMin = manualOverrides[`bMin_${rwy.id}`];
      }
      if (`capMista_${rwy.id}` in manualOverrides) {
        rwyOverrides.capMistaPousos = manualOverrides[`capMista_${rwy.id}`];
      }

      return calculateRunway(rwy, effectiveMix, rwyOverrides, baseSij);
    });
  }, [effectiveRunways, effectiveMix, manualOverrides, baseSij]);

  // Resultado da pista selecionada
  const activeRwyCalc: RunwayCalculationResult | undefined = useMemo(() => {
    if (!currentRwyParam) return undefined;
    return runwaysCalculations.find(c => c.runwayId === selectedRwyId) ||
      runwaysCalculations[0] ||
      calculateRunway(currentRwyParam, effectiveMix);
  }, [runwaysCalculations, selectedRwyId, currentRwyParam, effectiveMix]);

  // 4. PISTAS FÍSICAS E SISTEMA DE PISTAS (com overrides)
  const pistaDe: Record<string, string> = useMemo(() => {
    const ids = studyRunways.map(r => r.id);
    return Object.fromEntries(ids.map(id => [id, (pistaManual[id] || '').trim() || defaultPistaId(id, ids)]));
  }, [studyRunways, pistaManual]);

  const SYS_FIELDS: (keyof SystemOverrides)[] = ['alfabetaGlobalMin', 'bufferGlobalMin', 'capBalanceadaArr', 'capBalanceadaDep', 'cspBalanceada', 'csp80Percent'];
  const sysOverridesFor = useCallback((prefix: string): SystemOverrides => {
    const o: SystemOverrides = {};
    SYS_FIELDS.forEach(f => {
      const k = prefix ? `${prefix}:${f}` : f;
      if (k in manualOverrides) (o as any)[f] = manualOverrides[k];
    });
    return o;
  }, [manualOverrides]);

  const sistemaCompleto = useMemo(() => {
    const pistaIds = Array.from(new Set(runwaysCalculations.map(r => pistaDe[r.runwayId] || r.runwayId)));
    const pistaOv: Record<string, SystemOverrides> = {};
    pistaIds.forEach(p => { pistaOv[p] = sysOverridesFor(`pista_${p}`); });
    return calculateSistemaCompleto(runwaysCalculations, pistaDe, modoSistema, pistaOv, sysOverridesFor(''));
  }, [runwaysCalculations, pistaDe, modoSistema, sysOverridesFor]);

  const systemResult = sistemaCompleto.sistema;

  // Visão da aba Sistema: pista selecionada (pistas independentes) ou sistema único
  const [selectedPistaId, setSelectedPistaId] = useState<string>('');
  const multiPistaIndep = modoSistema === 'INDEPENDENTES' && sistemaCompleto.pistas.length > 1;
  const viewPista = multiPistaIndep
    ? (sistemaCompleto.pistas.find(p => p.pistaId === selectedPistaId) || sistemaCompleto.pistas[0])
    : undefined;
  const viewSys = viewPista ? viewPista.result : systemResult;
  const baseViewSys = viewPista
    ? (baseSistemaCompleto.pistas.find(p => p.pistaId === viewPista.pistaId)?.result || viewSys)
    : baseSystemResult;
  const viewRunways = viewPista ? runwaysCalculations.filter(r => viewPista.cabeceiras.includes(r.runwayId)) : runwaysCalculations;
  const sysKey = (f: string) => (viewPista ? `pista_${viewPista.pistaId}:${f}` : f);

  // 5. CÁLCULO DE REDUÇÃO DEVIDO A OBRAS
  const obrasResult = useMemo(() => {
    return calculateObrasReduction(runwaysCalculations, obrasConfig);
  }, [runwaysCalculations, obrasConfig]);

  // Adicionar nova cabeceira ao estudo
  const handleAddRunway = () => {
    if (!newRwyName.trim()) return;
    const cleanName = newRwyName.toUpperCase().replace(/\s+/g, '');
    const newId = cleanName.replace('RWY', '');

    if (studyRunways.some(r => r.id === newId)) {
      alert(`A cabeceira ${cleanName} já existe neste estudo.`);
      return;
    }

    const customPuNum = parseFloat(newRwyPu);
    let assignedPu: number;
    let updatedRunways = [...studyRunways];

    if (!isNaN(customPuNum) && customPuNum >= 0) {
      assignedPu = customPuNum / 100;
    } else {
      assignedPu = 1 / (studyRunways.length + 1);
      updatedRunways = studyRunways.map(r => ({ ...r, pu: assignedPu }));
    }

    const newRwy: RunwayParam = {
      id: newId,
      name: `RWY ${newId}`,
      pu: assignedPu,
      cNm: activeFafDistNm || 5,
      speedsArr: { SUPER: 0, H: 0, M: 0, L: 0 },
      speedsDep: { SUPER: 0, H: 0, M: 0, L: 0 },
      topp: { SUPER: 0, H: 0, M: 0, L: 0 },
      topd: { SUPER: 0, H: 0, M: 0, L: 0 }
    };

    setStudyRunways([...updatedRunways, newRwy]);
    setSelectedRwyId(newId);
    setNewRwyName('');
    setNewRwyPu('');
  };

  // Atualizar PU individual de uma cabeceira
  const handleUpdateRunwayPu = (rwyId: string, puPercent: number) => {
    const clamped = Math.max(0, puPercent);
    setStudyRunways(prev =>
      prev.map(r => (r.id === rwyId ? { ...r, pu: clamped / 100 } : r))
    );
  };

  // Dividir PU igualmente entre todas as cabeceiras ativas
  const handleDividePuEqually = () => {
    if (studyRunways.length === 0) return;
    // Pistas independentes: divide dentro de cada pista física; senão, entre todas as cabeceiras
    const grupo = (id: string) => (modoSistema === 'INDEPENDENTES' ? (pistaDe[id] || id) : '*');
    const tam: Record<string, number> = {};
    studyRunways.forEach(r => { tam[grupo(r.id)] = (tam[grupo(r.id)] || 0) + 1; });
    setStudyRunways(prev => prev.map(r => ({ ...r, pu: 1 / tam[grupo(r.id)] })));
  };

  // Remover cabeceira
  const handleRemoveRunway = (rwyId: string) => {
    if (studyRunways.length <= 1) {
      alert('O estudo precisa de pelo menos 1 cabeceira.');
      return;
    }
    const filtered = studyRunways.filter(r => r.id !== rwyId);
    setStudyRunways(filtered);
    if (selectedRwyId === rwyId) {
      setSelectedRwyId(filtered[0].id);
    }
  };

  // Importar configurações da tela base / sessão
  const handleImportBaseConfig = () => {
    const validRwys = (rwys || [])
      .map(r => (typeof r === 'string' ? r.trim().toUpperCase() : ''))
      .filter(r => r.length > 0);

    const activeIcao = currentAd || icao || '';
    setIcao(activeIcao);
    setNomeAeroporto(activeIcao ? getAdFullName(activeIcao) : '');

    if (fafs && fafs.length > 0) {
      const faf2Dist = fafs[0] ? parseFloat(fafs[0].replace(/[^0-9.]/g, '')) || '' : '';
      const faf1Dist = fafs[1] ? parseFloat(fafs[1].replace(/[^0-9.]/g, '')) || '' : '';
      const fafDist = fafs[2] ? parseFloat(fafs[2].replace(/[^0-9.]/g, '')) || 5.0 : 5.0;
      setFafConfigs(prev => ({
        FAF2: { ...prev.FAF2, distNm: faf2Dist },
        FAF1: { ...prev.FAF1, distNm: faf1Dist },
        FAF: { ...prev.FAF, distNm: fafDist }
      }));
    }

    if (validRwys.length > 0) {
      setSistemaPistas(validRwys.join('/'));
      const puEach = 1 / validRwys.length;
      const created: RunwayParam[] = validRwys.map(rName => {
        const cleanId = rName.replace(/^RWY\s*/i, '');
        return {
          id: cleanId,
          name: cleanId.startsWith('RWY') ? cleanId : `RWY ${cleanId}`,
          pu: puEach,
          cNm: activeFafDistNm || 5,
          speedsArr: { SUPER: 0, H: 0, M: 0, L: 0 },
          speedsDep: { SUPER: 0, H: 0, M: 0, L: 0 },
          topp: { SUPER: 0, H: 0, M: 0, L: 0 },
          topd: { SUPER: 0, H: 0, M: 0, L: 0 }
        };
      });
      setStudyRunways(created);
      setSelectedRwyId(created[0].id);
    }
    setShowConfigModal(false);
  };

  // Helper para identificar a cabeceira oposta
  const findOppositeRwy = (targetRwy: RunwayParam, allRwys: RunwayParam[]): RunwayParam | undefined => {
    const numMatch = targetRwy.name.match(/\d+/);
    if (numMatch) {
      const num = parseInt(numMatch[0], 10);
      const oppNum = (num + 18) % 36 || 36;
      const oppPad = oppNum.toString().padStart(2, '0');
      const found = allRwys.find(r => r.name.includes(oppPad) || r.id.includes(oppPad));
      if (found) return found;
    }
    if (allRwys.length === 2) {
      return allRwys.find(r => r.id !== targetRwy.id);
    }
    return undefined;
  };

  const getRwyDisp = (rwyId: string): RunwayObraDisplacement => {
    return obrasConfig.runwayDisplacements?.[rwyId] ?? {
      distanciaArrMetros: obrasConfig.distanciaArrMetros ?? 200,
      distanciaDepMetros: obrasConfig.distanciaDepMetros ?? 200
    };
  };

  const updateRwyDisp = (rwyId: string, patch: Partial<RunwayObraDisplacement>) => {
    setObrasConfig(prev => {
      const current = prev.runwayDisplacements?.[rwyId] ?? {
        distanciaArrMetros: prev.distanciaArrMetros ?? 200,
        distanciaDepMetros: prev.distanciaDepMetros ?? 200
      };
      return {
        ...prev,
        runwayDisplacements: {
          ...(prev.runwayDisplacements || {}),
          [rwyId]: {
            ...current,
            ...patch
          }
        }
      };
    });
  };

  const mirrorReferenceToOpposite = (refId: string) => {
    const refRwy = studyRunways.find(r => r.id === refId);
    if (!refRwy) return;
    const oppRwy = findOppositeRwy(refRwy, studyRunways);
    if (!oppRwy) return;

    const refDisp = getRwyDisp(refRwy.id);
    setObrasConfig(prev => ({
      ...prev,
      runwayDisplacements: {
        ...(prev.runwayDisplacements || {}),
        [oppRwy.id]: {
          distanciaArrMetros: refDisp.distanciaDepMetros,
          distanciaDepMetros: refDisp.distanciaArrMetros
        }
      }
    }));
  };

  const applyReferenceToAll = (refId: string) => {
    const refDisp = getRwyDisp(refId);
    setObrasConfig(prev => {
      const newDisps: Record<string, RunwayObraDisplacement> = {};
      studyRunways.forEach(r => {
        newDisps[r.id] = { ...refDisp };
      });
      return {
        ...prev,
        runwayDisplacements: newDisps
      };
    });
  };

  const resetAllDisplacements = () => {
    setObrasConfig(prev => {
      const newDisps: Record<string, RunwayObraDisplacement> = {};
      studyRunways.forEach(r => {
        newDisps[r.id] = { distanciaArrMetros: 0, distanciaDepMetros: 0 };
      });
      return {
        ...prev,
        distanciaArrMetros: 0,
        distanciaDepMetros: 0,
        runwayDisplacements: newDisps
      };
    });
  };

  // Upload e importação de arquivo de planilha de coletas
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setIsImporting(true);
      const result = await parseColetasFile(file);

      if (result.rows.length === 0) {
        alert('Nenhum registro de voo encontrado na planilha informada.');
        return;
      }

      // Substitui completamente os dados (sem somar) e limpa overrides antigos
      setColetas(result.rows);
      resetAllOverrides();
      // Estado incluído/excluído vem da coluna CALCULO/MOTIVO da planilha importada
      const ign: Record<string, boolean> = {};
      const mot: Record<string, string> = {};
      result.rows.forEach(r => {
        if (r.excluido) ign[r.id] = true;
        if (r.motivoExclusao) mot[r.id] = r.motivoExclusao;
      });
      setIgnoredColetaIds(ign);
      setMotivosExclusao(mot);

      // Se detectar ICAO, atualiza código e nome completo
      if (result.detectedIcao) {
        setIcao(result.detectedIcao);
        setNomeAeroporto(getAdFullName(result.detectedIcao));
      }

      // Se detectar FAFs na planilha, ajusta a seleção
      if (result.detectedFafs && result.detectedFafs.length > 0) {
        setSelectedFaf(result.detectedFafs[0]);
      }

      // Atualiza pistas com base exclusiva nas pistas detectadas na planilha importada
      const rowsRwys = Array.from(new Set(
        result.rows.map(r => (r.runway || '').trim().toUpperCase().replace(/^RWY\s*/i, '')).filter(Boolean)
      ));
      const detectedRunwaysList = result.detectedRwys.length > 0 ? result.detectedRwys : rowsRwys;
      const cleanDetectedRwys = detectedRunwaysList
        .map(r => r.trim().toUpperCase().replace(/^RWY\s*/i, ''))
        .filter(r => r.length > 0);

      if (cleanDetectedRwys.length > 0) {
        const puEach = 1 / cleanDetectedRwys.length;
        const updatedRunways: RunwayParam[] = cleanDetectedRwys.map(rwyId => ({
          id: rwyId,
          name: `RWY ${rwyId}`,
          pu: puEach,
          cNm: activeFafDistNm || 5,
          speedsArr: { SUPER: 0, H: 0, M: 0, L: 0 },
          speedsDep: { SUPER: 0, H: 0, M: 0, L: 0 },
          topp: { SUPER: 0, H: 0, M: 0, L: 0 },
          topd: { SUPER: 0, H: 0, M: 0, L: 0 }
        }));
        setStudyRunways(updatedRunways);
        setSelectedRwyId(updatedRunways[0].id);
        setSistemaPistas(cleanDetectedRwys.join('/'));
      }

      setActiveTab('COLETAS');
      alert(`Importação concluída com sucesso!\n${result.rows.length} registros carregados.\nPistas identificadas: ${cleanDetectedRwys.join(', ') || 'Nenhuma identificada (necessário cadastrar)'}`);
    } catch (err: any) {
      console.error(err);
      alert(`Erro ao ler planilha: ${err.message || 'Formato não suportado'}`);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Sincroniza selectedRwyId quando pistas estão disponíveis mas nenhum ID foi selecionado
  useEffect(() => {
    if (!selectedRwyId && effectiveRunways.length > 0) {
      setSelectedRwyId(effectiveRunways[0].id);
    }
  }, [selectedRwyId, effectiveRunways]);

  // Se houver coletas locais ou importadas mas nenhuma pista em studyRunways, detecta pistas reais das coletas
  useEffect(() => {
    if (studyRunways.length === 0 && coletas.length > 0) {
      const detected = Array.from(new Set(
        coletas.map(c => (c.runway || '').trim().toUpperCase().replace(/^RWY\s*/i, '')).filter(Boolean)
      ));
      if (detected.length > 0) {
        const puEach = 1 / detected.length;
        const created: RunwayParam[] = detected.map(rwyId => ({
          id: rwyId,
          name: `RWY ${rwyId}`,
          pu: puEach,
          cNm: activeFafDistNm || 5,
          speedsArr: { SUPER: 0, H: 0, M: 0, L: 0 },
          speedsDep: { SUPER: 0, H: 0, M: 0, L: 0 },
          topp: { SUPER: 0, H: 0, M: 0, L: 0 },
          topd: { SUPER: 0, H: 0, M: 0, L: 0 }
        }));
        setStudyRunways(created);
        setSelectedRwyId(created[0].id);
        setSistemaPistas(detected.join('/'));
      }
    }
  }, [coletas, studyRunways.length, activeFafDistNm]);


  // ---------------------------------------------------------------------------
  // ESTUDO ATUAL (um único estudo salvo no Firebase em settings/estudoCapacidade)
  // ---------------------------------------------------------------------------
  const estudoRef = useMemo(() => doc(db, 'settings', 'estudoCapacidade'), []);
  const [estudoCarregado, setEstudoCarregado] = useState(false);
  const [estudoSalvoJson, setEstudoSalvoJson] = useState<string>('');
  const [estudoInfo, setEstudoInfo] = useState<{ salvoEm?: number; salvoPor?: string } | null>(null);
  const [salvandoEstudo, setSalvandoEstudo] = useState(false);

  // Coletas importadas de planilha não existem no Firebase: vão junto com o estudo
  const coletasImportadas = useMemo(() => coletas.filter(c => !flightIdSet.has(c.id)), [coletas, flightIdSet]);

  const snapshotEstudo = useMemo(() => {
    const snap = {
      versao: 1,
      icao, nomeAeroporto, sistemaPistas,
      studyRunways, selectedFaf, fafConfigs,
      mix: configuredBaselineMix,
      filterActiveRwys, filterActiveTwys, filterActiveWakes,
      coletaTimeOverrides, manualOverrides, obrasConfig,
      radarNm, pistaManual, modoSistema,
      coletasImportadas: coletasImportadas.map(c => ({
        ...c,
        excluido: Boolean(ignoredColetaIds[c.id]),
        motivoExclusao: ignoredColetaIds[c.id] ? (motivosExclusao[c.id] || '') : ''
      }))
    };
    // Firestore não aceita undefined
    return JSON.parse(JSON.stringify(snap));
  }, [icao, nomeAeroporto, sistemaPistas, studyRunways, selectedFaf, fafConfigs, configuredBaselineMix,
    filterActiveRwys, filterActiveTwys, filterActiveWakes, coletaTimeOverrides, manualOverrides, obrasConfig,
    radarNm, pistaManual, modoSistema, coletasImportadas, ignoredColetaIds, motivosExclusao]);
  const snapshotJson = useMemo(() => JSON.stringify(snapshotEstudo), [snapshotEstudo]);
  const estudoAlterado = estudoCarregado && snapshotJson !== estudoSalvoJson;

  // Carrega o estudo salvo ao abrir
  useEffect(() => {
    let vivo = true;
    getDoc(estudoRef).then(d => {
      if (!vivo) return;
      if (d.exists()) {
        const e: any = d.data();
        if (e.icao !== undefined) setIcao(e.icao);
        if (e.nomeAeroporto !== undefined) setNomeAeroporto(e.nomeAeroporto);
        if (e.sistemaPistas !== undefined) setSistemaPistas(e.sistemaPistas);
        if (Array.isArray(e.studyRunways) && e.studyRunways.length) {
          setStudyRunways(e.studyRunways);
          setSelectedRwyId(e.studyRunways[0].id);
        }
        if (e.selectedFaf) setSelectedFaf(e.selectedFaf);
        if (e.fafConfigs) setFafConfigs(e.fafConfigs);
        if (e.mix) setConfiguredBaselineMix(e.mix);
        if (e.filterActiveRwys) setFilterActiveRwys(e.filterActiveRwys);
        if (e.filterActiveTwys) setFilterActiveTwys(e.filterActiveTwys);
        if (e.filterActiveWakes) setFilterActiveWakes(e.filterActiveWakes);
        if (e.coletaTimeOverrides) setColetaTimeOverrides(e.coletaTimeOverrides);
        if (e.manualOverrides) setManualOverrides(e.manualOverrides);
        if (e.obrasConfig) setObrasConfig(e.obrasConfig);
        if (e.radarNm === 3 || e.radarNm === 5) setRadarNm(e.radarNm);
        if (e.pistaManual) setPistaManual(e.pistaManual);
        if (e.modoSistema) setModoSistema(e.modoSistema);
        const imp: ColetaRow[] = Array.isArray(e.coletasImportadas) ? e.coletasImportadas : [];
        if (imp.length) {
          setColetas(prev => [...prev.filter(c => flightIdSet.has(c.id)), ...imp]);
          setIgnoredColetaIds(prev => {
            const n = { ...prev };
            imp.forEach(c => { if (c.excluido) n[c.id] = true; });
            return n;
          });
          setMotivosExclusao(prev => {
            const n = { ...prev };
            imp.forEach(c => { if (c.motivoExclusao) n[c.id] = c.motivoExclusao; });
            return n;
          });
        }
        setEstudoInfo({ salvoEm: e.salvoEm, salvoPor: e.salvoPor });
      }
      setEstudoCarregado(true);
    }).catch(err => {
      console.error('Falha ao carregar o estudo salvo', err);
      setEstudoCarregado(true);
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Depois de aplicar o estudo carregado, a referência "salva" passa a ser o estado atual
  const referenciaDefinida = useRef(false);
  useEffect(() => {
    if (estudoCarregado && !referenciaDefinida.current) {
      const t = setTimeout(() => {
        setEstudoSalvoJson(snapshotJson);
        referenciaDefinida.current = true;
      }, 300);
      return () => clearTimeout(t);
    }
  }, [estudoCarregado, snapshotJson]);

  const salvarEstudo = () => {
    const tamanho = new Blob([snapshotJson]).size;
    if (tamanho > 900_000) {
      alert(`O estudo ficou grande demais para salvar (${Math.round(tamanho / 1024)} KB; limite ~900 KB), provavelmente pela planilha importada. Reduza a base importada ou use as coletas do sistema.`);
      return;
    }
    // Sem await: o Firestore grava no cache local na hora e sincroniza quando houver conexão.
    // Se o servidor recusar (ex.: regras), o estudo volta a aparecer como não salvo.
    const salvoEm = Date.now();
    const salvoPor = auth.currentUser?.email || auth.currentUser?.displayName || '';
    const anterior = estudoSalvoJson;
    setSalvandoEstudo(true);
    setEstudoSalvoJson(snapshotJson);
    setEstudoInfo({ salvoEm, salvoPor });
    setDoc(estudoRef, { ...snapshotEstudo, salvoEm, salvoPor })
      .catch((err: any) => {
        console.error(err);
        setEstudoSalvoJson(anterior);
        alert(`Não foi possível salvar o estudo: ${err?.message || err}\n(Verifique as regras do Firestore para settings/estudoCapacidade.)`);
      });
    setTimeout(() => setSalvandoEstudo(false), 400);
  };

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetReincluir, setResetReincluir] = useState(false);
  const [reiniciando, setReiniciando] = useState(false);
  const reiniciarEstudo = () => {
    setResetReincluir(false);
    setShowResetModal(true);
  };

  const executarReinicio = (reincluir: boolean) => {
    setReiniciando(true);
    const ids = initialValidRwys.map(r => r.replace(/^RWY\s*/i, '')).filter(Boolean);
    setIcao(currentAd || '');
    setNomeAeroporto(currentAd ? getAdFullName(currentAd) : '');
    setSistemaPistas(ids.join('/'));
    setStudyRunways(ids.map(id => ({
      id, name: `RWY ${id}`, pu: ids.length ? 1 / ids.length : 0, cNm: 5,
      speedsArr: { SUPER: 0, H: 0, M: 0, L: 0 }, speedsDep: { SUPER: 0, H: 0, M: 0, L: 0 },
      topp: { SUPER: 0, H: 0, M: 0, L: 0 }, topd: { SUPER: 0, H: 0, M: 0, L: 0 }
    })));
    setSelectedRwyId(ids[0] || '');
    setSelectedFaf('FAF');
    setConfiguredBaselineMix({ super: 0, h: 0, m: 0, l: 0 });
    setFilterActiveRwys({});
    setFilterActiveTwys({});
    setFilterActiveWakes({ SUPER: true, H: true, M: true, L: true });
    setFilterOpType('ALL');
    setSearchFilter('');
    setManualOverrides({});
    setColetaTimeOverrides({});
    setObrasConfig({ distanciaArrMetros: 200, distanciaDepMetros: 200, taxiSpeedKt: 20, referenceRwyId: ids[0] || '', runwayDisplacements: {} });
    setRadarNm(3);
    setPistaManual({});
    setModoSistema('INDEPENDENTES');
    const flightColetas = (flights || []).map(convertFlightToColeta);
    setColetas(flightColetas);
    if (reincluir) {
      setExcluidos(flightColetas.map(c => c.id), false);
      setIgnoredColetaIds({});
      setMotivosExclusao({});
    } else {
      setIgnoredColetaIds(prev => Object.fromEntries(Object.entries(prev).filter(([k]) => flightIdSet.has(k))));
      setMotivosExclusao(prev => Object.fromEntries(Object.entries(prev).filter(([k]) => flightIdSet.has(k))));
    }
    // Sem await: offline, o Firestore só confirma quando a conexão voltar (a exclusão fica na fila)
    deleteDoc(estudoRef).catch(err => console.error('Falha ao apagar o estudo salvo', err));
    setEstudoInfo(null);
    referenciaDefinida.current = false;
    setEstudoCarregado(false);
    setTimeout(() => setEstudoCarregado(true), 0);
    setActiveTab('COLETAS');
    setReiniciando(false);
    setShowResetModal(false);
  };

  const fecharModal = () => {
    if (estudoAlterado && !window.confirm('Há alterações no estudo que não foram salvas. Fechar mesmo assim?')) return;
    onClose();
  };

  // Exportar XLSX no formato da planilha de cálculo (fórmulas, gráfico e bases de dados)
  const handleExportXlsx = async () => {
    const norm = (x: string) => x.toUpperCase().replace(/^RWY\s*/i, '');
    const amostras: Record<string, AmostrasCabeceira> = {};
    effectiveRunways.forEach(rwy => {
      const empty = (): Record<WakeCategory, Amostra[]> => ({ SUPER: [], H: [], M: [], L: [] });
      const am: AmostrasCabeceira = { topp: empty(), topd: empty(), tfinal: empty() };
      filteredColetas
        .filter(c => norm(c.runway) === norm(rwy.id) || c.runway === rwy.name)
        .forEach(c => {
          const ovc = coletaTimeOverrides[c.id] || {};
          if (c.toppSec !== undefined && c.toppSec > 0) am.topp[c.esteira].push({ v: c.toppSec, editado: ovc.toppSec !== undefined });
          if (c.topdSec !== undefined && c.topdSec > 0) am.topd[c.esteira].push({ v: c.topdSec, editado: ovc.topdSec !== undefined });
          const tf = getColetaTfinal(c, selectedFaf);
          if (tf !== undefined && tf > 0) {
            const edited = selectedFaf === 'FAF2' ? ovc.faf2Sec !== undefined : selectedFaf === 'FAF1' ? ovc.faf1Sec !== undefined : ovc.omThrSec !== undefined;
            am.tfinal[c.esteira].push({ v: tf, editado: edited });
          }
        });
      amostras[rwy.id] = am;
    });

    const coletasExport: ColetaExport[] = coletas.map(c => {
      const ovc = coletaTimeOverrides[c.id];
      return {
        ...c,
        ...(ovc ? { toppSec: ovc.toppSec ?? c.toppSec, topdSec: ovc.topdSec ?? c.topdSec, faf1Sec: ovc.faf1Sec ?? c.faf1Sec, faf2Sec: ovc.faf2Sec ?? c.faf2Sec, fafSec: ovc.omThrSec ?? c.fafSec, omThrSec: ovc.omThrSec ?? c.omThrSec } : {}),
        incluido: !ignoredColetaIds[c.id],
        motivo: ignoredColetaIds[c.id] ? motivosExclusao[c.id] : undefined
      };
    });

    const fafDist = fafConfigs[selectedFaf]?.distNm;
    try {
      await downloadCapacidadeXlsx({
        icao: icao || 'AD',
        nomeAeroporto,
        radarNm,
        fafLabel: `${selectedFaf === 'FAF' ? 'FAF (OM/THR)' : selectedFaf}${fafDist ? ` ${fafDist} NM` : ''}`,
        mix: effectiveMix,
        runways: effectiveRunways,
        results: runwaysCalculations,
        pistaDe,
        modo: modoSistema,
        sistema: sistemaCompleto,
        overrides: manualOverrides,
        multiPistaIndep,
        amostras,
        coletas: coletasExport
      });
    } catch (err: any) {
      console.error(err);
      alert(`Erro ao gerar a planilha: ${err?.message || err}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 md:p-4 print:hidden">
      {/* Input de arquivo invisível para importação */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept=".xlsx,.xls,.csv"
        className="hidden"
      />

      <div
        className={`bg-surface border border-outline-variant shadow-2xl flex flex-col transition-all duration-200 overflow-hidden ${isFullscreen ? 'w-full h-full rounded-none' : 'w-full max-w-[96vw] h-[92vh] rounded-2xl'
          }`}
      >
        {/* HEADER */}
        <header className="px-5 py-3.5 bg-surface-container border-b border-outline-variant flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 border border-primary/30 rounded-lg text-primary">
              <Cpu size={20} className="animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-label-caps text-base md:text-lg font-bold tracking-wider text-on-surface">
                  METODOLOGIA DE CAPACIDADE DE PISTA
                </h1>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-widest bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                  MCA 100-26 (2025)
                </span>
                {manualCount > 0 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-widest bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                    {manualCount} {manualCount === 1 ? 'VARIÁVEL MANUAL' : 'VARIÁVEIS MANUAIS'}
                  </span>
                )}
                {hasOperationalRestrictions && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-widest bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40 flex items-center gap-1">
                    <ShieldAlert size={11} /> ESTUDO OPERACIONAL ATIVO
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 mt-1 flex-wrap">
                <span className="text-xs font-data-mono font-bold text-primary">
                  {icao} • {nomeAeroporto} ({sistemaPistas})
                </span>
                <button
                  onClick={() => setShowConfigModal(true)}
                  className="px-3 py-1 bg-primary/15 hover:bg-primary/25 text-primary border border-primary/40 hover:border-primary/80 rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
                  title="Customizar Aeródromo, Cabeceiras e Utilização (PU)"
                >
                  <Settings size={13} className="text-primary" />
                  <span>Configurar Aeródromo e Pistas</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end [&>button]:whitespace-nowrap">
            {/* Estudo atual: salvar / reiniciar */}
            <button
              onClick={salvarEstudo}
              disabled={salvandoEstudo || !estudoCarregado}
              className={`relative px-3 py-1.5 border rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${estudoAlterado
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-high hover:bg-surface-container-highest text-primary border-outline-variant'}`}
              title={estudoInfo?.salvoEm
                ? `Estudo salvo em ${new Date(estudoInfo.salvoEm).toLocaleString('pt-BR')}${estudoInfo.salvoPor ? ` por ${estudoInfo.salvoPor}` : ''}`
                : 'Salvar o estado do estudo atual (substitui o estudo salvo anteriormente)'}
            >
              <Save size={14} />
              {salvandoEstudo ? 'SALVANDO...' : estudoAlterado ? 'SALVAR ESTUDO' : 'ESTUDO SALVO'}
              {estudoAlterado && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-surface-container" />}
            </button>
            <button
              onClick={reiniciarEstudo}
              className="px-3 py-1.5 bg-surface-container-high hover:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-outline-variant rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Volta todos os parâmetros do estudo ao padrão e apaga o estudo salvo"
            >
              <RefreshCcw size={14} />
              REINICIAR ESTUDO
            </button>

            {/* Botão Importar Planilha de Coleta */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-primary border border-outline-variant rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Importar planilha de coletas externa (.xlsx, .xls, .csv)"
            >
              <Upload size={14} />
              {isImporting ? 'LENDO...' : 'IMPORTAR PLANILHA'}
            </button>

            {/* Botão Exportar XLSX Completo */}
            <button
              onClick={handleExportXlsx}
              className="px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-emerald-700 dark:text-emerald-400 border border-outline-variant rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Exportar planilha completa (.xlsx) com todas as abas da metodologia"
            >
              <Download size={14} />
              EXPORTAR XLSX
            </button>

            {/* Botão Relatório Executivo Oficial (Parecer Técnico) */}
            <button
              onClick={() => setShowParecerModal(true)}
              className="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 hover:opacity-90 shadow cursor-pointer"
              title="Visualizar e Imprimir o Relatório Executivo Oficial (Parecer Técnico CGNA / DECEA)"
            >
              <FileText size={14} />
              RELATÓRIO EXECUTIVO (PDF)
            </button>

            {/* Botão de Reset de Todos os Overrides */}
            {manualCount > 0 && (
              <button
                onClick={resetAllOverrides}
                className="px-2.5 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Retornar todos os valores para o cálculo automático"
              >
                <RotateCcw size={13} />
                RESET GERAL ({manualCount})
              </button>
            )}

            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
              title={isFullscreen ? 'Restaurar Janela' : 'Tela Cheia'}
            >
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              onClick={fecharModal}
              className="p-1.5 text-on-surface-variant hover:text-error hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
              title="Fechar Metodologia"
            >
              <X size={20} />
            </button>
          </div>
        </header>

        {/* TABS NAVIGATION */}
        <nav className="bg-surface-container-low px-4 border-b border-outline-variant flex items-center gap-1 overflow-x-auto shrink-0 scrollbar-hide">
          <TabButton
            active={activeTab === 'COLETAS'}
            onClick={() => setActiveTab('COLETAS')}
            icon={<FileSpreadsheet size={15} />}
            label="DADOS COLETADOS & FILTROS"
            badge={`${filteredColetas.length} REG`}
          />
          <TabButton
            active={activeTab === 'MIX_PU'}
            onClick={() => setActiveTab('MIX_PU')}
            icon={<Layers size={15} />}
            label="MIX & PU"
            badge={`${(effectiveMix.m * 100).toFixed(0)}% M / ${(effectiveMix.l * 100).toFixed(0)}% L`}
          />
          <TabButton
            active={activeTab === 'PISTAS'}
            onClick={() => setActiveTab('PISTAS')}
            icon={<Plane size={15} />}
            label="DADOS DE PISTA"
            badge={`${effectiveRunways.length} CABECEIRAS`}
          />
          <TabButton
            active={activeTab === 'CALCULOS_RWY'}
            onClick={() => setActiveTab('CALCULOS_RWY')}
            icon={<Sliders size={15} />}
            label="CÁLCULO POR CABECEIRA"
            badge={activeRwyCalc ? `α=${activeRwyCalc.alphaMin.toFixed(2)}m` : '-'}
          />
          <TabButton
            active={activeTab === 'SISTEMA_PARES'}
            onClick={() => setActiveTab('SISTEMA_PARES')}
            icon={<TrendingUp size={15} />}
            label="ALFA/BETA E SISTEMA"
            badge={runwaysCalculations.length > 0 ? `CSP=${systemResult.cspBalanceada}` : '-'}
          />
          <TabButton
            active={activeTab === 'OBRAS'}
            onClick={() => setActiveTab('OBRAS')}
            icon={<Construction size={15} className="text-amber-800 dark:text-amber-400" />}
            label="REDUÇÃO DEVIDO A OBRAS"
            badge={runwaysCalculations.length > 0 ? `ΔCSP=-${obrasResult.perdaCapacidadeTotal}` : '-'}
          />
          <TabButton
            active={activeTab === 'RESUMO'}
            onClick={() => setActiveTab('RESUMO')}
            icon={<BarChart3 size={15} />}
            label="RESUMO GERAL"
            badge={runwaysCalculations.length > 0 ? `80%=${systemResult.csp80Percent.toFixed(0)}` : '-'}
          />
        </nav>

        {effectiveRunways.length === 0 && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 flex items-center justify-between text-xs font-data-mono text-amber-800 dark:text-amber-200 shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="text-amber-800 dark:text-amber-400 shrink-0" />
              <span>
                <strong>Atenção: Nenhuma cabeceira configurada ou detectada.</strong> Importe uma planilha de coletas ou use &quot;Configurar Aeródromo e Pistas&quot; para cadastrar as pistas reais. Nenhum dado fictício é injetado.
              </span>
            </div>
            <button
              onClick={() => setShowConfigModal(true)}
              className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-100 rounded border border-amber-500/40 text-[11px] font-bold cursor-pointer"
            >
              Configurar Pistas
            </button>
          </div>
        )}

        {/* BANNER DE INSTRUÇÕES DE EDIÇÃO INDIVIDUAL E RESET POR CLIQUE DIREITO */}
        <div className="bg-amber-100/90 dark:bg-amber-500/10 border-b border-amber-300 dark:border-amber-500/25 px-4 py-2 flex items-center justify-between text-xs font-data-mono text-amber-950 dark:text-amber-200 shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400 animate-pulse shrink-0"></span>
            <span>
              <strong className="text-amber-950 dark:text-amber-100 font-bold">Edição de Variáveis:</strong> Qualquer variável pode receber valor manual. Valores alterados ficam destacados em amarelo. <strong className="text-amber-950 dark:text-amber-100 font-bold">Clique com o botão direito</strong> sobre qualquer valor alterado (ou no ícone ↺) para restaurar o cálculo automático.
            </span>
          </div>
          {manualCount > 0 && (
            <div className="flex items-center gap-2 shrink-0 ml-3">
              <span className="text-[11px] font-bold text-amber-900 dark:text-amber-300 bg-amber-200/80 dark:bg-amber-500/20 px-2 py-0.5 rounded border border-amber-400 dark:border-amber-500/40">
                {manualCount} {manualCount === 1 ? 'alteração ativa' : 'alterações ativas'}
              </span>
              <button
                onClick={resetAllOverrides}
                className="px-2 py-0.5 bg-amber-200 hover:bg-amber-300 dark:bg-amber-500/20 dark:hover:bg-amber-500/40 border border-amber-400 dark:border-amber-500/50 rounded text-[11px] font-bold text-amber-950 dark:text-amber-100 flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                title="Restaurar todas as variáveis alteradas para os valores automáticos originais"
              >
                <RotateCcw size={11} /> Reset Geral
              </button>
            </div>
          )}
        </div>

        {/* BODY CONTENT */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-surface-container-lowest/50 text-on-surface space-y-6">

          {activeTab === 'COLETAS' && (
            <div className="space-y-6">
              <MetodologiaHelpCard tabKey="COLETAS" />
              <div className="bg-surface-container border border-outline-variant rounded-xl p-4 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                  <div className="flex items-center gap-2">
                    <Filter size={16} className="text-primary" />
                    <h3 className="font-label-caps text-sm font-bold text-primary">
                      FILTROS E ESTUDOS OPERACIONAIS (FECHAMENTO DE PISTA / TWY / ESTEIRA)
                    </h3>
                  </div>
                  {hasOperationalRestrictions && (
                    <button
                      onClick={() => {
                        setFilterActiveRwys({});
                        setFilterActiveTwys({});
                        setFilterActiveWakes({ SUPER: true, H: true, M: true, L: true });
                        setFilterOpType('ALL');
                        setSearchFilter('');
                      }}
                      className="text-xs text-amber-800 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 font-label-caps flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={12} />
                      LIMPAR TODOS OS FILTROS
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs font-data-mono">
                  <div className="p-3 bg-surface-container-lowest border border-outline-variant rounded-lg space-y-2">
                    <span className="font-label-caps text-[11px] font-bold text-primary block">
                      SIMULAR FECHAMENTO DE PISTA:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {studyRunways.map(rwy => {
                        const active = filterActiveRwys[rwy.id] !== false;
                        return (
                          <button
                            key={rwy.id}
                            onClick={() =>
                              setFilterActiveRwys({
                                ...filterActiveRwys,
                                [rwy.id]: !active
                              })
                            }
                            className={`px-2.5 py-1 rounded text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${active
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                              : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40 line-through'
                              }`}
                          >
                            {active ? <CheckSquare size={13} /> : <Square size={13} />}
                            {rwy.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-3 bg-surface-container-lowest border border-outline-variant rounded-lg space-y-2">
                    <span className="font-label-caps text-[11px] font-bold text-primary block">
                      SIMULAR FECHAMENTO DE TWY:
                    </span>
                    <div className="flex flex-wrap gap-1.5 max-h-[85px] overflow-y-auto">
                      {availableTwys.map(twy => {
                        const active = filterActiveTwys[twy] !== false;
                        return (
                          <button
                            key={twy}
                            onClick={() =>
                              setFilterActiveTwys({
                                ...filterActiveTwys,
                                [twy]: !active
                              })
                            }
                            className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${active
                              ? 'bg-surface-container text-on-surface border-outline-variant'
                              : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40 line-through'
                              }`}
                          >
                            TWY {twy}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-3 bg-surface-container-lowest border border-outline-variant rounded-lg space-y-2">
                    <span className="font-label-caps text-[11px] font-bold text-primary block">
                      PROIBIÇÃO DE ESTEIRA:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {WAKE_ORDER.map(w => {
                        const active = filterActiveWakes[w];
                        return (
                          <button
                            key={w}
                            onClick={() =>
                              setFilterActiveWakes({
                                ...filterActiveWakes,
                                [w]: !active
                              })
                            }
                            className={`px-2 py-1 rounded text-xs font-bold border transition-colors cursor-pointer ${active
                              ? 'bg-primary/20 text-primary border-primary/40'
                              : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40 line-through'
                              }`}
                          >
                            {w}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-3 bg-surface-container-lowest border border-outline-variant rounded-lg space-y-2">
                    <span className="font-label-caps text-[11px] font-bold text-primary block">
                      TIPO DE OPERAÇÃO:
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() => setFilterOpType('ALL')}
                        className={`px-2 py-1 text-xs rounded font-bold cursor-pointer ${filterOpType === 'ALL' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-variant'
                          }`}
                      >
                        TODOS
                      </button>
                      <button
                        onClick={() => setFilterOpType('ARR')}
                        className={`px-2 py-1 text-xs rounded font-bold cursor-pointer ${filterOpType === 'ARR' ? 'bg-emerald-500 text-white' : 'bg-surface-container text-on-surface-variant'
                          }`}
                      >
                        ARR
                      </button>
                      <button
                        onClick={() => setFilterOpType('DEP')}
                        className={`px-2 py-1 text-xs rounded font-bold cursor-pointer ${filterOpType === 'DEP' ? 'bg-amber-500 text-white' : 'bg-surface-container text-on-surface-variant'
                          }`}
                      >
                        DEP
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Barra de Seleção de FAF Ativo para C e TFINAL */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-surface-container-high/60 border border-outline-variant rounded-xl text-xs font-data-mono">
                <div className="flex items-center gap-2 flex-wrap">
                  <MapPin size={15} className="text-primary shrink-0" />
                  <span className="font-label-caps font-bold text-primary">
                    FIXO FAF UTILIZADO PARA O CÁLCULO (C / TFINAL / VELOCIDADE):
                  </span>
                  <div className="inline-flex rounded-lg border border-outline-variant bg-surface-container-lowest p-0.5">
                    {(['FAF', 'FAF1', 'FAF2'] as const).map(fafKey => {
                      const dist = fafConfigs[fafKey]?.distNm;
                      const label = fafKey === 'FAF' ? 'FAF (OM/THR)' : fafKey;
                      const distStr = dist ? ` (${dist} NM)` : '';
                      const semDados = fafSemDados(fafKey);
                      return (
                        <button
                          key={fafKey}
                          type="button"
                          disabled={semDados}
                          onClick={() => escolherFaf(fafKey)}
                          className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${
                            selectedFaf === fafKey
                              ? 'bg-primary text-on-primary shadow-xs font-bold'
                              : semDados
                                ? 'text-on-surface-variant/50 cursor-not-allowed line-through'
                                : 'text-on-surface-variant hover:text-primary cursor-pointer'
                          }`}
                          title={semDados
                            ? `Sem tempos coletados para ${label}: não há como calcular a velocidade na final com este fixo`
                            : `Utilizar ${fafDataCount[fafKey]} tempos de ${label}${distStr} como TFINAL para calcular a velocidade de aproximação`}
                        >
                          {label}{distStr}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <span className="text-[11px] text-on-surface-variant">
                  Fixo selecionado alimenta o cálculo de <strong>Va</strong> na aba Dados de Pista
                </span>
              </div>

              <div className="bg-surface-container border border-outline-variant rounded-xl overflow-hidden shadow-sm">
                <div className="px-4 py-2.5 bg-surface-container-high border-b border-outline-variant flex items-center justify-between text-xs font-data-mono">
                  <span className="text-on-surface-variant">
                    Exibindo <strong>{viewColetas.length}</strong> de <strong>{coletas.length}</strong> · no cálculo <strong className="text-emerald-700 dark:text-emerald-400">{filteredColetas.length}</strong> · desmarcados <strong className="text-rose-700 dark:text-rose-400">{excluidosCount}</strong>
                    {Object.keys(invalidReasons).length > 0 && (
                      <> · com alerta <strong className="text-amber-700 dark:text-amber-400">{Object.keys(invalidReasons).length}</strong></>
                    )}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      onClick={() => setExcluidos(viewColetas.map(c => c.id), false)}
                      className="px-2 py-1 rounded border border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-bold cursor-pointer hover:bg-emerald-500/20"
                      title="Marca para o cálculo todos os tráfegos exibidos (respeita busca e filtro ARR/DEP)"
                    >Incluir exibidos</button>
                    <button
                      onClick={() => {
                        const motivo = window.prompt('Motivo da exclusão (opcional):', '');
                        if (motivo === null) return;
                        setExcluidos(viewColetas.map(c => c.id), true, motivo || undefined);
                      }}
                      className="px-2 py-1 rounded border border-rose-600/40 bg-rose-500/10 text-rose-800 dark:text-rose-300 font-bold cursor-pointer hover:bg-rose-500/20"
                      title="Desmarca do cálculo todos os tráfegos exibidos"
                    >Excluir exibidos</button>
                    {Object.keys(invalidReasons).length > 0 && (
                      <button
                        onClick={() => {
                          Object.entries(invalidReasons).forEach(([id, r]) => {
                            if (!ignoredColetaIds[id]) setExcluidos([id], true, `Valor inválido: ${r}`);
                          });
                        }}
                        className="px-2 py-1 rounded border border-amber-600/50 bg-amber-500/10 text-amber-800 dark:text-amber-300 font-bold cursor-pointer hover:bg-amber-500/20"
                        title="Desmarca os tráfegos com alerta, registrando o motivo"
                      >Excluir com alerta</button>
                    )}
                    <input
                      type="text"
                      placeholder="Buscar matrícula, tipo, RWY, data..."
                      value={searchFilter}
                      onChange={e => setSearchFilter(e.target.value)}
                      className="px-2.5 py-1 text-xs font-data-mono rounded border border-outline-variant bg-surface-container-lowest text-on-surface"
                    />
                  </div>
                </div>

                {coletas.length === 0 ? (
                  <div className="p-12 text-center text-on-surface-variant font-data-mono space-y-3">
                    <FileSpreadsheet size={42} className="mx-auto text-primary/40 animate-pulse" />
                    <p className="text-sm font-semibold text-primary">Nenhum dado de coleta cadastrado no estudo.</p>
                    <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                      Clique no botão <strong>"Importar Planilha"</strong> no topo para carregar o arquivo de coletas (.xlsx, .csv), ou insira os parâmetros diretamente nas abas da metodologia.
                    </p>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-2 px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-label-caps font-bold hover:brightness-110 transition-all cursor-pointer shadow-md inline-flex items-center gap-2"
                    >
                      <Upload size={14} /> IMPORTAR PLANILHA DE COLETAS
                    </button>
                  </div>
                ) : (
                <div className="overflow-x-auto max-h-[500px]">
                  <table className="w-full text-left border-collapse text-xs font-data-mono">
                    <thead className="sticky top-0 bg-surface-container-high z-10 border-b border-outline-variant font-label-caps text-[11px] text-on-surface-variant">
                      <tr>
                        <th className="py-2.5 px-2 text-center" title="Marcar/Desmarcar todos os exibidos">
                          <input
                            type="checkbox"
                            className="cursor-pointer accent-emerald-600 w-3.5 h-3.5"
                            checked={viewColetas.length > 0 && viewColetas.every(c => !ignoredColetaIds[c.id])}
                            ref={el => { if (el) el.indeterminate = viewColetas.some(c => ignoredColetaIds[c.id]) && viewColetas.some(c => !ignoredColetaIds[c.id]); }}
                            onChange={e => setExcluidos(viewColetas.map(c => c.id), !e.target.checked)}
                          />
                        </th>
                        <th className="py-2.5 px-3">#</th>
                        <SortableTh {...sortProps} col="matricula" label="MATRÍCULA" />
                        <SortableTh {...sortProps} col="tipo" label="TIPO" />
                        <SortableTh {...sortProps} col="esteira" label="ESTEIRA" />
                        <SortableTh {...sortProps} col="runway" label="RWY" />
                        <SortableTh {...sortProps} col="twy" label="TWY" />
                        <SortableTh {...sortProps} right col="topp" label="TOPP (s)" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" />
                        <SortableTh {...sortProps} right col="faf2" label={<>FAF2 (s) {selectedFaf === 'FAF2' && '★'}</>} className={selectedFaf === 'FAF2' ? 'bg-primary/20 text-primary font-bold border-b-2 border-primary' : 'bg-blue-500/5 text-blue-700 dark:text-blue-300'} />
                        <SortableTh {...sortProps} right col="faf1" label={<>FAF1 (s) {selectedFaf === 'FAF1' && '★'}</>} className={selectedFaf === 'FAF1' ? 'bg-primary/20 text-primary font-bold border-b-2 border-primary' : 'bg-blue-500/5 text-blue-700 dark:text-blue-300'} />
                        <SortableTh {...sortProps} right col="faf" label={<>FAF (s) {selectedFaf === 'FAF' && '★'}</>} className={selectedFaf === 'FAF' ? 'bg-primary/20 text-primary font-bold border-b-2 border-primary' : 'bg-blue-500/10 text-blue-700 dark:text-blue-400'} />
                        <SortableTh {...sortProps} right col="topd" label="TOPD (s)" className="bg-amber-500/10 text-amber-800 dark:text-amber-400" />
                        <SortableTh {...sortProps} col="regra" label="REGRA" />
                        <SortableTh {...sortProps} col="situacao" label="SITUAÇÃO / MOTIVO" />
                        <SortableTh {...sortProps} col="observacao" label="OBSERVAÇÃO" />
                        <SortableTh {...sortProps} col="data" label="DATA" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {sortedColetas.map((c, idx) => {
                        const isIgnored = Boolean(ignoredColetaIds[c.id]);
                        const alerta = invalidReasons[c.id];
                        const origTopp = c.toppSec;
                        const origOmThr = c.omThrSec;
                        const origTopd = c.topdSec;

                        const origFaf2 = c.faf2Sec;
                        const origFaf1 = c.faf1Sec;
                        const effTopp = coletaTimeOverrides[c.id]?.toppSec ?? origTopp;
                        const effFaf2 = coletaTimeOverrides[c.id]?.faf2Sec ?? origFaf2;
                        const effFaf1 = coletaTimeOverrides[c.id]?.faf1Sec ?? origFaf1;
                        const effOmThr = coletaTimeOverrides[c.id]?.omThrSec ?? c.fafSec ?? origOmThr;
                        const effTopd = coletaTimeOverrides[c.id]?.topdSec ?? origTopd;

                        return (
                          <tr
                            key={c.id}
                            className={`hover:bg-surface-container-high/30 transition-opacity ${isIgnored ? 'opacity-50 bg-surface-container-lowest/80' : ''
                              }`}
                          >
                            <td className="py-2 px-2 text-center">
                              <input
                                type="checkbox"
                                checked={!isIgnored}
                                onChange={() => setExcluidos([c.id], !isIgnored)}
                                className="cursor-pointer accent-emerald-600 w-3.5 h-3.5 rounded"
                                title={
                                  isIgnored
                                    ? 'Voo desmarcado. Clique para incluir novamente no cálculo.'
                                    : 'Voo ativo. Clique para desmarcar e ignorar do cálculo.'
                                }
                              />
                            </td>
                            <td className="py-2 px-3 text-on-surface-variant">{idx + 1}</td>
                            <td className={`py-2 px-3 font-bold ${isIgnored ? 'line-through text-on-surface-variant' : 'text-primary'}`}>
                              {c.matricula}
                            </td>
                            <td className="py-2 px-3 font-semibold">{c.tipo}</td>
                            <td className="py-2 px-3">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${c.esteira === 'H'
                                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                  : c.esteira === 'M'
                                    ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                                    : c.esteira === 'SUPER'
                                      ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300'
                                      : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  }`}
                              >
                                {c.esteira}
                              </span>
                            </td>
                            <td className="py-2 px-3">{c.runway}</td>
                            <td className="py-2 px-3 text-on-surface-variant">{c.twy || '-'}</td>
                            {/* TOPP */}
                            <td className="py-1 px-3 text-right bg-emerald-500/5">
                              <EditableVar
                                value={effTopp}
                                autoValue={origTopp}
                                isManual={Boolean(coletaTimeOverrides[c.id]?.toppSec !== undefined)}
                                onChange={val =>
                                  setColetaTimeOverrides(prev => ({
                                    ...prev,
                                    [c.id]: { ...prev[c.id], toppSec: val }
                                  }))
                                }
                                onReset={() =>
                                  setColetaTimeOverrides(prev => {
                                    const next = { ...prev };
                                    if (next[c.id]) {
                                      delete next[c.id].toppSec;
                                      if (Object.keys(next[c.id]).length === 0) delete next[c.id];
                                    }
                                    return next;
                                  })
                                }
                                unit="s"
                                decimals={0}
                                step={1}
                              />
                            </td>
                            {/* FAF2 */}
                            <td className={`py-1 px-3 text-right ${selectedFaf === 'FAF2' ? 'bg-primary/10 font-bold' : 'bg-blue-500/5'}`}>
                              <EditableVar
                                value={effFaf2}
                                autoValue={origFaf2}
                                isManual={Boolean(coletaTimeOverrides[c.id]?.faf2Sec !== undefined)}
                                onChange={val =>
                                  setColetaTimeOverrides(prev => ({
                                    ...prev,
                                    [c.id]: { ...prev[c.id], faf2Sec: val }
                                  }))
                                }
                                onReset={() =>
                                  setColetaTimeOverrides(prev => {
                                    const next = { ...prev };
                                    if (next[c.id]) {
                                      delete next[c.id].faf2Sec;
                                      if (Object.keys(next[c.id]).length === 0) delete next[c.id];
                                    }
                                    return next;
                                  })
                                }
                                unit="s"
                                decimals={0}
                                step={1}
                              />
                            </td>
                            {/* FAF1 */}
                            <td className={`py-1 px-3 text-right ${selectedFaf === 'FAF1' ? 'bg-primary/10 font-bold' : 'bg-blue-500/5'}`}>
                              <EditableVar
                                value={effFaf1}
                                autoValue={origFaf1}
                                isManual={Boolean(coletaTimeOverrides[c.id]?.faf1Sec !== undefined)}
                                onChange={val =>
                                  setColetaTimeOverrides(prev => ({
                                    ...prev,
                                    [c.id]: { ...prev[c.id], faf1Sec: val }
                                  }))
                                }
                                onReset={() =>
                                  setColetaTimeOverrides(prev => {
                                    const next = { ...prev };
                                    if (next[c.id]) {
                                      delete next[c.id].faf1Sec;
                                      if (Object.keys(next[c.id]).length === 0) delete next[c.id];
                                    }
                                    return next;
                                  })
                                }
                                unit="s"
                                decimals={0}
                                step={1}
                              />
                            </td>
                            {/* FAF */}
                            <td className={`py-1 px-3 text-right ${selectedFaf === 'FAF' ? 'bg-primary/10 font-bold' : 'bg-blue-500/5'}`}>
                              <EditableVar
                                value={effOmThr}
                                autoValue={origOmThr}
                                isManual={Boolean(coletaTimeOverrides[c.id]?.omThrSec !== undefined)}
                                onChange={val =>
                                  setColetaTimeOverrides(prev => ({
                                    ...prev,
                                    [c.id]: { ...prev[c.id], omThrSec: val }
                                  }))
                                }
                                onReset={() =>
                                  setColetaTimeOverrides(prev => {
                                    const next = { ...prev };
                                    if (next[c.id]) {
                                      delete next[c.id].omThrSec;
                                      if (Object.keys(next[c.id]).length === 0) delete next[c.id];
                                    }
                                    return next;
                                  })
                                }
                                unit="s"
                                decimals={0}
                                step={1}
                              />
                            </td>
                            {/* TOPD */}
                            <td className="py-1 px-3 text-right bg-amber-500/5">
                              <EditableVar
                                value={effTopd}
                                autoValue={origTopd}
                                isManual={Boolean(coletaTimeOverrides[c.id]?.topdSec !== undefined)}
                                onChange={val =>
                                  setColetaTimeOverrides(prev => ({
                                    ...prev,
                                    [c.id]: { ...prev[c.id], topdSec: val }
                                  }))
                                }
                                onReset={() =>
                                  setColetaTimeOverrides(prev => {
                                    const next = { ...prev };
                                    if (next[c.id]) {
                                      delete next[c.id].topdSec;
                                      if (Object.keys(next[c.id]).length === 0) delete next[c.id];
                                    }
                                    return next;
                                  })
                                }
                                unit="s"
                                decimals={0}
                                step={1}
                              />
                            </td>
                            <td className="py-2 px-3 text-on-surface-variant">{c.regra || 'IFR'}</td>
                            <td className="py-1 px-3 min-w-[180px]">
                              {alerta && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-500/15 border border-amber-500/40 rounded px-1.5 py-0.5 mr-1" title={alerta}>
                                  <AlertTriangle size={10} /> {alerta}
                                </span>
                              )}
                              {isIgnored ? (
                                <input
                                  type="text"
                                  defaultValue={motivosExclusao[c.id] || ''}
                                  placeholder="motivo da exclusão"
                                  onBlur={e => {
                                    const v = e.target.value.trim();
                                    if (v !== (motivosExclusao[c.id] || '')) setExcluidos([c.id], true, v);
                                  }}
                                  className="w-full mt-0.5 px-1.5 py-0.5 text-[11px] rounded border border-rose-500/40 bg-rose-500/5 text-on-surface"
                                />
                              ) : !alerta ? (
                                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">no cálculo</span>
                              ) : null}
                            </td>
                            <td className="py-2 px-3 text-on-surface-variant truncate max-w-[200px]" title={c.observacao}>
                              {c.observacao || '-'}
                            </td>
                            <td className="py-2 px-3 text-on-surface-variant">{c.data || '-'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'MIX_PU' && (
            <div className="space-y-6">
              <MetodologiaHelpCard tabKey="MIX_PU" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-surface-container border border-outline-variant rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between pb-3 border-b border-outline-variant mb-4">
                    <div>
                      <h3 className="font-label-caps text-sm font-bold text-primary flex items-center gap-2">
                        <Layers size={16} />
                        MIX DE AERONAVES (INFORMADO)
                      </h3>
                      <p className="text-[11px] text-on-surface-variant font-body-md">
                        Informe o mix da base oficial (amostra de 1 ano – MCA 100-26, Art. 11). O mix da amostra coletada é só referência.
                      </p>
                    </div>
                    <span className={`text-xs font-data-mono font-bold px-2 py-0.5 rounded border ${Math.abs((effectiveMix.super + effectiveMix.h + effectiveMix.m + effectiveMix.l) - 1) < 0.001
                      ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                      : 'text-amber-800 dark:text-amber-300 bg-amber-500/10 border-amber-500/40'}`}>
                      SOMA: {(
                        (effectiveMix.super + effectiveMix.h + effectiveMix.m + effectiveMix.l) * 100
                      ).toFixed(1)}%
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-outline-variant text-[11px] font-label-caps text-on-surface-variant bg-surface-container-high/40">
                          <th className="py-2.5 px-3">ESTEIRA</th>
                          <th className="py-2.5 px-3">AMOSTRAS</th>
                          <th className="py-2.5 px-3 text-right">MIX DA AMOSTRA (ref.)</th>
                          <th className="py-2.5 px-3 text-right">MIX INFORMADO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60 font-data-mono text-xs">
                        {WAKE_ORDER.map(w => {
                          const autoVal = autoMix[w.toLowerCase() as keyof WakeMix];
                          const effectiveVal = effectiveMix[w.toLowerCase() as keyof WakeMix];
                          const isManual = `mix_${w.toLowerCase()}` in manualOverrides;
                          const count = filteredColetas.filter(c => c.esteira === w).length;

                          return (
                            <tr key={w} className="hover:bg-surface-container-high/30">
                              <td className="py-2.5 px-3 font-bold text-primary">{w}</td>
                              <td className="py-2.5 px-3 text-on-surface-variant">{count}</td>
                              <td className="py-2.5 px-3 text-right text-on-surface-variant">{(sampleMix[w.toLowerCase() as keyof WakeMix] * 100).toFixed(2)}%</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <input
                                    type="number"
                                    step={0.1}
                                    min={0}
                                    max={100}
                                    value={Number((effectiveVal * 100).toFixed(2))}
                                    onChange={e => {
                                      const v = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)) / 100;
                                      setOverride(`mix_${w.toLowerCase()}`, null);
                                      setConfiguredBaselineMix(prev => ({ ...prev, [w.toLowerCase()]: v }));
                                    }}
                                    className="w-24 px-2 py-1 text-right font-bold rounded border border-outline-variant bg-surface-container-lowest text-primary"
                                  />
                                  <span className="text-on-surface-variant">%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-surface-container border border-outline-variant rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between pb-3 border-b border-outline-variant mb-4">
                    <div>
                      <h3 className="font-label-caps text-sm font-bold text-primary flex items-center gap-2">
                        <TrendingUp size={16} />
                        UTILIZAÇÃO RWY (PU)
                      </h3>
                      <p className="text-[11px] text-on-surface-variant font-body-md">
                        Percentual de utilização operacional das cabeceiras
                      </p>
                    </div>
                  </div>

                  {(() => {
                    const grupos = Array.from(new Set(studyRunways.map(r => pistaDe[r.id] || r.id)));
                    const porPista = modoSistema === 'INDEPENDENTES' && grupos.length > 1;
                    const soma = (g?: string) => studyRunways
                      .filter(r => g === undefined || (pistaDe[r.id] || r.id) === g)
                      .reduce((acc, r) => acc + r.pu * 100, 0);
                    const somas = porPista ? grupos.map(g => ({ g, v: soma(g) })) : [{ g: '', v: soma() }];
                    return (
                      <div className="space-y-3">
                        {(porPista ? grupos : ['']).map(g => (
                          <div key={g || 'all'} className="space-y-2">
                            {porPista && <div className="font-label-caps text-[11px] font-bold text-on-surface-variant">PISTA {g}</div>}
                            {studyRunways.filter(r => !porPista || (pistaDe[r.id] || r.id) === g).map(rwy => (
                              <div key={rwy.id} className="p-3 rounded-lg border bg-surface-container-lowest border-outline-variant">
                                <div className="flex items-center justify-between mb-1.5">
                                  <span className="font-label-caps text-xs font-bold text-primary">{rwy.name}</span>
                                  <div className="inline-flex items-center gap-1 font-data-mono text-xs">
                                    <input
                                      type="number"
                                      step={0.1}
                                      min={0}
                                      max={100}
                                      value={Number((rwy.pu * 100).toFixed(2))}
                                      onChange={e => {
                                        setOverride(`pu_${rwy.id}`, null);
                                        handleUpdateRunwayPu(rwy.id, parseFloat(e.target.value) || 0);
                                      }}
                                      className="w-20 px-2 py-1 text-right font-bold rounded border border-outline-variant bg-surface-container text-primary"
                                    />
                                    <span className="text-on-surface-variant">%</span>
                                  </div>
                                </div>
                                <div className="w-full bg-surface-container h-2 rounded-full overflow-hidden">
                                  <div className="bg-primary h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, rwy.pu * 100))}%` }} />
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                          <div className="flex gap-1.5 flex-wrap font-data-mono text-[11px]">
                            {somas.map(sv => {
                              const ok = Math.abs(sv.v - 100) < 0.1;
                              return (
                                <span key={sv.g || 'all'} className={`px-2 py-0.5 rounded border font-bold ${ok
                                  ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                                  : 'border-amber-600/50 bg-amber-500/10 text-amber-800 dark:text-amber-300'}`}>
                                  {sv.g ? `Pista ${sv.g}` : 'Soma'}: {sv.v.toFixed(1)}% {ok ? '✓' : '≠ 100%'}
                                </span>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            onClick={handleDividePuEqually}
                            className="px-2.5 py-1 rounded-md border border-outline-variant text-[11px] font-bold text-on-surface hover:bg-surface-container-high cursor-pointer"
                          >
                            Dividir igualmente
                          </button>
                        </div>
                        <p className="text-[11px] text-on-surface-variant">
                          {porPista ? 'Pistas independentes: o PU de cada pista deve somar 100%.' : 'O PU das cabeceiras deve somar 100%.'} Informe com base no uso real apurado (1 ano).
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'PISTAS' && (
            (!currentRwyParam || !activeRwyCalc) ? (
              <EmptyRunwayState
                onImport={() => fileInputRef.current?.click()}
                onConfig={() => setShowConfigModal(true)}
              />
            ) : (
            <div className="space-y-6">
              <MetodologiaHelpCard tabKey="PISTAS" />
              {/* Seletor de Pista */}
              <div className="flex items-center justify-between bg-surface-container border border-outline-variant p-2.5 rounded-xl">
                <div className="flex items-center gap-2">
                  <span className="font-label-caps text-xs text-on-surface-variant px-2 font-bold">CABECEIRA:</span>
                  {effectiveRunways.map(rwy => (
                    <button
                      key={rwy.id}
                      onClick={() => setSelectedRwyId(rwy.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-label-caps font-bold transition-all cursor-pointer ${selectedRwyId === rwy.id
                        ? 'bg-primary text-on-primary shadow-md'
                        : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
                        }`}
                    >
                      {rwy.name} (PU: {(rwy.pu * 100).toFixed(0)}%)
                    </button>
                  ))}
                  <button
                    onClick={() => setShowConfigModal(true)}
                    className="p-1.5 bg-surface-container-lowest hover:bg-surface-container-highest border border-dashed border-outline-variant rounded-lg text-xs text-on-surface-variant hover:text-primary flex items-center gap-1 cursor-pointer"
                    title="Adicionar ou editar cabeceiras"
                  >
                    <Plus size={13} />
                    NOVA PISTA
                  </button>
                </div>
                <div className="text-xs font-data-mono text-on-surface-variant flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-surface-container-lowest rounded border border-outline-variant text-emerald-700 dark:text-emerald-400 font-bold">
                    C = {currentRwyParam.cNm} NM
                  </span>
                  <span className="px-2 py-0.5 bg-surface-container-lowest rounded border border-outline-variant text-primary font-bold">
                    Vm = {activeRwyCalc.velMediaPonderadaKt.toFixed(0)} kt
                  </span>
                </div>
              </div>

              {/* Tabela Idêntica ao Print 1: DADOS RWY */}
              <div className="bg-surface-container border border-outline-variant rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
                  <h2 className="font-label-caps text-base font-bold text-primary tracking-wide">
                    DADOS {currentRwyParam.name.toUpperCase()}
                  </h2>
                  <span className="text-xs font-data-mono text-on-surface-variant">
                    Valores destacados recebem dados de entrada ou médias operacionais da cabeceira
                  </span>
                </div>

                {/* Tabela Principal */}
                <div className="overflow-x-auto border border-outline-variant rounded-lg">
                  <table className="w-full text-center border-collapse text-xs font-data-mono">
                    <thead>
                      <tr className="bg-surface-container-high font-label-caps text-[11px] text-on-surface-variant border-b border-outline-variant">
                        <th className="py-2.5 px-3 text-left">ESTEIRA</th>
                        <th className="py-2.5 px-3">MIX</th>
                        <th className="py-2.5 px-3 border-l border-outline-variant" colSpan={1}>
                          VELOCIDADE (kt) - ARR
                        </th>
                        <th className="py-2.5 px-3 border-l border-outline-variant" colSpan={2}>
                          TEMPO DE OCUPAÇÃO DE PISTA (s)
                        </th>
                      </tr>
                      <tr className="bg-surface-container-high/60 font-label-caps text-[10px] text-on-surface-variant border-b border-outline-variant">
                        <th></th>
                        <th></th>
                        <th className="py-1.5 px-3 border-l border-outline-variant">ARR</th>
                        <th className="py-1.5 px-3 border-l border-outline-variant">DEP (TOPD)</th>
                        <th className="py-1.5 px-3">ARR (TOPP)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {WAKE_ORDER.map(w => {
                        const mixVal =
                          w === 'SUPER'
                            ? effectiveMix.super
                            : w === 'H'
                              ? effectiveMix.h
                              : w === 'M'
                                ? effectiveMix.m
                                : effectiveMix.l;

                        const isManualSpdArr = `spdArr_${currentRwyParam.id}_${w}` in manualOverrides;
                        const isManualTopp = `topp_${currentRwyParam.id}_${w}` in manualOverrides;
                        const isManualTopd = `topd_${currentRwyParam.id}_${w}` in manualOverrides;
                        const baseRwy = studyRunways.find(s => s.id === currentRwyParam.id) || currentRwyParam;

                        return (
                          <tr key={w} className="hover:bg-surface-container-high/30">
                            <td className="py-2.5 px-3 font-bold text-left text-primary">{w}</td>
                            <td className="py-2.5 px-3 font-semibold text-on-surface">
                              {(mixVal * 100).toFixed(2)}%
                            </td>
                            <td className="py-2 px-3 border-l border-outline-variant">
                              <EditableVar
                                value={currentRwyParam.speedsArr[w]}
                                autoValue={autoRunwayParams[currentRwyParam.id]?.speedsArr[w] ?? baseRwy.speedsArr[w]}
                                isManual={isManualSpdArr}
                                onChange={val => setOverride(`spdArr_${currentRwyParam.id}_${w}`, val)}
                                onReset={() => setOverride(`spdArr_${currentRwyParam.id}_${w}`, null)}
                                unit="kt"
                                decimals={0}
                                step={1}
                              />
                            </td>
                            <td className="py-2 px-3 border-l border-outline-variant">
                              <EditableVar
                                value={currentRwyParam.topd[w]}
                                autoValue={autoRunwayParams[currentRwyParam.id]?.topd[w] ?? baseRwy.topd[w]}
                                isManual={isManualTopd}
                                onChange={val => setOverride(`topd_${currentRwyParam.id}_${w}`, val)}
                                onReset={() => setOverride(`topd_${currentRwyParam.id}_${w}`, null)}
                                unit="s"
                                decimals={1}
                                step={0.5}
                              />
                            </td>
                            <td className="py-2 px-3">
                              <EditableVar
                                value={currentRwyParam.topp[w]}
                                autoValue={autoRunwayParams[currentRwyParam.id]?.topp[w] ?? baseRwy.topp[w]}
                                isManual={isManualTopp}
                                onChange={val => setOverride(`topp_${currentRwyParam.id}_${w}`, val)}
                                onReset={() => setOverride(`topp_${currentRwyParam.id}_${w}`, null)}
                                unit="s"
                                decimals={1}
                                step={0.5}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Linha C (NM) e Vm (kt) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-emerald-500/5 border border-emerald-500/30 rounded-lg text-xs font-data-mono">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between px-2 gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">C - COMPRIMENTO DE APROXIMAÇÃO FINAL:</span>
                        <div className="inline-flex rounded-md border border-emerald-500/40 bg-surface-container-high/60 p-0.5">
                          {(['FAF', 'FAF1', 'FAF2'] as const).map(fKey => (
                            <button
                              key={fKey}
                              type="button"
                              onClick={() => setSelectedFaf(fKey)}
                              className={`px-2 py-0.5 text-[10px] font-bold rounded cursor-pointer transition-colors ${
                                selectedFaf === fKey
                                  ? 'bg-emerald-500 text-white shadow-xs'
                                  : 'text-on-surface-variant hover:text-emerald-700 dark:hover:text-emerald-300'
                              }`}
                              title={`Calcular velocidades na aproximação a partir de ${fKey}`}
                            >
                              {fKey === 'FAF' ? 'FAF (OM/THR)' : fKey}
                            </button>
                          ))}
                        </div>
                      </div>
                      <span className="text-[10px] text-on-surface-variant block">
                        Distância do fixo {selectedFaf === 'FAF' ? 'FAF/OM' : selectedFaf} até a cabeceira (THR)
                      </span>
                    </div>
                    <EditableVar
                      value={currentRwyParam.cNm}
                      autoValue={activeFafDistNm || (studyRunways.find(s => s.id === currentRwyParam.id)?.cNm ?? currentRwyParam.cNm)}
                      isManual={`c_${currentRwyParam.id}` in manualOverrides}
                      onChange={val => setOverride(`c_${currentRwyParam.id}`, val)}
                      onReset={() => setOverride(`c_${currentRwyParam.id}`, null)}
                      unit="NM"
                      decimals={1}
                      step={0.1}
                    />
                  </div>
                  <div className="flex items-center justify-between px-2 md:border-l border-emerald-500/20">
                    <div>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">Vm - VELOCIDADE MÉDIA PONDERADA:</span>
                      <span className="text-[10px] text-on-surface-variant block">Média ponderada na aproximação: Σ(pi · Vi)</span>
                    </div>
                    <EditableVar
                      value={activeRwyCalc.velMediaPonderadaKt}
                      autoValue={baseActiveRwyCalc.velMediaPonderadaKt}
                      isManual={`vm_${currentRwyParam.id}` in manualOverrides}
                      onChange={val => setOverride(`vm_${currentRwyParam.id}`, val)}
                      onReset={() => setOverride(`vm_${currentRwyParam.id}`, null)}
                      unit="kt"
                      decimals={1}
                      step={1}
                    />
                  </div>
                </div>

                {/* FATOR K (Ki) E BUFFER 2A1D DA CABECEIRA */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 pt-2">
                  <div className="border border-outline-variant bg-surface-container-low rounded-xl p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                      <div>
                        <h3 className="font-label-caps text-xs font-bold text-primary flex items-center gap-1.5">
                          <Activity size={14} /> FATOR K (Ki) - SEPARAÇÃO NECESSÁRIA 2A1D
                        </h3>
                        <p className="text-[10px] text-on-surface-variant font-data-mono mt-0.5">
                          Ki = [MAX(TOPD, TOPP) · Va] / 3600 (em Milhas Náuticas)
                        </p>
                      </div>
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-primary/10 text-primary border border-primary/30 rounded">
                        MCA 100-26 (2025)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {WAKE_ORDER.map(w => {
                        const isManualK = `fatorK_${currentRwyParam.id}_${w}` in manualOverrides;
                        return (
                          <div key={w} className="p-2.5 bg-surface-container rounded-lg border border-outline-variant text-center space-y-1">
                            <span className="text-[10px] font-bold text-on-surface-variant block">K ({w})</span>
                            <div className="flex justify-center">
                              <EditableVar
                                value={activeRwyCalc.fatorK[w]}
                                autoValue={baseActiveRwyCalc.fatorK[w]}
                                isManual={isManualK}
                                onChange={val => setOverride(`fatorK_${currentRwyParam.id}_${w}`, val)}
                                onReset={() => setOverride(`fatorK_${currentRwyParam.id}_${w}`, null)}
                                unit="NM"
                                decimals={2}
                                step={0.05}
                              />
                            </div>
                            <span className="text-[9px] text-on-surface-variant block">
                              TOP: {Math.max(currentRwyParam.topd[w], currentRwyParam.topp[w]).toFixed(0)}s
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-on-surface-variant/90 leading-relaxed italic border-t border-outline-variant/60 pt-2">
                      * Conforme a metodologia atualizada da MCA 100-26, o Fator K converte o tempo de ocupação de pista em distância de separação radar (NM), calculando diretamente a separação necessária e o buffer da operação 2A1D, sem necessidade de buffers empíricos adicionais.
                    </p>
                  </div>

                  <div className="border border-outline-variant bg-surface-container-low rounded-xl p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                      <h3 className="font-label-caps text-xs font-bold text-purple-700 dark:text-purple-400 flex items-center gap-1.5">
                        <TrendingUp size={14} /> BUFFER 2A1D DA CABECEIRA ({currentRwyParam.name})
                      </h3>
                      <span className="text-xs font-data-mono font-bold text-purple-700 dark:text-purple-300">
                        b = {activeRwyCalc.bMin.toFixed(2)} min
                      </span>
                    </div>

                    <div className="space-y-2 font-data-mono text-xs">
                      <div className="flex justify-between items-center py-1 border-b border-outline-variant/60">
                        <span className="text-on-surface-variant">Separação Média Requerida (Sb):</span>
                        <span className="font-bold text-primary">{activeRwyCalc.sbNm.toFixed(2)} NM</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-outline-variant/60">
                        <span className="text-on-surface-variant">Intervalo entre Pousos Sb(Min):</span>
                        <span className="font-bold text-primary">{activeRwyCalc.sbMin.toFixed(2)} min ({activeRwyCalc.sbSec.toFixed(0)}s)</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-outline-variant/60">
                        <span className="text-on-surface-variant">Buffer 2A1D (b = Sb - max(α, β)):</span>
                        <span className="font-bold text-purple-700 dark:text-purple-400">{activeRwyCalc.bMin.toFixed(2)} min ({activeRwyCalc.bSec.toFixed(1)}s)</span>
                      </div>
                      <div className="flex justify-between items-center py-1.5 bg-emerald-500/10 px-2.5 rounded border border-emerald-500/30">
                        <span className="font-bold text-emerald-700 dark:text-emerald-300 text-[11px]">Capacidade Mista de Pousos (A = 60 / (MÁX(α; β) + b)):</span>
                        <span className="font-bold text-emerald-800 dark:text-emerald-200 text-sm">{activeRwyCalc.capMistaPousos} pousos/h</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            )
          )}

          {activeTab === 'CALCULOS_RWY' && (
            (!currentRwyParam || !activeRwyCalc) ? (
              <EmptyRunwayState
                onImport={() => fileInputRef.current?.click()}
                onConfig={() => setShowConfigModal(true)}
              />
            ) : (
            <div className="space-y-6">
              <MetodologiaHelpCard tabKey="CALCULOS_RWY" />
              {/* Seletor de Pista */}
              <div className="flex items-center justify-between bg-surface-container border border-outline-variant p-2.5 rounded-xl">
                <div className="flex items-center gap-2">
                  <span className="font-label-caps text-xs text-on-surface-variant px-2 font-bold">CABECEIRA:</span>
                  {effectiveRunways.map(rwy => (
                    <button
                      key={rwy.id}
                      onClick={() => setSelectedRwyId(rwy.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-label-caps font-bold transition-all cursor-pointer ${selectedRwyId === rwy.id
                        ? 'bg-primary text-on-primary shadow-md'
                        : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
                        }`}
                    >
                      {rwy.name}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-4 text-xs font-data-mono">
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                    α = {activeRwyCalc.alphaSec.toFixed(0)}s ({activeRwyCalc.alphaMin.toFixed(2)} min) → A = {activeRwyCalc.capArrHora}
                  </span>
                  <span className="text-amber-800 dark:text-amber-400 font-bold">
                    β = {activeRwyCalc.betaSec.toFixed(0)}s ({activeRwyCalc.betaMin.toFixed(2)} min) → D = {activeRwyCalc.capDepHora}
                  </span>
                </div>
              </div>

              {/* Lado a Lado: CÁLCULO DO α e CÁLCULO DO β (TOTALMENTE EDITÁVEL COM BOTÃO DIREITO PARA RESTAURAR) */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* BLOCO CÁLCULO DO α */}
                <div className="bg-surface-container border border-outline-variant rounded-xl p-4 shadow-sm space-y-4">
                  <div className="text-center pb-2 border-b border-outline-variant">
                    <h3 className="font-label-caps text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      CÁLCULO DO α ({activeRwyCalc.runwayName})
                    </h3>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                      <span className="font-label-caps text-[11px] text-on-surface-variant font-bold">
                        Sij (NM) = MÁX(esteira; mínimo radar) – editável célula a célula:
                      </span>
                      <RadarToggle value={radarNm} onChange={changeRadarNm} />
                    </div>
                    <EditableMatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.sij}
                      autoData={baseActiveRwyCalc.sij}
                      manualKeys={Object.fromEntries(
                        WAKE_ORDER.flatMap((_, i) =>
                          WAKE_ORDER.map((__, j) => [`${i}_${j}`, `sij_${currentRwyParam.id}_${i}_${j}` in manualOverrides])
                        )
                      )}
                      onChangeCell={(i, j, val) => setOverride(`sij_${currentRwyParam.id}_${i}_${j}`, val)}
                      onResetCell={(i, j) => setOverride(`sij_${currentRwyParam.id}_${i}_${j}`, null)}
                      formatDecimals={0}
                      unit="NM"
                      step={1}
                    />
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Tij - Tempos de Separação de Aproximação (segundos - Editável):
                    </span>
                    <EditableMatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.tijArr}
                      autoData={baseActiveRwyCalc.tijArr}
                      manualKeys={Object.fromEntries(
                        WAKE_ORDER.flatMap((_, i) =>
                          WAKE_ORDER.map((__, j) => [`${i}_${j}`, `tijArr_${currentRwyParam.id}_${i}_${j}` in manualOverrides])
                        )
                      )}
                      onChangeCell={(i, j, val) => setOverride(`tijArr_${currentRwyParam.id}_${i}_${j}`, val)}
                      onResetCell={(i, j) => setOverride(`tijArr_${currentRwyParam.id}_${i}_${j}`, null)}
                      formatDecimals={0}
                      unit="s"
                      step={1}
                    />
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Pij (Probabilidade pi × pj - Editável):
                    </span>
                    <EditableMatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.pij}
                      autoData={baseActiveRwyCalc.pij}
                      manualKeys={Object.fromEntries(
                        WAKE_ORDER.flatMap((_, i) =>
                          WAKE_ORDER.map((__, j) => [`${i}_${j}`, `pij_${currentRwyParam.id}_${i}_${j}` in manualOverrides])
                        )
                      )}
                      onChangeCell={(i, j, val) => setOverride(`pij_${currentRwyParam.id}_${i}_${j}`, val)}
                      onResetCell={(i, j) => setOverride(`pij_${currentRwyParam.id}_${i}_${j}`, null)}
                      formatDecimals={1}
                      isPercentage={true}
                      step={0.01}
                    />
                  </div>

                  <div className="pt-2 text-xs font-data-mono">
                    <div className="flex border border-outline-variant rounded-lg overflow-hidden">
                      <div className="bg-surface-container-high px-3 py-2 flex items-center justify-center font-bold text-emerald-700 dark:text-emerald-400 text-lg">
                        α
                      </div>
                      <div className="p-2 flex-1 bg-surface-container-high/40 text-on-surface font-bold space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-on-surface-variant">α (segundos):</span>
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{(activeRwyCalc.alphaMin * 60).toFixed(1)}s</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-on-surface-variant">α (minutos):</span>
                          <EditableVar
                            value={activeRwyCalc.alphaMin}
                            autoValue={baseActiveRwyCalc.alphaMin}
                            isManual={`alphaMin_${currentRwyParam.id}` in manualOverrides}
                            onChange={val => setOverride(`alphaMin_${currentRwyParam.id}`, val)}
                            onReset={() => setOverride(`alphaMin_${currentRwyParam.id}`, null)}
                            unit="min"
                            decimals={2}
                            step={0.05}
                          />
                        </div>
                      </div>
                      <div className="bg-surface-container-high px-3 py-2 flex items-center justify-center font-bold text-primary text-xs font-label-caps">
                        A (CAP. EXCLUSIVA)
                      </div>
                      <div className="bg-emerald-500/20 px-3 py-2 flex items-center justify-center font-bold text-emerald-700 dark:text-emerald-300 text-lg font-data-mono">
                        <EditableVar
                          value={activeRwyCalc.capArrHora}
                          autoValue={baseActiveRwyCalc.capArrHora}
                          isManual={`capArrHora_${currentRwyParam.id}` in manualOverrides}
                          onChange={val => setOverride(`capArrHora_${currentRwyParam.id}`, val)}
                          onReset={() => setOverride(`capArrHora_${currentRwyParam.id}`, null)}
                          unit="pousos/h"
                          decimals={0}
                          step={1}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* BLOCO CÁLCULO DO β */}
                <div className="bg-surface-container border border-outline-variant rounded-xl p-4 shadow-sm space-y-4">
                  <div className="text-center pb-2 border-b border-outline-variant">
                    <h3 className="font-label-caps text-sm font-bold text-amber-800 dark:text-amber-400">
                      CÁLCULO DO β ({activeRwyCalc.runwayName})
                    </h3>
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Tij base de decolagem (s) – MCA 3.2 / Doc 4444 / ICA 100-37 – editável:
                    </span>
                    <EditableMatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={WAKE_ORDER.map((_, i) => WAKE_ORDER.map((__, j) => {
                        const k = `tijDepBase_${currentRwyParam.id}_${i}_${j}`;
                        return k in manualOverrides ? manualOverrides[k] : DEFAULT_TIJ_DEP[i][j];
                      }))}
                      autoData={DEFAULT_TIJ_DEP}
                      manualKeys={Object.fromEntries(
                        WAKE_ORDER.flatMap((_, i) =>
                          WAKE_ORDER.map((__, j) => [`${i}_${j}`, `tijDepBase_${currentRwyParam.id}_${i}_${j}` in manualOverrides])
                        )
                      )}
                      onChangeCell={(i, j, val) => setOverride(`tijDepBase_${currentRwyParam.id}_${i}_${j}`, val)}
                      onResetCell={(i, j) => setOverride(`tijDepBase_${currentRwyParam.id}_${i}_${j}`, null)}
                      formatDecimals={0}
                      unit="s"
                      step={10}
                    />
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Tij DEP - Tempos de Separação de Decolagem (segundos - Editável):
                    </span>
                    <EditableMatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.tijDep}
                      autoData={baseActiveRwyCalc.tijDep}
                      manualKeys={Object.fromEntries(
                        WAKE_ORDER.flatMap((_, i) =>
                          WAKE_ORDER.map((__, j) => [`${i}_${j}`, `tijDep_${currentRwyParam.id}_${i}_${j}` in manualOverrides])
                        )
                      )}
                      onChangeCell={(i, j, val) => setOverride(`tijDep_${currentRwyParam.id}_${i}_${j}`, val)}
                      onResetCell={(i, j) => setOverride(`tijDep_${currentRwyParam.id}_${i}_${j}`, null)}
                      formatDecimals={0}
                      unit="s"
                      step={1}
                    />
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Pij (Probabilidade pi × pj - Editável):
                    </span>
                    <EditableMatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.pij}
                      autoData={baseActiveRwyCalc.pij}
                      manualKeys={Object.fromEntries(
                        WAKE_ORDER.flatMap((_, i) =>
                          WAKE_ORDER.map((__, j) => [`${i}_${j}`, `pij_${currentRwyParam.id}_${i}_${j}` in manualOverrides])
                        )
                      )}
                      onChangeCell={(i, j, val) => setOverride(`pij_${currentRwyParam.id}_${i}_${j}`, val)}
                      onResetCell={(i, j) => setOverride(`pij_${currentRwyParam.id}_${i}_${j}`, null)}
                      formatDecimals={1}
                      isPercentage={true}
                      step={0.01}
                    />
                  </div>

                  <div className="pt-2 text-xs font-data-mono">
                    <div className="flex border border-outline-variant rounded-lg overflow-hidden">
                      <div className="bg-surface-container-high px-3 py-2 flex items-center justify-center font-bold text-amber-800 dark:text-amber-400 text-lg">
                        β
                      </div>
                      <div className="p-2 flex-1 bg-surface-container-high/40 text-on-surface font-bold space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-on-surface-variant">β (segundos):</span>
                          <span className="text-xs font-bold text-amber-800 dark:text-amber-300">{(activeRwyCalc.betaMin * 60).toFixed(1)}s</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-on-surface-variant">β (minutos):</span>
                          <EditableVar
                            value={activeRwyCalc.betaMin}
                            autoValue={baseActiveRwyCalc.betaMin}
                            isManual={`betaMin_${currentRwyParam.id}` in manualOverrides}
                            onChange={val => setOverride(`betaMin_${currentRwyParam.id}`, val)}
                            onReset={() => setOverride(`betaMin_${currentRwyParam.id}`, null)}
                            unit="min"
                            decimals={2}
                            step={0.05}
                          />
                        </div>
                      </div>
                      <div className="bg-surface-container-high px-3 py-2 flex items-center justify-center font-bold text-primary text-xs font-label-caps">
                        D (CAP. EXCLUSIVA)
                      </div>
                      <div className="bg-amber-500/20 px-3 py-2 flex items-center justify-center font-bold text-amber-800 dark:text-amber-300 text-lg font-data-mono">
                        <EditableVar
                          value={activeRwyCalc.capDepHora}
                          autoValue={baseActiveRwyCalc.capDepHora}
                          isManual={`capDepHora_${currentRwyParam.id}` in manualOverrides}
                          onChange={val => setOverride(`capDepHora_${currentRwyParam.id}`, val)}
                          onReset={() => setOverride(`capDepHora_${currentRwyParam.id}`, null)}
                          unit="dep/h"
                          decimals={0}
                          step={1}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            )
          )}

          {activeTab === 'SISTEMA_PARES' && (
            (runwaysCalculations.length === 0 || !activeRwyCalc) ? (
              <EmptyRunwayState
                onImport={() => fileInputRef.current?.click()}
                onConfig={() => setShowConfigModal(true)}
              />
            ) : (
            <div className="space-y-6">
              <MetodologiaHelpCard tabKey="SISTEMA_PARES" />
              {/* Seletor de Cabeceira para Análise 2A1D */}
              <div className="flex items-center justify-between bg-surface-container border border-outline-variant p-2.5 rounded-xl">
                <div className="flex items-center gap-2">
                  <span className="font-label-caps text-xs text-on-surface-variant px-2 font-bold">DETALHAMENTO 2A1D DA CABECEIRA:</span>
                  {effectiveRunways.map(rwy => (
                    <button
                      key={rwy.id}
                      onClick={() => setSelectedRwyId(rwy.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-label-caps font-bold transition-all cursor-pointer ${selectedRwyId === rwy.id
                        ? 'bg-primary text-on-primary shadow-md'
                        : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
                        }`}
                    >
                      {rwy.name}
                    </button>
                  ))}
                </div>
                <div className="text-xs font-data-mono text-purple-700 dark:text-purple-400 font-bold">
                  Buffer b = {activeRwyCalc.bMin.toFixed(2)} min ({activeRwyCalc.bSec.toFixed(1)}s)
                </div>
              </div>

              {/* BLOCO CÁLCULOS 2A1D */}
              <div className="bg-surface-container border border-outline-variant rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
                  <h3 className="font-label-caps text-sm font-bold text-purple-700 dark:text-purple-400 flex items-center gap-2">
                    <Activity size={16} />
                    CÁLCULOS DO BUFFER 2A1D ({activeRwyCalc.runwayName})
                  </h3>
                  <div className="flex items-center gap-4 text-xs font-data-mono">
                    <span><strong>KH:</strong> {activeRwyCalc.fatorK.H.toFixed(2)} NM</span>
                    <span><strong>KM:</strong> {activeRwyCalc.fatorK.M.toFixed(2)} NM</span>
                    <span><strong>KL:</strong> {activeRwyCalc.fatorK.L.toFixed(2)} NM</span>
                    <span className="text-primary font-bold"><strong>Vm:</strong> {activeRwyCalc.velMediaPonderadaKt.toFixed(0)} kt</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <span className="font-label-caps text-xs text-on-surface-variant font-bold block mb-1">
                      Matriz Sijb (Espaçamento em Milhas para 2A1D - Editável):
                    </span>
                    <EditableMatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.sijb}
                      autoData={baseActiveRwyCalc.sijb}
                      manualKeys={Object.fromEntries(
                        WAKE_ORDER.flatMap((_, i) =>
                          WAKE_ORDER.map((__, j) => [`${i}_${j}`, `sijb_${currentRwyParam.id}_${i}_${j}` in manualOverrides])
                        )
                      )}
                      onChangeCell={(i, j, val) => setOverride(`sijb_${currentRwyParam.id}_${i}_${j}`, val)}
                      onResetCell={(i, j) => setOverride(`sijb_${currentRwyParam.id}_${i}_${j}`, null)}
                      formatDecimals={2}
                      unit="NM"
                      step={0.05}
                    />
                  </div>

                  <div className="flex flex-col justify-center space-y-3 bg-surface-container-lowest p-4 rounded-xl border border-outline-variant font-data-mono text-xs">
                    <div className="flex justify-between items-center py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant">Separação Média Sb:</span>
                      <EditableVar
                        value={activeRwyCalc.sbNm}
                        autoValue={baseActiveRwyCalc.sbNm}
                        isManual={`sbNm_${currentRwyParam.id}` in manualOverrides}
                        onChange={val => setOverride(`sbNm_${currentRwyParam.id}`, val)}
                        onReset={() => setOverride(`sbNm_${currentRwyParam.id}`, null)}
                        unit="NM"
                        decimals={2}
                        step={0.05}
                      />
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant">Tempo de Separação Sb (Min):</span>
                      <EditableVar
                        value={activeRwyCalc.sbMin}
                        autoValue={baseActiveRwyCalc.sbMin}
                        isManual={`sbMin_${currentRwyParam.id}` in manualOverrides}
                        onChange={val => setOverride(`sbMin_${currentRwyParam.id}`, val)}
                        onReset={() => setOverride(`sbMin_${currentRwyParam.id}`, null)}
                        unit="min"
                        decimals={2}
                        step={0.05}
                      />
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant">Buffer 2A1D (b = Sb − MÁX(α; β)):</span>
                      <EditableVar
                        value={activeRwyCalc.bMin}
                        autoValue={baseActiveRwyCalc.bMin}
                        isManual={`bMin_${currentRwyParam.id}` in manualOverrides}
                        onChange={val => setOverride(`bMin_${currentRwyParam.id}`, val)}
                        onReset={() => setOverride(`bMin_${currentRwyParam.id}`, null)}
                        unit="min"
                        decimals={2}
                        step={0.05}
                      />
                    </div>
                    <div className="flex justify-between items-center py-2 bg-emerald-500/10 px-3 rounded text-emerald-700 dark:text-emerald-300 font-bold text-sm">
                      <span>Capacidade 2A1D Pousos (A = 60 / (MÁX(α; β) + b)):</span>
                      <EditableVar
                        value={activeRwyCalc.capMistaPousos}
                        autoValue={baseActiveRwyCalc.capMistaPousos}
                        isManual={`capMista_${currentRwyParam.id}` in manualOverrides}
                        onChange={val => setOverride(`capMista_${currentRwyParam.id}`, val)}
                        onReset={() => setOverride(`capMista_${currentRwyParam.id}`, null)}
                        unit="pousos/h"
                        decimals={0}
                        step={1}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Pistas físicas e modo do sistema */}
              <div className="bg-surface-container border border-outline-variant rounded-xl p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-label-caps text-sm font-bold text-primary">PISTAS E SISTEMA DE PISTAS</h3>
                  {sistemaCompleto.pistas.length > 1 && (
                    <button
                      type="button"
                      onClick={() => { setCfgTab('RWY'); setShowConfigModal(true); }}
                      className="text-[11px] font-data-mono text-on-surface-variant hover:text-primary cursor-pointer"
                      title="Alterar em Configurar Aeródromo e Pistas"
                    >
                      Pistas <strong className="text-primary">{modoSistema === 'INDEPENDENTES' ? 'independentes (soma)' : 'dependentes (ponderação única)'}</strong> · alterar
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto border border-outline-variant rounded-lg">
                  <table className="w-full text-center border-collapse text-xs font-data-mono">
                    <thead>
                      <tr className="bg-surface-container-high text-on-surface-variant font-label-caps text-[11px] border-b border-outline-variant">
                        <th className="py-2 px-3 text-left">PISTA</th>
                        <th className="py-2 px-3">CABECEIRAS (PU)</th>
                        <th className="py-2 px-3">alfabeta</th>
                        <th className="py-2 px-3">buffer</th>
                        <th className="py-2 px-3">A</th>
                        <th className="py-2 px-3">D</th>
                        <th className="py-2 px-3">CSP</th>
                        <th className="py-2 px-3">80%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {sistemaCompleto.pistas.map(p => (
                        <tr key={p.pistaId}
                          onClick={() => setSelectedPistaId(p.pistaId)}
                          className={`cursor-pointer hover:bg-surface-container-high/40 ${viewPista?.pistaId === p.pistaId ? 'bg-primary/10' : ''}`}>
                          <td className="py-2 px-3 text-left font-bold text-primary">PISTA {p.pistaId}</td>
                          <td className="py-2 px-3">{p.cabeceiras.map(c => `${c} (${((runwaysCalculations.find(r => r.runwayId === c)?.pu || 0) * 100).toFixed(0)}%)`).join(' · ')}</td>
                          <td className="py-2 px-3">{p.result.alfabetaGlobalMin.toFixed(2)}</td>
                          <td className="py-2 px-3">{p.result.bufferGlobalMin.toFixed(2)}</td>
                          <td className="py-2 px-3 font-bold">{p.result.capBalanceadaArr}</td>
                          <td className="py-2 px-3 font-bold">{p.result.capBalanceadaDep}</td>
                          <td className="py-2 px-3 font-bold">{p.result.cspBalanceada}</td>
                          <td className="py-2 px-3">{p.result.csp80Percent}</td>
                        </tr>
                      ))}
                      {sistemaCompleto.pistas.length > 1 && (
                        <tr className="bg-surface-container-high font-bold border-t border-outline-variant">
                          <td className="py-2 px-3 text-left">SISTEMA</td>
                          <td className="py-2 px-3 text-[11px] text-on-surface-variant">{modoSistema === 'INDEPENDENTES' ? 'soma das pistas' : 'ponderação única'}</td>
                          <td className="py-2 px-3">{modoSistema === 'DEPENDENTES' ? systemResult.alfabetaGlobalMin.toFixed(2) : '—'}</td>
                          <td className="py-2 px-3">{modoSistema === 'DEPENDENTES' ? systemResult.bufferGlobalMin.toFixed(2) : '—'}</td>
                          <td className="py-2 px-3">{systemResult.capBalanceadaArr}</td>
                          <td className="py-2 px-3">{systemResult.capBalanceadaDep}</td>
                          <td className="py-2 px-3 text-primary">{systemResult.cspBalanceada}</td>
                          <td className="py-2 px-3">{systemResult.csp80Percent}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {multiPistaIndep && (
                  <p className="text-[11px] text-on-surface-variant font-data-mono">
                    Detalhamento abaixo: <strong>PISTA {viewPista?.pistaId}</strong> (clique em uma linha para trocar). As cabeceiras são agrupadas pela oposta; ajuste em Configurar Aeródromo e Pistas.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-surface-container border border-outline-variant rounded-xl p-5 shadow-sm space-y-4">
                  <h3 className="font-label-caps text-base font-bold text-primary">
                    ALFA/BETA e buffer do Sistema ({icao})
                  </h3>

                  <div className="overflow-x-auto border border-outline-variant rounded-lg">
                    <table className="w-full text-center border-collapse text-xs font-data-mono">
                      <thead>
                        <tr className="bg-surface-container-high text-on-surface-variant font-label-caps text-[11px] border-b border-outline-variant">
                          <th className="py-2 px-3 text-left">PISTA</th>
                          <th className="py-2 px-3">MÁX(α; β) (min)</th>
                          <th className="py-2 px-3">PU</th>
                          <th className="py-2 px-3">buffer (min)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60">
                        {viewRunways.map(r => (
                          <tr key={r.runwayId} className="hover:bg-surface-container-high/30">
                            <td className="py-2.5 px-3 text-left font-bold text-primary">{r.runwayName}</td>
                            <td className="py-2.5 px-3">{Math.max(r.alphaMin, r.betaMin).toFixed(2)}</td>
                            <td className="py-2.5 px-3 font-semibold text-emerald-700 dark:text-emerald-400">{(r.pu * 100).toFixed(0)}%</td>
                            <td className="py-2.5 px-3 text-purple-700 dark:text-purple-300">{r.bMin.toFixed(2)}</td>
                          </tr>
                        ))}
                        <tr className="bg-surface-container-high font-bold border-t border-outline-variant">
                          <td className="py-2 px-3 text-left">alfabeta / buffer</td>
                          <td className="py-1 px-3 text-emerald-700 dark:text-emerald-400">
                            <EditableVar
                              value={viewSys.alphaGlobalMin}
                              autoValue={baseViewSys.alphaGlobalMin}
                              isManual={sysKey('alfabetaGlobalMin') in manualOverrides}
                              onChange={val => setOverride(sysKey('alfabetaGlobalMin'), val)}
                              onReset={() => setOverride(sysKey('alfabetaGlobalMin'), null)}
                              unit="min"
                              decimals={2}
                              step={0.05}
                            />
                          </td>
                          <td className="py-2 px-3">100%</td>
                          <td className="py-1 px-3 text-purple-700 dark:text-purple-300">
                            <EditableVar
                              value={viewSys.bGlobalMin}
                              autoValue={baseViewSys.bGlobalMin}
                              isManual={sysKey('bufferGlobalMin') in manualOverrides}
                              onChange={val => setOverride(sysKey('bufferGlobalMin'), val)}
                              onReset={() => setOverride(sysKey('bufferGlobalMin'), null)}
                              unit="min"
                              decimals={2}
                              step={0.05}
                            />
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="p-3 bg-surface-container-lowest rounded-lg border border-outline-variant font-data-mono text-xs flex justify-between items-center">
                    <span className="text-on-surface-variant font-bold">Capacidade Balanceada A:</span>
                    <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{viewSys.capBalanceadaArr} pousos/h</span>
                  </div>
                </div>

                <div className="bg-surface-container border border-outline-variant rounded-xl p-5 shadow-sm space-y-4">
                  <h3 className="font-label-caps text-base font-bold text-primary">
                    Capacidade do Sistema
                  </h3>

                  <div className="p-5 bg-surface-container-lowest border border-outline-variant rounded-xl space-y-3 font-data-mono">
                    <div className="flex justify-between items-center text-sm py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant font-semibold">Pousos Balanceados:</span>
                      <EditableVar
                        value={viewSys.capBalanceadaArr}
                        autoValue={baseViewSys.capBalanceadaArr}
                        isManual={sysKey('capBalanceadaArr') in manualOverrides}
                        onChange={val => setOverride(sysKey('capBalanceadaArr'), val)}
                        onReset={() => setOverride(sysKey('capBalanceadaArr'), null)}
                        unit="A"
                        decimals={0}
                        step={1}
                      />
                    </div>
                    <div className="flex justify-between items-center text-sm py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant font-semibold">Decolagens Balanceadas:</span>
                      <EditableVar
                        value={viewSys.capBalanceadaDep}
                        autoValue={baseViewSys.capBalanceadaDep}
                        isManual={sysKey('capBalanceadaDep') in manualOverrides}
                        onChange={val => setOverride(sysKey('capBalanceadaDep'), val)}
                        onReset={() => setOverride(sysKey('capBalanceadaDep'), null)}
                        unit="D"
                        decimals={0}
                        step={1}
                      />
                    </div>
                    <div className="flex justify-between items-center text-base py-2 bg-emerald-500/10 px-3 rounded border border-emerald-500/30">
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">Csp (Capacidade Sistema de Pistas):</span>
                      <EditableVar
                        value={viewSys.cspBalanceada}
                        autoValue={baseViewSys.cspBalanceada}
                        isManual={sysKey('cspBalanceada') in manualOverrides}
                        onChange={val => setOverride(sysKey('cspBalanceada'), val)}
                        onReset={() => setOverride(sysKey('cspBalanceada'), null)}
                        unit="mov/h"
                        decimals={0}
                        step={1}
                      />
                    </div>
                    <div className="flex justify-between items-center text-xs py-1.5 px-3 bg-blue-500/10 rounded border border-blue-500/20 text-blue-700 dark:text-blue-300">
                      <span>80% da CSP (Planejamento ATFM):</span>
                      <EditableVar
                        value={viewSys.csp80Percent}
                        autoValue={baseViewSys.csp80Percent}
                        isManual={sysKey('csp80Percent') in manualOverrides}
                        onChange={val => setOverride(sysKey('csp80Percent'), val)}
                        onReset={() => setOverride(sysKey('csp80Percent'), null)}
                        unit="mov/h"
                        decimals={1}
                        step={0.5}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Tabela Horizontal de Pares Ordenados */}
              <div className="bg-surface-container border border-outline-variant rounded-xl p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                  <h3 className="font-label-caps text-sm font-bold text-primary flex items-center gap-2">
                    <TableIcon size={16} />
                    TABELA DE PARES ORDENADOS DA CAPACIDADE DINÂMICA (A, D)
                  </h3>
                  <span className="text-xs font-data-mono text-on-surface-variant">
                    Borda destacada marca a capacidade balanceada ({viewSys.capBalanceadaArr}, {viewSys.capBalanceadaDep})
                  </span>
                </div>

                <div className="overflow-x-auto pb-2">
                  <table className="border-collapse text-xs font-data-mono text-center">
                    <tbody>
                      <tr className="border-b border-outline-variant bg-surface-container-high/60">
                        {viewSys.paresOrdenados.map((p, i) => (
                          <td
                            key={i}
                            className={`px-3 py-1 font-bold text-emerald-700 dark:text-emerald-400 border-r border-outline-variant ${p.isBalanced ? 'border-2 border-primary bg-emerald-500/20' : ''
                              }`}
                          >
                            A
                          </td>
                        ))}
                      </tr>
                      <tr className="border-b border-outline-variant">
                        {viewSys.paresOrdenados.map((p, i) => (
                          <td
                            key={i}
                            className={`px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300 border-r border-outline-variant ${p.isBalanced ? 'border-2 border-primary bg-emerald-500/20 text-base' : ''
                              }`}
                          >
                            {p.a}
                          </td>
                        ))}
                      </tr>
                      <tr className="border-b border-outline-variant">
                        {viewSys.paresOrdenados.map((p, i) => (
                          <td
                            key={i}
                            className={`px-3 py-2 font-bold text-amber-800 dark:text-amber-300 border-r border-outline-variant ${p.isBalanced ? 'border-2 border-primary bg-emerald-500/20 text-base' : ''
                              }`}
                          >
                            {p.d}
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-surface-container-high/60">
                        {viewSys.paresOrdenados.map((p, i) => (
                          <td
                            key={i}
                            className={`px-3 py-1 font-bold text-amber-800 dark:text-amber-400 border-r border-outline-variant ${p.isBalanced ? 'border-2 border-primary bg-emerald-500/20' : ''
                              }`}
                          >
                            D
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            )
          )}

          {activeTab === 'OBRAS' && (
            runwaysCalculations.length === 0 ? (
              <EmptyRunwayState
                onImport={() => fileInputRef.current?.click()}
                onConfig={() => setShowConfigModal(true)}
              />
            ) : (
            <div className="space-y-6">
              <MetodologiaHelpCard tabKey="OBRAS" />
              <div className="bg-surface-container border border-amber-500/40 p-5 rounded-xl shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-amber-500/20 text-amber-800 dark:text-amber-300 rounded-lg">
                      <Construction size={22} />
                    </div>
                    <div>
                      <h3 className="font-label-caps text-base font-bold text-amber-800 dark:text-amber-300">
                        ESTUDO DE REDUÇÃO DE CAPACIDADE DEVIDO A OBRAS
                      </h3>
                      <p className="text-xs text-on-surface-variant font-body-md">
                        Informe o deslocamento adicional imposto no táxi durante pousos e decolagens para cada cabeceira
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-label-caps text-on-surface-variant block">IMPACTO NO CSP</span>
                    <span className="text-xl font-data-mono font-bold text-rose-700 dark:text-rose-400">
                      -{obrasResult.perdaCapacidadeTotal} mov/h (
                      {systemResult.cspBalanceada > 0
                        ? ((obrasResult.perdaCapacidadeTotal / systemResult.cspBalanceada) * 100).toFixed(1)
                        : 0}
                      %)
                    </span>
                  </div>
                </div>

                {/* Barra de Controles Globais e de Referência */}
                <div className="p-3.5 bg-surface-container-lowest border border-outline-variant rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-4 flex-wrap">
                    {/* Velocidade de táxi */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-label-caps font-bold text-primary">VELOCIDADE DE TÁXI:</span>
                      <input
                        type="number"
                        step={1}
                        value={obrasConfig.taxiSpeedKt}
                        onChange={e =>
                          setObrasConfig({ ...obrasConfig, taxiSpeedKt: parseFloat(e.target.value) || 20 })
                        }
                        className="w-20 px-2.5 py-1 font-data-mono text-xs font-bold rounded border border-outline-variant bg-surface-container text-primary"
                      />
                      <span className="text-xs font-data-mono text-on-surface-variant">nós (kt)</span>
                    </div>

                    {/* Tempo do backtrack */}
                    <div className="flex items-center gap-2" title="Tempo médio acrescido quando a operação exige o giro de 180° na pista (backtrack). Valor de referência: 25 s – ajuste com dado local se houver.">
                      <span className="text-xs font-label-caps font-bold text-primary">BACKTRACK (180°):</span>
                      <input
                        type="number"
                        step={1}
                        min={0}
                        value={obrasConfig.backtrackSec ?? BACKTRACK_PADRAO_SEC}
                        onChange={e => setObrasConfig({ ...obrasConfig, backtrackSec: Math.max(0, parseFloat(e.target.value) || 0) })}
                        className="w-16 px-2.5 py-1 font-data-mono text-xs font-bold rounded border border-outline-variant bg-surface-container text-primary"
                      />
                      <span className="text-xs font-data-mono text-on-surface-variant">s</span>
                    </div>

                    {/* Cabeceira de Referência */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-label-caps font-bold text-amber-800 dark:text-amber-300">CABECEIRA REFERÊNCIA:</span>
                      <select
                        value={obrasConfig.referenceRwyId || studyRunways[0]?.id || ''}
                        onChange={e => setObrasConfig({ ...obrasConfig, referenceRwyId: e.target.value })}
                        className="px-2.5 py-1 text-xs font-data-mono font-bold rounded border border-amber-500/40 bg-surface-container text-amber-800 dark:text-amber-300 cursor-pointer"
                      >
                        {studyRunways.map(r => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Ações Rápidas */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {(() => {
                      const currentRef = studyRunways.find(r => r.id === (obrasConfig.referenceRwyId || studyRunways[0]?.id));
                      const opp = currentRef ? findOppositeRwy(currentRef, studyRunways) : undefined;
                      if (!opp || !currentRef) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => mirrorReferenceToOpposite(currentRef.id)}
                          className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/40 rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                          title={`Espelha os valores: DEP de ${currentRef.name} vai para ARR de ${opp.name}, e ARR de ${currentRef.name} vai para DEP de ${opp.name}`}
                        >
                          <ArrowRightLeft size={13} />
                          Espelhar na {opp.name} (DEP ⇄ ARR)
                        </button>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={() => applyReferenceToAll(obrasConfig.referenceRwyId || studyRunways[0]?.id)}
                      className="px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-on-surface rounded-lg text-xs font-label-caps font-bold border border-outline-variant cursor-pointer transition-colors"
                      title="Aplica os mesmos deslocamentos da cabeceira de referência em todas as cabeceiras"
                    >
                      Replicar em Todas
                    </button>

                    <button
                      type="button"
                      onClick={resetAllDisplacements}
                      className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 rounded-lg text-xs font-label-caps font-bold border border-rose-500/30 cursor-pointer transition-colors"
                    >
                      Zerar Obras
                    </button>
                  </div>
                </div>

                {/* Grid de Cards de Deslocamento por Cabeceira */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {studyRunways.map(rwy => {
                    const disp = getRwyDisp(rwy.id);
                    const isRef = (obrasConfig.referenceRwyId || studyRunways[0]?.id) === rwy.id;
                    const opp = findOppositeRwy(rwy, studyRunways);
                    const taxiSpeed = obrasConfig.taxiSpeedKt > 0 ? obrasConfig.taxiSpeedKt : 20;
                    const tempoArrSec = ((disp.distanciaArrMetros / 1852) / taxiSpeed) * 3600;
                    const tempoDepSec = ((disp.distanciaDepMetros / 1852) / taxiSpeed) * 3600;

                    return (
                      <div
                        key={rwy.id}
                        className={`p-4 rounded-xl border transition-all ${
                          isRef
                            ? 'bg-amber-500/5 border-amber-500/40 shadow-sm'
                            : 'bg-surface-container-lowest border-outline-variant'
                        }`}
                      >
                        <div className="flex items-center justify-between pb-2 mb-3 border-b border-outline-variant/60">
                          <div className="flex items-center gap-2">
                            <span className="font-label-caps text-sm font-bold text-primary">{rwy.name}</span>
                            <span className="text-[11px] font-data-mono text-on-surface-variant">
                              (PU: {(rwy.pu * 100).toFixed(1)}%)
                            </span>
                            {isRef ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold font-data-mono bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                                REFERÊNCIA
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setObrasConfig(prev => ({ ...prev, referenceRwyId: rwy.id }))}
                                className="text-[10px] font-label-caps text-on-surface-variant hover:text-amber-800 dark:hover:text-amber-300 underline cursor-pointer"
                              >
                                Tornar Referência
                              </button>
                            )}
                          </div>

                          {opp && (
                            <button
                              type="button"
                              onClick={() => mirrorReferenceToOpposite(rwy.id)}
                              className="text-[10px] font-label-caps font-bold text-amber-800 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                              title={`Espelha na oposta ${opp.name}: DEP desta → ARR da oposta, ARR desta → DEP da oposta`}
                            >
                              <ArrowRightLeft size={11} />
                              Espelhar na {opp.name}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Deslocamento ARR */}
                          <div className="p-3 bg-surface-container/60 rounded-lg border border-outline-variant/40">
                            <span className="text-[11px] font-label-caps font-bold text-primary block mb-1">
                              DESLOCAMENTO ADICIONAL (POUSO / ARR)
                            </span>
                            <div className="flex items-center gap-2 my-1.5">
                              <input
                                type="number"
                                step={10}
                                value={disp.distanciaArrMetros}
                                onChange={e => updateRwyDisp(rwy.id, { distanciaArrMetros: parseFloat(e.target.value) || 0 })}
                                className="w-24 px-2 py-1 font-data-mono text-sm font-bold rounded border border-outline-variant bg-surface-container-high text-primary"
                              />
                              <span className="text-xs font-data-mono text-on-surface-variant">metros</span>
                            </div>
                            <label className="flex items-center gap-1.5 text-[11px] font-data-mono text-on-surface cursor-pointer mb-1">
                              <input
                                type="checkbox"
                                className="accent-amber-600 w-3.5 h-3.5 cursor-pointer"
                                checked={Boolean(disp.backtrackArr)}
                                onChange={e => updateRwyDisp(rwy.id, { backtrackArr: e.target.checked })}
                              />
                              Backtrack (giro de 180° na pista) +{obrasConfig.backtrackSec ?? BACKTRACK_PADRAO_SEC}s
                            </label>
                            <div className="text-[11px] font-data-mono text-emerald-700 dark:text-emerald-400">
                              Acréscimo no α: +{(tempoArrSec + (disp.backtrackArr ? (obrasConfig.backtrackSec ?? BACKTRACK_PADRAO_SEC) : 0)).toFixed(2)}s
                            </div>
                          </div>

                          {/* Deslocamento DEP */}
                          <div className="p-3 bg-surface-container/60 rounded-lg border border-outline-variant/40">
                            <span className="text-[11px] font-label-caps font-bold text-primary block mb-1">
                              DESLOCAMENTO ADICIONAL (DECOLAGEM / DEP)
                            </span>
                            <div className="flex items-center gap-2 my-1.5">
                              <input
                                type="number"
                                step={10}
                                value={disp.distanciaDepMetros}
                                onChange={e => updateRwyDisp(rwy.id, { distanciaDepMetros: parseFloat(e.target.value) || 0 })}
                                className="w-24 px-2 py-1 font-data-mono text-sm font-bold rounded border border-outline-variant bg-surface-container-high text-primary"
                              />
                              <span className="text-xs font-data-mono text-on-surface-variant">metros</span>
                            </div>
                            <label className="flex items-center gap-1.5 text-[11px] font-data-mono text-on-surface cursor-pointer mb-1">
                              <input
                                type="checkbox"
                                className="accent-amber-600 w-3.5 h-3.5 cursor-pointer"
                                checked={Boolean(disp.backtrackDep)}
                                onChange={e => updateRwyDisp(rwy.id, { backtrackDep: e.target.checked })}
                              />
                              Backtrack (giro de 180° na pista) +{obrasConfig.backtrackSec ?? BACKTRACK_PADRAO_SEC}s
                            </label>
                            <div className="text-[11px] font-data-mono text-amber-700 dark:text-amber-400">
                              Acréscimo no β: +{(tempoDepSec + (disp.backtrackDep ? (obrasConfig.backtrackSec ?? BACKTRACK_PADRAO_SEC) : 0)).toFixed(2)}s
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-surface-container border border-outline-variant rounded-xl p-5 shadow-sm space-y-4">
                <h4 className="font-label-caps text-sm font-bold text-primary">
                  IMPACTO NAS CABECEIRAS DEVIDO A OBRAS
                </h4>

                <div className="overflow-x-auto border border-outline-variant rounded-lg">
                  <table className="w-full text-center border-collapse text-xs font-data-mono">
                    <thead>
                      <tr className="bg-surface-container-high text-on-surface-variant font-label-caps text-[11px] border-b border-outline-variant">
                        <th className="py-2.5 px-3 text-left">PISTA</th>
                        <th className="py-2.5 px-3">DESLOC. ARR</th>
                        <th className="py-2.5 px-3">α ORIGINAL</th>
                        <th className="py-2.5 px-3 text-rose-700 dark:text-rose-300">α COM OBRA</th>
                        <th className="py-2.5 px-3">CAP. ARR</th>
                        <th className="py-2.5 px-3">DESLOC. DEP</th>
                        <th className="py-2.5 px-3">β ORIGINAL</th>
                        <th className="py-2.5 px-3 text-rose-700 dark:text-rose-300">β COM OBRA</th>
                        <th className="py-2.5 px-3">CAP. DEP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {obrasResult.runwaysReduzidas.map(r => (
                        <tr key={r.runwayId} className="hover:bg-surface-container-high/30">
                          <td className="py-2.5 px-3 text-left font-bold text-primary">{r.runwayName}</td>
                          <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 font-semibold">{r.distanciaArrMetros}m (+{r.tempoAdicionalArrSec.toFixed(1)}s)</td>
                          <td className="py-2.5 px-3">{r.alphaOriginalSec.toFixed(1)}s</td>
                          <td className="py-2.5 px-3 font-bold text-rose-700 dark:text-rose-400">
                            {r.alphaReduzidoSec.toFixed(1)}s ({r.alphaReduzidoMin.toFixed(2)}m)
                          </td>
                          <td className="py-2.5 px-3 font-semibold">
                            {r.capArrOriginal} → <span className="text-rose-700 dark:text-rose-400 font-bold">{r.capArrReduzida}</span>
                          </td>
                          <td className="py-2.5 px-3 text-amber-800 dark:text-amber-400 font-semibold">{r.distanciaDepMetros}m (+{r.tempoAdicionalDepSec.toFixed(1)}s)</td>
                          <td className="py-2.5 px-3">{r.betaOriginalSec.toFixed(1)}s</td>
                          <td className="py-2.5 px-3 font-bold text-rose-700 dark:text-rose-400">
                            {r.betaReduzidoSec.toFixed(1)}s ({r.betaReduzidoMin.toFixed(2)}m)
                          </td>
                          <td className="py-2.5 px-3 font-semibold">
                            {r.capDepOriginal} → <span className="text-rose-700 dark:text-rose-400 font-bold">{r.capDepReduzida}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center justify-between font-data-mono flex-wrap gap-3">
                  <div>
                    <span className="font-label-caps text-xs text-rose-700 dark:text-rose-300 font-bold block">
                      NOVA CAPACIDADE BALANCEADA COM OBRAS:
                    </span>
                    <span className="text-2xl font-bold text-rose-700 dark:text-rose-400">
                      {obrasResult.cspBalanceada} mov/h (A={obrasResult.capBalanceadaArr}, D={obrasResult.capBalanceadaDep})
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-on-surface-variant block">Capacidade Pré-Obras:</span>
                    <span className="text-lg font-bold text-primary">{systemResult.cspBalanceada} mov/h</span>
                    <span className="text-xs text-rose-700 dark:text-rose-400 block font-bold">
                      Redução: -{obrasResult.perdaCapacidadeTotal} mov/h (
                      {systemResult.cspBalanceada > 0
                        ? ((obrasResult.perdaCapacidadeTotal / systemResult.cspBalanceada) * 100).toFixed(1)
                        : 0}
                      %)
                    </span>
                  </div>
                </div>
              </div>
            </div>
            )
          )}

          {activeTab === 'RESUMO' && (
            runwaysCalculations.length === 0 ? (
              <EmptyRunwayState
                onImport={() => fileInputRef.current?.click()}
                onConfig={() => setShowConfigModal(true)}
              />
            ) : (
            <div className="space-y-6">
              <MetodologiaHelpCard tabKey="RESUMO" />
              <div className="bg-surface-container border border-outline-variant p-4 rounded-xl flex items-center justify-between">
                <div>
                  <h3 className="font-label-caps text-base font-bold text-primary">
                    {icao} - {nomeAeroporto}
                  </h3>
                  <p className="text-xs text-on-surface-variant font-body-md">
                    Sistema de Pistas {sistemaPistas} • Portaria DECEA Nº 1.788/2025
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-label-caps text-on-surface-variant block">CAPACIDADE BALANCEADA RECOMENDADA</span>
                  <span className="text-3xl font-data-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {systemResult.cspBalanceada} <span className="text-sm">mov/h</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-surface-container border border-outline-variant rounded-xl p-4 space-y-3 font-data-mono text-xs">
                  <h4 className="font-label-caps font-bold text-primary pb-2 border-b border-outline-variant">
                    INDICADORES GLOBAIS
                  </h4>
                  <div className="flex justify-between py-1.5 border-b border-outline-variant/60">
                    <span>α Médio Ponderado:</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">{systemResult.alphaGlobalSec.toFixed(1)}s ({systemResult.alphaGlobalMin.toFixed(2)}m)</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-outline-variant/60">
                    <span>β Médio Ponderado:</span>
                    <span className="font-bold text-amber-800 dark:text-amber-400">{systemResult.betaGlobalSec.toFixed(1)}s ({systemResult.betaGlobalMin.toFixed(2)}m)</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-outline-variant/60">
                    <span>Buffer 2A1D Médio:</span>
                    <span className="font-bold text-purple-700 dark:text-purple-400">{systemResult.bGlobalSec.toFixed(1)}s ({systemResult.bGlobalMin.toFixed(2)}m)</span>
                  </div>
                  <div className="flex justify-between py-2 bg-emerald-500/10 px-3 rounded text-emerald-700 dark:text-emerald-300 font-bold">
                    <span>Capacidade Balanceada (A = D):</span>
                    <span>{systemResult.cspBalanceada} mov/h</span>
                  </div>
                  <div className="flex justify-between py-1.5 bg-blue-500/10 px-3 rounded text-blue-700 dark:text-blue-300 font-bold">
                    <span>80% da Capacidade (ATFM):</span>
                    <span>{systemResult.csp80Percent.toFixed(1)} mov/h</span>
                  </div>
                </div>

                <div className="bg-surface-container border border-outline-variant rounded-xl p-4 space-y-3 font-data-mono text-xs">
                  <h4 className="font-label-caps font-bold text-primary pb-2 border-b border-outline-variant">
                    RESUMO DAS CABECEIRAS
                  </h4>
                  <table className="w-full text-center border-collapse">
                    <thead>
                      <tr className="border-b border-outline-variant text-[11px] font-label-caps text-on-surface-variant">
                        <th className="py-1 text-left">PISTA</th>
                        <th className="py-1">PU</th>
                        <th className="py-1">α (s)</th>
                        <th className="py-1">β (s)</th>
                        <th className="py-1">A max</th>
                        <th className="py-1">D max</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {runwaysCalculations.map(rc => (
                        <tr key={rc.runwayId}>
                          <td className="py-2 text-left font-bold text-primary">{rc.runwayName}</td>
                          <td className="py-2">{(rc.pu * 100).toFixed(0)}%</td>
                          <td className="py-2 text-emerald-700 dark:text-emerald-400">{rc.alphaSec.toFixed(1)}</td>
                          <td className="py-2 text-amber-800 dark:text-amber-400">{rc.betaSec.toFixed(1)}</td>
                          <td className="py-2 font-bold">{rc.capArrHora}</td>
                          <td className="py-2 font-bold">{rc.capDepHora}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            )
          )}

        </div>
      </div>

      {/* MODAL DE CUSTOMIZAÇÃO DO AERÓDROMO E CABECEIRAS */}
      {showConfigModal && (() => {
        // Somas de PU: por pista física (pistas independentes) ou do aeródromo todo
        const grupos = Array.from(new Set(studyRunways.map(r => pistaDe[r.id] || r.id)));
        const cfgTabs: Array<{ key: 'AD' | 'RWY' | 'FAF'; label: string; icon: React.ReactNode; alerta?: boolean }> = [
          { key: 'AD', label: 'Aeródromo', icon: <Settings size={14} /> },
          { key: 'RWY', label: 'Cabeceiras e pistas', icon: <Layers size={14} /> },
          { key: 'FAF', label: 'Aproximação final', icon: <MapPin size={14} /> }
        ];
        const inputCls = 'px-2.5 py-1.5 rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface font-data-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary/40';
        const labelCls = 'font-label-caps text-[11px] font-bold text-on-surface-variant block mb-1';
        return (
          <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-4" onClick={() => setShowConfigModal(false)}>
            <div
              className="bg-surface border border-outline-variant rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh]"
              onClick={e => e.stopPropagation()}
            >
              {/* Cabeçalho */}
              <div className="flex items-center justify-between px-6 pt-5 pb-3">
                <div>
                  <h3 className="font-label-caps text-sm font-bold text-primary">CONFIGURAR AERÓDROMO E PISTAS</h3>
                  <p className="text-[11px] text-on-surface-variant mt-0.5">
                    {icao || '—'} · {studyRunways.length} {studyRunways.length === 1 ? 'cabeceira' : 'cabeceiras'} · C = {activeFafDistNm} NM ({selectedFaf === 'FAF' ? 'FAF (OM/THR)' : selectedFaf})
                  </p>
                </div>
                <button
                  onClick={() => setShowConfigModal(false)}
                  className="p-1.5 hover:bg-surface-container-high rounded-lg text-on-surface-variant cursor-pointer"
                  title="Fechar"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Abas */}
              <div className="px-6 flex gap-1 border-b border-outline-variant">
                {cfgTabs.map(t => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setCfgTab(t.key)}
                    className={`relative px-3 py-2 text-xs font-bold flex items-center gap-1.5 border-b-2 -mb-px cursor-pointer transition-colors ${cfgTab === t.key
                      ? 'border-primary text-primary'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'}`}
                  >
                    {t.icon}
                    {t.label}
                    {t.alerta && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="PU não soma 100%" />}
                  </button>
                ))}
              </div>

              {/* Conteúdo */}
              <div className="px-6 py-5 overflow-y-auto text-xs space-y-4 min-h-[260px]">
                {cfgTab === 'AD' && (
                  <>
                    <div className="grid grid-cols-[120px_1fr] gap-3">
                      <div>
                        <label className={labelCls}>ICAO</label>
                        <input
                          type="text"
                          maxLength={4}
                          value={icao}
                          onChange={e => setIcao(e.target.value.toUpperCase())}
                          className={`${inputCls} w-full font-bold text-sm uppercase`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Nome do aeródromo</label>
                        <input type="text" value={nomeAeroporto} onChange={e => setNomeAeroporto(e.target.value)} className={`${inputCls} w-full`} />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Sistema de pistas (como aparece nos relatórios)</label>
                      <input
                        type="text"
                        value={sistemaPistas}
                        placeholder="ex.: 13/31 ou 09L/27R e 09R/27L"
                        onChange={e => setSistemaPistas(e.target.value)}
                        className={`${inputCls} w-full`}
                      />
                    </div>
                    <p className="text-[11px] text-on-surface-variant">
                      O mix de aeronaves e o PU das cabeceiras são informados na aba <strong>Mix &amp; PU</strong>.
                    </p>
                  </>
                )}

                {cfgTab === 'RWY' && (
                  <>
                    <div className="rounded-lg border border-outline-variant overflow-hidden">
                      <table className="w-full text-xs font-data-mono">
                        <thead>
                          <tr className="bg-surface-container text-on-surface-variant font-label-caps text-[10px]">
                            <th className="text-left px-3 py-2">CABECEIRA</th>
                            <th className="text-left px-3 py-2" title="Cabeceiras com a mesma pista física são ponderadas juntas pelo PU">PISTA FÍSICA</th>
                            <th className="w-24" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/60">
                          {studyRunways.map(rwy => (
                            <tr key={rwy.id}>
                              <td className="px-3 py-1.5 font-bold text-primary">{rwy.name}</td>
                              <td className="px-3 py-1.5">
                                <input
                                  type="text"
                                  value={pistaManual[rwy.id] ?? ''}
                                  placeholder={pistaDe[rwy.id]}
                                  onChange={e => setPistaManual(prev => ({ ...prev, [rwy.id]: e.target.value.toUpperCase() }))}
                                  className={`${inputCls} w-28`}
                                />
                              </td>
                              <td className="px-3 py-1.5 text-right">
                                <button
                                  onClick={() => handleRemoveRunway(rwy.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                                  title={`Remover a ${rwy.name} do estudo`}
                                >
                                  <Trash2 size={13} /> Remover
                                </button>
                              </td>
                            </tr>
                          ))}
                          <tr className="bg-surface-container-low/60">
                            <td className="px-3 py-1.5" colSpan={2}>
                              <input
                                type="text"
                                placeholder="Nova cabeceira (ex.: 07, 25, 09L)"
                                value={newRwyName}
                                onChange={e => setNewRwyName(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') handleAddRunway(); }}
                                className={`${inputCls} w-full`}
                              />
                            </td>
                            <td className="px-3 py-1.5 text-right">
                              <button
                                onClick={handleAddRunway}
                                disabled={!newRwyName.trim()}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold bg-primary text-on-primary disabled:opacity-40 cursor-pointer"
                              >
                                <Plus size={13} /> Adicionar
                              </button>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <p className="text-[11px] text-on-surface-variant">
                      A pista física é sugerida pela cabeceira oposta (13 → 13/31); altere só se precisar.
                    </p>

                    <div>
                      <span className={labelCls}>Operação entre pistas</span>
                      <div className="grid grid-cols-2 gap-2">
                        {([
                          ['INDEPENDENTES', 'Independentes', 'Cada pista é calculada com o PU das suas cabeceiras. A capacidade do sistema é a soma das pistas.'],
                          ['DEPENDENTES', 'Dependentes', 'Todas as cabeceiras entram numa única ponderação pelo PU, como se fossem uma pista só.']
                        ] as Array<[ModoSistema, string, string]>).map(([m, titulo, desc]) => (
                          <label
                            key={m}
                            className={`p-3 rounded-lg border cursor-pointer transition-colors ${modoSistema === m
                              ? 'border-primary bg-primary/5'
                              : 'border-outline-variant hover:border-outline'} ${grupos.length <= 1 ? 'opacity-60' : ''}`}
                          >
                            <div className="flex items-center gap-2 font-bold text-primary">
                              <input
                                type="radio"
                                name="modoSistemaCfg"
                                checked={modoSistema === m}
                                onChange={() => setModoSistema(m)}
                                className="accent-primary w-3.5 h-3.5"
                              />
                              {titulo}
                            </div>
                            <p className="text-[11px] text-on-surface-variant mt-1 leading-snug">{desc}</p>
                          </label>
                        ))}
                      </div>
                      {grupos.length <= 1 && (
                        <p className="text-[11px] text-on-surface-variant mt-1.5">Só faz diferença com mais de uma pista física.</p>
                      )}
                    </div>
                  </>
                )}

                {cfgTab === 'FAF' && (
                  <>
                    <p className="text-[11px] text-on-surface-variant">
                      Escolha o fixo usado como referência do TFINAL. A distância dele é o <strong>C</strong> do cálculo e define a velocidade na final. Só é possível usar um fixo que tenha tempos coletados nos tráfegos marcados.
                    </p>
                    <div className="rounded-lg border border-outline-variant overflow-hidden">
                      <table className="w-full text-xs font-data-mono">
                        <thead>
                          <tr className="bg-surface-container text-on-surface-variant font-label-caps text-[10px]">
                            <th className="w-10" />
                            <th className="text-left px-3 py-2">FIXO</th>
                            <th className="text-right px-3 py-2">DISTÂNCIA C</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/60">
                          {(['FAF', 'FAF1', 'FAF2'] as const).map(fKey => {
                            const cfg = fafConfigs[fKey];
                            const isSel = selectedFaf === fKey;
                            const semDados = fafSemDados(fKey);
                            return (
                              <tr key={fKey} className={isSel ? 'bg-primary/5' : ''}>
                                <td className="px-3 py-1.5 text-center">
                                  <input
                                    type="radio"
                                    name="fafCfg"
                                    checked={isSel}
                                    disabled={semDados}
                                    onChange={() => escolherFaf(fKey)}
                                    className="accent-primary cursor-pointer disabled:cursor-not-allowed w-3.5 h-3.5"
                                  />
                                </td>
                                <td
                                  className={`px-3 py-1.5 ${semDados ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                                  onClick={() => escolherFaf(fKey)}
                                >
                                  <span className={`font-bold ${semDados ? 'text-on-surface-variant' : 'text-primary'}`}>{fKey === 'FAF' ? 'FAF (OM/THR)' : fKey}</span>
                                  {isSel && <span className="ml-2 px-1.5 py-px rounded text-[9px] bg-primary text-on-primary">EM USO</span>}
                                  <span className={`block text-[10px] mt-0.5 ${semDados ? 'text-amber-800 dark:text-amber-300' : 'text-on-surface-variant'}`}>
                                    {coletas.length === 0
                                      ? 'sem coletas carregadas'
                                      : semDados
                                        ? 'sem tempos coletados: não pode ser usado'
                                        : `${fafDataCount[fKey]} tempos coletados`}
                                  </span>
                                </td>
                                <td className="px-3 py-1.5 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <input
                                      type="number"
                                      step={0.1}
                                      min={0.5}
                                      max={30}
                                      placeholder="—"
                                      value={cfg.distNm}
                                      onChange={e => {
                                        const val = e.target.value === '' ? '' : parseFloat(e.target.value);
                                        setFafConfigs(prev => ({ ...prev, [fKey]: { ...prev[fKey], distNm: val } }));
                                      }}
                                      className={`${inputCls} w-20 text-right font-bold`}
                                    />
                                    <span className="text-on-surface-variant">NM</span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {/* Rodapé */}
              <div className="px-6 py-4 border-t border-outline-variant flex items-center justify-between gap-3">
                <button
                  onClick={handleImportBaseConfig}
                  className="text-[11px] text-on-surface-variant hover:text-primary font-bold cursor-pointer"
                  title="Copia o aeródromo, as cabeceiras e os fixos configurados na sessão de coleta"
                >
                  Usar configuração da sessão de coleta
                </button>
                <button
                  onClick={() => setShowConfigModal(false)}
                  className="px-4 py-2 bg-primary text-on-primary font-label-caps text-xs font-bold rounded-lg cursor-pointer"
                >
                  CONCLUIR
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Confirmação de reinício do estudo */}
      {showResetModal && (
        <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-4" onClick={() => !reiniciando && setShowResetModal(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-title"
            className="bg-surface border border-outline-variant rounded-2xl w-full max-w-md shadow-2xl"
            onClick={e => e.stopPropagation()}
            onKeyDown={e => { if (e.key === 'Escape' && !reiniciando) setShowResetModal(false); }}
          >
            <div className="px-6 pt-5 pb-4 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 shrink-0">
                <RefreshCcw size={18} />
              </div>
              <div className="min-w-0">
                <h3 id="reset-title" className="font-label-caps text-sm font-bold text-primary">REINICIAR ESTUDO</h3>
                <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                  O estudo volta ao padrão e o estudo salvo é apagado. Os voos coletados não são apagados.
                </p>
              </div>
            </div>

            <div className="px-6 pb-4 space-y-3 text-xs">
              <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-on-surface-variant font-data-mono text-[11px] bg-surface-container-low border border-outline-variant rounded-lg p-3">
                <li>· Mix e PU</li>
                <li>· Cabeceiras e pistas</li>
                <li>· Edições manuais</li>
                <li>· Separação 3/5 NM</li>
                <li>· Fixo e distância C</li>
                <li>· Estudo de obras</li>
                <li className="col-span-2">· Planilha importada{coletasImportadas.length ? ` (${coletasImportadas.length} registros)` : ''}</li>
              </ul>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-outline-variant hover:border-outline cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetReincluir}
                  onChange={e => setResetReincluir(e.target.checked)}
                  className="mt-0.5 accent-primary w-3.5 h-3.5 cursor-pointer"
                />
                <span>
                  <span className="font-bold text-on-surface">Marcar todos os tráfegos de novo para o cálculo</span>
                  <span className="block text-[11px] text-on-surface-variant mt-0.5">
                    {excluidosCount > 0
                      ? `${excluidosCount} ${excluidosCount === 1 ? 'tráfego está desmarcado' : 'tráfegos estão desmarcados'}. Sem esta opção, a seleção atual é mantida.`
                      : 'Nenhum tráfego está desmarcado no momento.'}
                  </span>
                </span>
              </label>
            </div>

            <div className="px-6 py-4 border-t border-outline-variant flex items-center justify-end gap-2">
              <button
                autoFocus
                onClick={() => setShowResetModal(false)}
                disabled={reiniciando}
                className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-label-caps font-bold text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-50"
              >
                CANCELAR
              </button>
              <button
                onClick={() => executarReinicio(resetReincluir)}
                disabled={reiniciando}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-label-caps font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCcw size={13} className={reiniciando ? 'animate-spin' : ''} />
                {reiniciando ? 'REINICIANDO...' : 'REINICIAR ESTUDO'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DO RELATÓRIO EXECUTIVO OFICIAL (PARECER TÉCNICO) RENDERIZADO VIA PORTAL */}
      {showParecerModal && typeof document !== 'undefined' && createPortal(
        <ParecerTecnicoModal
          onClose={() => setShowParecerModal(false)}
          icao={icao}
          nomeAeroporto={nomeAeroporto}
          sistemaPistas={sistemaPistas}
          mix={effectiveMix}
          runwaysCalculations={runwaysCalculations}
          systemResult={systemResult}
        />,
        document.body
      )}
    </div>
  );
}

// Chave seletora da separação mínima radar na final
function RadarToggle({ value, onChange }: { value: RadarSeparationNm; onChange: (v: RadarSeparationNm) => void }) {
  return (
    <div className="inline-flex items-center gap-1.5 text-[11px] font-data-mono">
      <span className="font-label-caps font-bold text-on-surface-variant">SEPARAÇÃO RADAR:</span>
      <div className="inline-flex rounded-lg border border-outline-variant bg-surface-container-lowest p-0.5">
        {([3, 5] as RadarSeparationNm[]).map(nm => (
          <button
            key={nm}
            type="button"
            onClick={() => value !== nm && onChange(nm)}
            className={`px-2.5 py-0.5 rounded-md font-bold cursor-pointer transition-colors ${value === nm ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
            title={`Regenera a matriz Sij com mínimo de ${nm} NM (edições manuais da Sij são descartadas)`}
          >
            {nm} NM
          </button>
        ))}
      </div>
    </div>
  );
}

// Subcomponente de Botão de Tab
function TabButton({
  active,
  onClick,
  icon,
  label,
  badge
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-3 font-label-caps text-xs font-bold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap cursor-pointer ${active
        ? 'border-primary text-primary bg-surface/50'
        : 'border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
        }`}
    >
      {icon}
      <span>{label}</span>
      {badge && (
        <span
          className={`px-1.5 py-0.2 rounded text-[10px] ${active
            ? 'bg-primary/20 text-primary border border-primary/40'
            : 'bg-surface-container-high text-on-surface-variant'
            }`}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

// Subcomponente de Variável Editável com Formatação Condicional e Reset via Botão Direito
export function EditableVar({
  value,
  autoValue,
  isManual,
  onChange,
  onReset,
  unit,
  decimals = 2,
  step = 0.1,
  isPercentage = false,
  className = '',
  placeholder = '-'
}: {
  value?: number;
  autoValue?: number;
  isManual: boolean;
  onChange: (val: number) => void;
  onReset: () => void;
  unit?: string;
  decimals?: number;
  step?: number;
  isPercentage?: boolean;
  className?: string;
  placeholder?: string;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const hasValue = value !== undefined && value !== null && !isNaN(value);
  const displayVal = hasValue ? (isPercentage ? value! * 100 : value!) : undefined;
  const autoDisplayVal = autoValue !== undefined && autoValue !== null && !isNaN(autoValue) ? (isPercentage ? autoValue * 100 : autoValue) : undefined;
  const [tempVal, setTempVal] = useState(hasValue ? displayVal!.toFixed(decimals) : '');

  useEffect(() => {
    setTempVal(hasValue ? displayVal!.toFixed(decimals) : '');
  }, [hasValue, displayVal, decimals]);

  const handleCommit = () => {
    setIsEditing(false);
    const parsed = parseFloat(tempVal.replace(',', '.'));
    if (isNaN(parsed)) {
      if (isManual) onReset();
      setTempVal(hasValue ? displayVal!.toFixed(decimals) : '');
      return;
    }
    const finalVal = isPercentage ? parsed / 100 : parsed;
    if (autoValue !== undefined && Math.abs(finalVal - autoValue) < 0.0001) {
      onReset();
    } else {
      onChange(finalVal);
    }
  };

  if (isEditing) {
    return (
      <div className="inline-flex items-center gap-1 justify-end">
        <input
          type="number"
          step={step}
          autoFocus
          placeholder={placeholder}
          value={tempVal}
          onChange={e => setTempVal(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') handleCommit();
            if (e.key === 'Escape') {
              setIsEditing(false);
              setTempVal(hasValue ? displayVal!.toFixed(decimals) : '');
            }
          }}
          onBlur={handleCommit}
          className="w-20 px-1.5 py-0.5 text-right font-data-mono text-xs rounded border border-primary bg-surface-container-highest text-on-surface outline-none shadow-inner"
        />
        {unit && <span className="text-[10px] text-on-surface-variant font-data-mono">{unit}</span>}
      </div>
    );
  }

  return (
    <div
      onContextMenu={e => {
        e.preventDefault();
        if (isManual) onReset();
      }}
      onClick={() => {
        setTempVal(hasValue ? displayVal!.toFixed(decimals) : '');
        setIsEditing(true);
      }}
      title={
        isManual
          ? `Valor manual: ${displayVal !== undefined ? displayVal.toFixed(decimals) : ''}${unit || ''}${autoDisplayVal !== undefined ? ` (Automático: ${autoDisplayVal.toFixed(decimals)}${unit || ''})` : ''}. Clique com botão direito ou no ↺ para restaurar.`
          : hasValue
            ? `Clique para editar manualmente este valor.`
            : `Clique para inserir um valor manualmente.`
      }
      className={`group relative inline-flex items-center gap-1 justify-end px-1.5 py-0.5 rounded cursor-pointer transition-all select-none ${isManual
        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold border border-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.25)] hover:bg-amber-500/30'
        : hasValue
          ? 'hover:bg-surface-container-high/60 border border-transparent hover:border-outline-variant/60 text-on-surface'
          : 'hover:bg-surface-container-high/40 text-on-surface-variant/40 hover:text-primary border border-dashed border-transparent hover:border-primary/40'
        } ${className}`}
    >
      {isManual && (
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" title="Valor alterado manualmente" />
      )}
      <span className="font-data-mono text-xs text-right">
        {hasValue ? (
          <>
            {displayVal!.toFixed(decimals)}
            {unit && <span className="text-[10px] ml-0.5 opacity-80">{unit}</span>}
          </>
        ) : (
          <span className="opacity-60">{placeholder}</span>
        )}
      </span>
      {isManual && (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onReset();
          }}
          className="opacity-60 hover:opacity-100 text-amber-800 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-100 p-0.5 transition-opacity cursor-pointer"
          title="Restaurar valor automático (ou clique com botão direito)"
        >
          <RotateCcw size={10} />
        </button>
      )}
    </div>
  );
}

// Subcomponente de Renderização e Edição de Matrizes
export function EditableMatrixTable({
  headers,
  rows,
  data,
  autoData,
  manualKeys,
  onChangeCell,
  onResetCell,
  formatDecimals = 0,
  unit,
  step = 1,
  isPercentage = false
}: {
  headers: string[];
  rows: string[];
  data: number[][];
  autoData?: number[][];
  manualKeys: Record<string, boolean>;
  onChangeCell: (i: number, j: number, val: number) => void;
  onResetCell: (i: number, j: number) => void;
  formatDecimals?: number;
  unit?: string;
  step?: number;
  isPercentage?: boolean;
}) {
  return (
    <div className="overflow-x-auto border border-outline-variant rounded-lg">
      <table className="w-full text-center border-collapse text-xs font-data-mono">
        <thead>
          <tr className="border-b border-outline-variant bg-surface-container-high/60 text-[10px] font-label-caps text-on-surface-variant">
            <th className="py-1.5 px-2 text-left">LÍDER \ SEGUIDOR</th>
            {headers.map(h => (
              <th key={h} className="py-1.5 px-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant/50">
          {rows.map((rowName, i) => (
            <tr key={rowName} className="hover:bg-surface-container-high/30">
              <td className="py-1.5 px-2 font-bold text-left text-primary">{rowName}</td>
              {data[i]?.map((val, j) => {
                const isManual = manualKeys[`${i}_${j}`] || false;
                const autoVal = autoData?.[i]?.[j] ?? val;
                return (
                  <td key={j} className="py-1 px-1 text-center">
                    <EditableVar
                      value={val}
                      autoValue={autoVal}
                      isManual={isManual}
                      onChange={v => onChangeCell(i, j, v)}
                      onReset={() => onResetCell(i, j)}
                      decimals={formatDecimals}
                      unit={unit}
                      step={step}
                      isPercentage={isPercentage}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Subcomponente de Renderização de Matrizes
function MatrixTable({
  headers,
  rows,
  data,
  format,
  cellClassName = 'text-on-surface'
}: {
  headers: string[];
  rows: string[];
  data: number[][];
  format: (val: number) => string;
  cellClassName?: string;
}) {
  return (
    <div className="overflow-x-auto border border-outline-variant rounded-lg">
      <table className="w-full text-center border-collapse text-xs font-data-mono">
        <thead>
          <tr className="border-b border-outline-variant bg-surface-container-high/60 text-[10px] font-label-caps text-on-surface-variant">
            <th className="py-1.5 px-2 text-left">LÍDER \ SEGUIDOR</th>
            {headers.map(h => (
              <th key={h} className="py-1.5 px-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant/50">
          {rows.map((rowName, i) => (
            <tr key={rowName} className="hover:bg-surface-container-high/30">
              <td className="py-1.5 px-2 font-bold text-left text-primary">{rowName}</td>
              {data[i]?.map((val, j) => (
                <td key={j} className={`py-1.5 px-2 ${cellClassName}`}>
                  {format(val)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
