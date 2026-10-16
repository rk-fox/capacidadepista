import React, { useState, useMemo, useRef } from 'react';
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
  Printer
} from 'lucide-react';
import { Flight } from '../types';
import {
  WakeCategory,
  WakeMix,
  RunwayParam,
  ColetaRow,
  WAKE_ORDER,
  PRESET_SBJR,
  DEFAULT_TIJ_DEP,
  PRESET_SBSP,
  PRESET_SBBR,
  SAMPLE_COLETAS_SBSP,
  calculateRunway,
  calculateSystemPistas,
  calculateObrasReduction,
  ObrasReductionConfig
} from '../lib/metodologia';
import {
  exportMetodologiaToXlsx,
  parseColetasFile
} from '../lib/metodologiaExport';
import { ParecerTecnicoModal } from './ParecerTecnicoModal';
import { MetodologiaHelpCard } from './MetodologiaHelpCard';

interface MetodologiaModalProps {
  onClose: () => void;
  flights?: Flight[];
  currentAd?: string;
  rwys?: string[];
}

type TabType = 'COLETAS' | 'MIX_PU' | 'PISTAS' | 'CALCULOS_RWY' | 'SISTEMA_PARES' | 'OBRAS' | 'RESUMO';

export function MetodologiaModal({
  onClose,
  flights = [],
  currentAd = 'SBSP',
  rwys = ['17R', '35L']
}: MetodologiaModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('COLETAS');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedRwyId, setSelectedRwyId] = useState<string>(() => {
    if (currentAd === 'SBJR') return '03';
    if (currentAd === 'SBBR') return '11R';
    return '17R';
  });

  // --- DADOS DO AERÓDROMO E CABECEIRAS (CUSTOMIZÁVEIS) ---
  const [icao, setIcao] = useState<string>(currentAd || 'SBSP');
  const [nomeAeroporto, setNomeAeroporto] = useState<string>(
    currentAd === 'SBJR' ? 'Aeroporto de Jacarepaguá' :
    currentAd === 'SBBE' ? 'Aeroporto Internacional Val-de-Cans – Belém' :
    currentAd === 'SBBR' ? 'Aeroporto Internacional de Brasília – Pres. Juscelino Kubitschek' :
    currentAd === 'SBGR' ? 'Aeroporto Internacional de São Paulo / Guarulhos' :
    'Aeroporto de São Paulo / Congonhas'
  );
  const [sistemaPistas, setSistemaPistas] = useState<string>(
    currentAd === 'SBJR' ? '03/21' :
    rwys && rwys.length >= 2 ? `${rwys[0]}/${rwys[1]}` : '17R/35L'
  );

  // Lista dinâmica de pistas do estudo (não fixa!)
  const [studyRunways, setStudyRunways] = useState<RunwayParam[]>(() => {
    if (currentAd === 'SBJR') return PRESET_SBJR.runways;
    if (currentAd === 'SBBR') return PRESET_SBBR.runways;
    return PRESET_SBSP.runways;
  });

  // Modal para customizar aeródromo e cabeceiras
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [newRwyName, setNewRwyName] = useState('');

  // Modal do Parecer Técnico Oficial
  const [showParecerModal, setShowParecerModal] = useState(false);

  // Ref do input de arquivo oculto para importação
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);

  // Coletas de dados locais
  const [coletas, setColetas] = useState<ColetaRow[]>(SAMPLE_COLETAS_SBSP);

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

  // Overrides manuais das variáveis: key -> valor manual (number)
  const [manualOverrides, setManualOverrides] = useState<Record<string, number>>({});

  // Parâmetros de Redução Devido a Obras
  const [obrasConfig, setObrasConfig] = useState<ObrasReductionConfig>({
    distanciaArrMetros: 200,
    distanciaDepMetros: 200,
    taxiSpeedKt: 20
  });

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

  const resetAllOverrides = () => {
    setManualOverrides({});
  };

  const manualCount = Object.keys(manualOverrides).length;

  // Lista única de taxiways presentes nas coletas
  const availableTwys = useMemo(() => {
    const set = new Set<string>();
    coletas.forEach(c => {
      if (c.twy) set.add(c.twy);
    });
    return Array.from(set).sort();
  }, [coletas]);

  // Aplicação dos Filtros de Estudo Operacional nas Coletas
  const filteredColetas = useMemo(() => {
    return coletas.filter(c => {
      // Filtro de Pista (Fechamento de Pista)
      if (filterActiveRwys[c.runway] === false) return false;

      // Filtro de Taxiway (Fechamento de TWY)
      if (c.twy && filterActiveTwys[c.twy] === false) return false;

      // Filtro de Esteira (Proibição de Esteira)
      if (!filterActiveWakes[c.esteira]) return false;

      // Filtro de Operação
      if (filterOpType === 'ARR' && c.toppSec === undefined && c.omThrSec === undefined) return false;
      if (filterOpType === 'DEP' && c.topdSec === undefined && c.ingressoSec === undefined) return false;

      // Busca textual
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase();
        const m = c.matricula.toLowerCase().includes(q) ||
                  c.tipo.toLowerCase().includes(q) ||
                  (c.observacao || '').toLowerCase().includes(q);
        if (!m) return false;
      }

      return true;
    });
  }, [coletas, filterActiveRwys, filterActiveTwys, filterActiveWakes, filterOpType, searchFilter]);

  // Quantidade de filtros operacionais ativos que restringem a amostra
  const hasOperationalRestrictions = useMemo(() => {
    const pistaRestrita = Object.values(filterActiveRwys).some(v => v === false);
    const twyRestrita = Object.values(filterActiveTwys).some(v => v === false);
    const esteiraRestrita = Object.values(filterActiveWakes).some(v => v === false);
    return pistaRestrita || twyRestrita || esteiraRestrita || filterOpType !== 'ALL';
  }, [filterActiveRwys, filterActiveTwys, filterActiveWakes, filterOpType]);

  // 1. CÁLCULO AUTOMÁTICO DO MIX A PARTIR DAS COLETAS FILTRADAS
  const autoMix: WakeMix = useMemo(() => {
    if (filteredColetas.length > 0) {
      const counts: Record<WakeCategory, number> = { SUPER: 0, H: 0, M: 0, L: 0 };
      filteredColetas.forEach(c => {
        counts[c.esteira] = (counts[c.esteira] || 0) + 1;
      });
      const total = filteredColetas.length;
      return {
        super: counts.SUPER / total,
        h: counts.H / total,
        m: counts.M / total,
        l: counts.L / total
      };
    }
    return PRESET_SBSP.mix;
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

  // 2. PARÂMETROS EFETIVOS DAS PISTAS
  const effectiveRunways: RunwayParam[] = useMemo(() => {
    return studyRunways.map(r => {
      const isRwyClosed = filterActiveRwys[r.id] === false;
      const basePu = isRwyClosed ? 0 : r.pu;

      const puVal = getOverride(`pu_${r.id}`, basePu).effective;
      const cVal = getOverride(`c_${r.id}`, r.cNm).effective;

      const speedsArr = {
        SUPER: getOverride(`spdArr_${r.id}_SUPER`, r.speedsArr.SUPER).effective,
        H: getOverride(`spdArr_${r.id}_H`, r.speedsArr.H).effective,
        M: getOverride(`spdArr_${r.id}_M`, r.speedsArr.M).effective,
        L: getOverride(`spdArr_${r.id}_L`, r.speedsArr.L).effective
      };

      const speedsDep = {
        SUPER: getOverride(`spdDep_${r.id}_SUPER`, r.speedsDep.SUPER).effective,
        H: getOverride(`spdDep_${r.id}_H`, r.speedsDep.H).effective,
        M: getOverride(`spdDep_${r.id}_M`, r.speedsDep.M).effective,
        L: getOverride(`spdDep_${r.id}_L`, r.speedsDep.L).effective
      };

      const topp = {
        SUPER: getOverride(`topp_${r.id}_SUPER`, r.topp.SUPER).effective,
        H: getOverride(`topp_${r.id}_H`, r.topp.H).effective,
        M: getOverride(`topp_${r.id}_M`, r.topp.M).effective,
        L: getOverride(`topp_${r.id}_L`, r.topp.L).effective
      };

      const topd = {
        SUPER: getOverride(`topd_${r.id}_SUPER`, r.topd.SUPER).effective,
        H: getOverride(`topd_${r.id}_H`, r.topd.H).effective,
        M: getOverride(`topd_${r.id}_M`, r.topd.M).effective,
        L: getOverride(`topd_${r.id}_L`, r.topd.L).effective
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
  }, [studyRunways, manualOverrides, filterActiveRwys]);

  // Seletor de cabeceira atual
  const currentRwyParam = effectiveRunways.find(r => r.id === selectedRwyId) || effectiveRunways[0] || {
    id: '03',
    name: 'RWY 03',
    pu: 1,
    cNm: 3.1,
    speedsArr: { SUPER: 0, H: 0, M: 62, L: 83 },
    speedsDep: { SUPER: 0, H: 0, M: 70, L: 75 },
    topp: { SUPER: 0, H: 0, M: 53.13, L: 32 },
    topd: { SUPER: 0, H: 0, M: 74.03, L: 48.39 }
  };

  // 3. EXECUTA OS CÁLCULOS POR PISTA (MCA 100-26 ANEXO III)
  const runwaysCalculations = useMemo(() => {
    return effectiveRunways.map(rwy => calculateRunway(rwy, effectiveMix));
  }, [effectiveRunways, effectiveMix]);

  // Resultado da pista selecionada
  const activeRwyCalc = useMemo(() => {
    return runwaysCalculations.find(c => c.runwayId === selectedRwyId) || runwaysCalculations[0] || calculateRunway(currentRwyParam, effectiveMix);
  }, [runwaysCalculations, selectedRwyId, currentRwyParam, effectiveMix]);

  // 4. EXECUTA OS CÁLCULOS DO SISTEMA GLOBAL & PARES ORDENADOS
  const systemResult = useMemo(() => {
    return calculateSystemPistas(runwaysCalculations);
  }, [runwaysCalculations]);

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

    const defaultPu = 1 / (studyRunways.length + 1);
    const updated = studyRunways.map(r => ({ ...r, pu: defaultPu }));

    const newRwy: RunwayParam = {
      id: newId,
      name: `RWY ${newId}`,
      pu: defaultPu,
      cNm: 5,
      speedsArr: { SUPER: 0, H: 140, M: 140, L: 115 },
      speedsDep: { SUPER: 0, H: 155, M: 150, L: 120 },
      topp: { SUPER: 0, H: 60, M: 45, L: 45 },
      topd: { SUPER: 0, H: 90, M: 80, L: 75 }
    };

    setStudyRunways([...updated, newRwy]);
    setSelectedRwyId(newId);
    setNewRwyName('');
  };

  // Remover cabeceira
  const handleRemoveRunway = (rwyId: string) => {
    if (studyRunways.length <= 1) {
      alert('O estudo precisa de pelo menos 1 cabeceira.');
      return;
    }
    const filtered = studyRunways.filter(r => r.id !== rwyId);
    const rebalancedPu = 1 / filtered.length;
    setStudyRunways(filtered.map(r => ({ ...r, pu: rebalancedPu })));
    if (selectedRwyId === rwyId) {
      setSelectedRwyId(filtered[0].id);
    }
  };

  // Importar configurações da tela base / sessão
  const handleImportBaseConfig = () => {
    setIcao(currentAd || 'SBSP');
    const adName =
      currentAd === 'SBJR' ? 'Aeroporto de Jacarepaguá' :
      currentAd === 'SBBE' ? 'Aeroporto Internacional Val-de-Cans – Belém' :
      currentAd === 'SBBR' ? 'Aeroporto Internacional de Brasília – Pres. Juscelino Kubitschek' :
      currentAd === 'SBGR' ? 'Aeroporto Internacional de São Paulo / Guarulhos' :
      'Aeroporto de São Paulo / Congonhas';
    setNomeAeroporto(adName);

    if (rwys && rwys.length > 0) {
      setSistemaPistas(rwys.join('/'));
      const puEach = 1 / rwys.length;
      const created: RunwayParam[] = rwys.map(rName => ({
        id: rName,
        name: `RWY ${rName}`,
        pu: puEach,
        cNm: 5,
        speedsArr: { SUPER: 0, H: 140, M: 140, L: 115 },
        speedsDep: { SUPER: 0, H: 155, M: 150, L: 120 },
        topp: { SUPER: 0, H: 60, M: 45, L: 45 },
        topd: { SUPER: 0, H: 90, M: 80, L: 75 }
      }));
      setStudyRunways(created);
      setSelectedRwyId(created[0].id);
    }
    setShowConfigModal(false);
  };

  // Predefinição rápida
  const handleApplyPreset = (presetKey: 'SBJR' | 'SBSP' | 'SBBR' | 'SBBE') => {
    if (presetKey === 'SBJR') {
      setIcao('SBJR');
      setNomeAeroporto('Aeroporto de Jacarepaguá');
      setSistemaPistas('03/21');
      setStudyRunways(PRESET_SBJR.runways);
      setSelectedRwyId('03');
    } else if (presetKey === 'SBBE') {
      setIcao('SBBE');
      setNomeAeroporto('Aeroporto Internacional Val-de-Cans – Belém');
      setSistemaPistas('07/25');
      setStudyRunways([
        {
          id: '07',
          name: 'RWY 07',
          pu: 0.9966,
          cNm: 9,
          speedsArr: { SUPER: 0, H: 140, M: 140, L: 110 },
          speedsDep: { SUPER: 0, H: 150, M: 145, L: 120 },
          topp: { SUPER: 0, H: 60, M: 40, L: 40 },
          topd: { SUPER: 0, H: 90, M: 70, L: 65 }
        },
        {
          id: '25',
          name: 'RWY 25',
          pu: 0.0034,
          cNm: 9,
          speedsArr: { SUPER: 0, H: 140, M: 140, L: 110 },
          speedsDep: { SUPER: 0, H: 150, M: 145, L: 120 },
          topp: { SUPER: 0, H: 60, M: 45, L: 45 },
          topd: { SUPER: 0, H: 90, M: 75, L: 70 }
        }
      ]);
      setSelectedRwyId('07');
    } else if (presetKey === 'SBBR') {
      setIcao('SBBR');
      setNomeAeroporto('Aeroporto Internacional de Brasília');
      setSistemaPistas('11R/29L - 11L/29R');
      setStudyRunways(PRESET_SBBR.runways);
      setSelectedRwyId('11R');
    } else {
      setIcao('SBSP');
      setNomeAeroporto('Aeroporto de São Paulo / Congonhas');
      setSistemaPistas('17R/35L');
      setStudyRunways(PRESET_SBSP.runways);
      setSelectedRwyId('17R');
    }
    setShowConfigModal(false);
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

      setColetas(result.rows);

      // Se detectar ICAO, atualiza
      if (result.detectedIcao) {
        setIcao(result.detectedIcao);
      }

      // Se detectar novas pistas, pergunta ou adiciona ao estudo
      if (result.detectedRwys.length > 0) {
        const existingIds = new Set(studyRunways.map(r => r.id));
        const newRwysFound = result.detectedRwys.filter(r => !existingIds.has(r));

        if (newRwysFound.length > 0) {
          const puEach = 1 / result.detectedRwys.length;
          const updatedRunways: RunwayParam[] = result.detectedRwys.map(rwyId => {
            const existing = studyRunways.find(r => r.id === rwyId);
            if (existing) return { ...existing, pu: puEach };
            return {
              id: rwyId,
              name: `RWY ${rwyId}`,
              pu: puEach,
              cNm: 5,
              speedsArr: { SUPER: 0, H: 140, M: 140, L: 115 },
              speedsDep: { SUPER: 0, H: 155, M: 150, L: 120 },
              topp: { SUPER: 0, H: 60, M: 45, L: 45 },
              topd: { SUPER: 0, H: 90, M: 80, L: 75 }
            };
          });
          setStudyRunways(updatedRunways);
          setSelectedRwyId(updatedRunways[0].id);
        }
      }

      setActiveTab('COLETAS');
      alert(`Importação concluída com sucesso!\n${result.rows.length} registros carregados.\nPistas identificadas: ${result.detectedRwys.join(', ') || 'Nenhuma nova'}`);
    } catch (err: any) {
      console.error(err);
      alert(`Erro ao ler planilha: ${err.message || 'Formato não suportado'}`);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Exportar XLSX
  const handleExportXlsx = () => {
    exportMetodologiaToXlsx(
      icao,
      nomeAeroporto,
      effectiveMix,
      runwaysCalculations,
      systemResult,
      filteredColetas,
      obrasResult
    );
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
        className={`bg-surface border border-outline-variant shadow-2xl flex flex-col transition-all duration-200 overflow-hidden ${
          isFullscreen ? 'w-full h-full rounded-none' : 'w-full max-w-[96vw] h-[92vh] rounded-2xl'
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
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-widest bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  MCA 100-26 (2025)
                </span>
                {manualCount > 0 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-widest bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    {manualCount} {manualCount === 1 ? 'VARIÁVEL MANUAL' : 'VARIÁVEIS MANUAIS'}
                  </span>
                )}
                {hasOperationalRestrictions && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-widest bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1">
                    <ShieldAlert size={11} /> ESTUDO OPERACIONAL ATIVO
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs font-data-mono font-bold text-primary">
                  {icao} • {nomeAeroporto} ({sistemaPistas})
                </span>
                <button
                  onClick={() => setShowConfigModal(true)}
                  className="text-[10px] text-on-surface-variant hover:text-primary flex items-center gap-1 underline cursor-pointer"
                  title="Customizar Aeródromo e Pistas do Estudo"
                >
                  <Settings size={11} /> Alterar Aeródromo / Cabeceiras
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
              className="px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-emerald-400 border border-outline-variant rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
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
                className="px-2.5 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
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
              onClick={onClose}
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
            badge={`α=${activeRwyCalc.alphaMin.toFixed(2)}m`}
          />
          <TabButton
            active={activeTab === 'SISTEMA_PARES'}
            onClick={() => setActiveTab('SISTEMA_PARES')}
            icon={<TrendingUp size={15} />}
            label="ALFA/BETA E SISTEMA"
            badge={`CSP=${systemResult.cspBalanceada}`}
          />
          <TabButton
            active={activeTab === 'OBRAS'}
            onClick={() => setActiveTab('OBRAS')}
            icon={<Construction size={15} className="text-amber-400" />}
            label="REDUÇÃO DEVIDO A OBRAS"
            badge={`ΔCSP=-${obrasResult.perdaCapacidadeTotal}`}
          />
          <TabButton
            active={activeTab === 'RESUMO'}
            onClick={() => setActiveTab('RESUMO')}
            icon={<BarChart3 size={15} />}
            label="RESUMO GERAL"
            badge={`80%=${systemResult.csp80Percent.toFixed(0)}`}
          />
        </nav>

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
                      className="text-xs text-amber-400 hover:text-amber-300 font-label-caps flex items-center gap-1 cursor-pointer"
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
                            className={`px-2.5 py-1 rounded text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                              active
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40 line-through'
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
                            className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-surface-container text-on-surface border-outline-variant'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40 line-through'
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
                            className={`px-2 py-1 rounded text-xs font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-primary/20 text-primary border-primary/40'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40 line-through'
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
                        className={`px-2 py-1 text-xs rounded font-bold cursor-pointer ${
                          filterOpType === 'ALL' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        TODOS
                      </button>
                      <button
                        onClick={() => setFilterOpType('ARR')}
                        className={`px-2 py-1 text-xs rounded font-bold cursor-pointer ${
                          filterOpType === 'ARR' ? 'bg-emerald-500 text-white' : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        ARR
                      </button>
                      <button
                        onClick={() => setFilterOpType('DEP')}
                        className={`px-2 py-1 text-xs rounded font-bold cursor-pointer ${
                          filterOpType === 'DEP' ? 'bg-amber-500 text-white' : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        DEP
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-surface-container border border-outline-variant rounded-xl overflow-hidden shadow-sm">
                <div className="px-4 py-2.5 bg-surface-container-high border-b border-outline-variant flex items-center justify-between text-xs font-data-mono">
                  <span className="text-on-surface-variant">
                    Mostrando <strong>{filteredColetas.length}</strong> de <strong>{coletas.length}</strong> registros
                  </span>
                  <input
                    type="text"
                    placeholder="Filtrar matrícula ou tipo..."
                    value={searchFilter}
                    onChange={e => setSearchFilter(e.target.value)}
                    className="px-2.5 py-1 text-xs font-data-mono rounded border border-outline-variant bg-surface-container-lowest text-on-surface"
                  />
                </div>

                <div className="overflow-x-auto max-h-[500px]">
                  <table className="w-full text-left border-collapse text-xs font-data-mono">
                    <thead className="sticky top-0 bg-surface-container-high z-10 border-b border-outline-variant font-label-caps text-[11px] text-on-surface-variant">
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">MATRÍCULA</th>
                        <th className="py-2.5 px-3">TIPO</th>
                        <th className="py-2.5 px-3">ESTEIRA</th>
                        <th className="py-2.5 px-3">RWY</th>
                        <th className="py-2.5 px-3">TWY</th>
                        <th className="py-2.5 px-3 text-right bg-emerald-500/10 text-emerald-400">TOPP (s)</th>
                        <th className="py-2.5 px-3 text-right bg-blue-500/10 text-blue-400">OM/THR (s)</th>
                        <th className="py-2.5 px-3 text-right bg-amber-500/10 text-amber-400">TOPD (s)</th>
                        <th className="py-2.5 px-3">REGRA</th>
                        <th className="py-2.5 px-3">OBSERVAÇÃO</th>
                        <th className="py-2.5 px-3">DATA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {filteredColetas.map((c, idx) => (
                        <tr key={c.id} className="hover:bg-surface-container-high/30">
                          <td className="py-2 px-3 text-on-surface-variant">{idx + 1}</td>
                          <td className="py-2 px-3 font-bold text-primary">{c.matricula}</td>
                          <td className="py-2 px-3 font-semibold">{c.tipo}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                c.esteira === 'H'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : c.esteira === 'M'
                                  ? 'bg-blue-500/20 text-blue-300'
                                  : c.esteira === 'SUPER'
                                  ? 'bg-purple-500/20 text-purple-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {c.esteira}
                            </span>
                          </td>
                          <td className="py-2 px-3">{c.runway}</td>
                          <td className="py-2 px-3 text-on-surface-variant">{c.twy || '-'}</td>
                          <td className="py-2 px-3 text-right font-bold text-emerald-400 bg-emerald-500/5">
                            {c.toppSec !== undefined ? `${c.toppSec}s` : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-blue-400 bg-blue-500/5">
                            {c.omThrSec !== undefined ? `${c.omThrSec}s` : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-amber-400 bg-amber-500/5">
                            {c.topdSec !== undefined ? `${c.topdSec}s` : '-'}
                          </td>
                          <td className="py-2 px-3 text-on-surface-variant">{c.regra || 'IFR'}</td>
                          <td className="py-2 px-3 text-on-surface-variant truncate max-w-[200px]" title={c.observacao}>
                            {c.observacao || '-'}
                          </td>
                          <td className="py-2 px-3 text-on-surface-variant">{c.data || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
                        MÉDIA ARITMÉTICA - MIX DE AERONAVES
                      </h3>
                      <p className="text-[11px] text-on-surface-variant font-body-md">
                        Distribuição percentual da frota por esteira de turbulência
                      </p>
                    </div>
                    <span className="text-xs font-data-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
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
                          <th className="py-2.5 px-3">CAT</th>
                          <th className="py-2.5 px-3">AMOSTRAS</th>
                          <th className="py-2.5 px-3 text-right">CALCULADO</th>
                          <th className="py-2.5 px-3 text-right">EFETIVO</th>
                          <th className="py-2.5 px-3 text-center">RESET</th>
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
                              <td className="py-2.5 px-3 font-semibold">{w === 'SUPER' ? 'A' : w === 'H' ? 'B/C' : w === 'M' ? 'D' : 'E'}</td>
                              <td className="py-2.5 px-3 text-on-surface-variant">{count}</td>
                              <td className="py-2.5 px-3 text-right text-on-surface-variant">{(autoVal * 100).toFixed(2)}%</td>
                              <td className="py-2.5 px-3 text-right">
                                <EditableCellInput
                                  value={effectiveVal * 100}
                                  isManual={isManual}
                                  onChange={val => setOverride(`mix_${w.toLowerCase()}`, val / 100)}
                                  unit="%"
                                  step={0.01}
                                />
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {isManual && (
                                  <button
                                    onClick={() => setOverride(`mix_${w.toLowerCase()}`, null)}
                                    className="p-1 hover:bg-surface-container-highest rounded text-amber-400 cursor-pointer"
                                    title="Voltar ao automático"
                                  >
                                    <RotateCcw size={12} />
                                  </button>
                                )}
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

                  <div className="space-y-3">
                    {effectiveRunways.map(rwy => {
                      const isManual = `pu_${rwy.id}` in manualOverrides;
                      return (
                        <div
                          key={rwy.id}
                          className={`p-3 rounded-lg border transition-all ${
                            isManual
                              ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                              : 'bg-surface-container-lowest border-outline-variant'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-label-caps text-xs font-bold text-primary flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                              {rwy.name}
                            </span>
                            <div className="flex items-center gap-2">
                              <EditableCellInput
                                value={rwy.pu * 100}
                                isManual={isManual}
                                onChange={val => setOverride(`pu_${rwy.id}`, val / 100)}
                                unit="%"
                                step={1}
                              />
                              {isManual && (
                                <button
                                  onClick={() => setOverride(`pu_${rwy.id}`, null)}
                                  className="p-1 hover:bg-surface-container-highest rounded text-amber-400 cursor-pointer"
                                  title="Restaurar PU original"
                                >
                                  <RotateCcw size={12} />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="w-full bg-surface-container h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-primary h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(0, rwy.pu * 100))}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'PISTAS' && (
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
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-label-caps font-bold transition-all cursor-pointer ${
                        selectedRwyId === rwy.id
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
                  <span className="px-2 py-0.5 bg-surface-container-lowest rounded border border-outline-variant text-emerald-400 font-bold">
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

                        return (
                          <tr key={w} className="hover:bg-surface-container-high/30">
                            <td className="py-2.5 px-3 font-bold text-left text-primary">{w}</td>
                            <td className="py-2.5 px-3 bg-rose-500/10 text-rose-300 font-semibold">
                              {(mixVal * 100).toFixed(2)}%
                            </td>
                            <td className="py-2.5 px-3 border-l border-outline-variant bg-rose-500/10">
                              <EditableCellInput
                                value={currentRwyParam.speedsArr[w]}
                                isManual={isManualSpdArr}
                                onChange={val => setOverride(`spdArr_${currentRwyParam.id}_${w}`, val)}
                                unit="kt"
                                step={1}
                              />
                            </td>
                            <td className="py-2.5 px-3 border-l border-outline-variant bg-rose-500/10">
                              <EditableCellInput
                                value={currentRwyParam.topd[w]}
                                isManual={isManualTopd}
                                onChange={val => setOverride(`topd_${currentRwyParam.id}_${w}`, val)}
                                unit="s"
                                step={0.5}
                              />
                            </td>
                            <td className="py-2.5 px-3 bg-rose-500/10">
                              <EditableCellInput
                                value={currentRwyParam.topp[w]}
                                isManual={isManualTopp}
                                onChange={val => setOverride(`topp_${currentRwyParam.id}_${w}`, val)}
                                unit="s"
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
                  <div className="flex items-center justify-between px-2">
                    <div>
                      <span className="font-bold text-emerald-400">C - COMPRIMENTO DE APROXIMAÇÃO FINAL:</span>
                      <span className="text-[10px] text-on-surface-variant block">Distância do ponto comum (OM / FAF) até a cabeceira (THR)</span>
                    </div>
                    <EditableCellInput
                      value={currentRwyParam.cNm}
                      isManual={`c_${currentRwyParam.id}` in manualOverrides}
                      onChange={val => setOverride(`c_${currentRwyParam.id}`, val)}
                      unit="NM"
                      step={0.1}
                    />
                  </div>
                  <div className="flex items-center justify-between px-2 md:border-l border-emerald-500/20">
                    <div>
                      <span className="font-bold text-emerald-400">Vm - VELOCIDADE MÉDIA PONDERADA:</span>
                      <span className="text-[10px] text-on-surface-variant block">Média ponderada na aproximação: Σ(pi · Vi)</span>
                    </div>
                    <span className="font-bold text-base text-emerald-300">
                      {activeRwyCalc.velMediaPonderadaKt.toFixed(1)} kt
                    </span>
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
                      {WAKE_ORDER.map(w => (
                        <div key={w} className="p-2.5 bg-surface-container rounded-lg border border-outline-variant text-center space-y-1">
                          <span className="text-[10px] font-bold text-on-surface-variant block">K ({w})</span>
                          <div className="text-sm font-bold text-primary font-data-mono">
                            {activeRwyCalc.fatorK[w].toFixed(2)} NM
                          </div>
                          <span className="text-[9px] text-on-surface-variant block">
                            TOP: {Math.max(currentRwyParam.topd[w], currentRwyParam.topp[w]).toFixed(0)}s
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-on-surface-variant/90 leading-relaxed italic border-t border-outline-variant/60 pt-2">
                      * Conforme a metodologia atualizada da MCA 100-26, o Fator K converte o tempo de ocupação de pista em distância de separação radar (NM), calculando diretamente a separação necessária e o buffer da operação 2A1D, sem necessidade de buffers empíricos adicionais.
                    </p>
                  </div>

                  <div className="border border-outline-variant bg-surface-container-low rounded-xl p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                      <h3 className="font-label-caps text-xs font-bold text-purple-400 flex items-center gap-1.5">
                        <TrendingUp size={14} /> BUFFER 2A1D DA CABECEIRA ({currentRwyParam.name})
                      </h3>
                      <span className="text-xs font-data-mono font-bold text-purple-300">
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
                        <span className="font-bold text-purple-400">{activeRwyCalc.bMin.toFixed(2)} min ({activeRwyCalc.bSec.toFixed(1)}s)</span>
                      </div>
                      <div className="flex justify-between items-center py-1.5 bg-emerald-500/10 px-2.5 rounded border border-emerald-500/30">
                        <span className="font-bold text-emerald-300 text-[11px]">Capacidade Mista de Pousos (A = 60 / (α + b)):</span>
                        <span className="font-bold text-emerald-200 text-sm">{activeRwyCalc.capMistaPousos} pousos/h</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'CALCULOS_RWY' && (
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
                      className={`px-3 py-1.5 rounded-lg text-xs font-label-caps font-bold transition-all cursor-pointer ${
                        selectedRwyId === rwy.id
                          ? 'bg-primary text-on-primary shadow-md'
                          : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
                      }`}
                    >
                      {rwy.name}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-4 text-xs font-data-mono">
                  <span className="text-emerald-400 font-bold">
                    α = {activeRwyCalc.alphaSec.toFixed(2)}s ({activeRwyCalc.alphaMin.toFixed(2)} min) → A = {activeRwyCalc.capArrHora}
                  </span>
                  <span className="text-amber-400 font-bold">
                    β = {activeRwyCalc.betaSec.toFixed(2)}s ({activeRwyCalc.betaMin.toFixed(2)} min) → D = {activeRwyCalc.capDepHora}
                  </span>
                </div>
              </div>

              {/* Lado a Lado: CÁLCULO DO α e CÁLCULO DO β */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* BLOCO CÁLCULO DO α */}
                <div className="bg-surface-container border border-outline-variant rounded-xl p-4 shadow-sm space-y-4">
                  <div className="text-center pb-2 border-b border-outline-variant">
                    <h3 className="font-label-caps text-sm font-bold text-emerald-400">
                      CÁLCULO DO α ({activeRwyCalc.runwayName})
                    </h3>
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Sij (Separação Mínima em Milhas Náuticas):
                    </span>
                    <MatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.sij}
                      format={val => val.toFixed(0)}
                      cellClassName="bg-rose-500/10 text-rose-200"
                    />
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Tij - Tempos de Separação de Aproximação (segundos):
                    </span>
                    <MatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.tijArr}
                      format={val => val.toFixed(0)}
                      cellClassName="bg-rose-500/10 text-rose-200"
                    />
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Pij (Probabilidade pi × pj):
                    </span>
                    <MatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.pij}
                      format={val => (val * 100).toFixed(0) + '%'}
                      cellClassName="bg-rose-500/10 text-rose-200"
                    />
                  </div>

                  <div className="pt-2 text-xs font-data-mono">
                    <div className="flex border border-outline-variant rounded-lg overflow-hidden">
                      <div className="bg-surface-container-high px-3 py-2 flex items-center justify-center font-bold text-emerald-400 text-lg">
                        α
                      </div>
                      <div className="p-2 flex-1 bg-rose-500/10 text-rose-200 font-bold">
                        <div>{activeRwyCalc.alphaSec.toFixed(2)} segundos</div>
                        <div className="text-[10px] text-rose-300/80">{activeRwyCalc.alphaMin.toFixed(2)} minutos</div>
                      </div>
                      <div className="bg-surface-container-high px-3 py-2 flex items-center justify-center font-bold text-primary text-xs font-label-caps">
                        A (CAP. EXCLUSIVA)
                      </div>
                      <div className="bg-emerald-500/20 px-4 py-2 flex items-center justify-center font-bold text-emerald-300 text-xl font-data-mono">
                        {activeRwyCalc.capArrHora} <span className="text-xs ml-1 font-normal">pousos/h</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* BLOCO CÁLCULO DO β */}
                <div className="bg-surface-container border border-outline-variant rounded-xl p-4 shadow-sm space-y-4">
                  <div className="text-center pb-2 border-b border-outline-variant">
                    <h3 className="font-label-caps text-sm font-bold text-amber-400">
                      CÁLCULO DO β ({activeRwyCalc.runwayName})
                    </h3>
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Sij (Separação ICA 100-37 em segundos):
                    </span>
                    <MatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={DEFAULT_TIJ_DEP}
                      format={val => val.toFixed(0)}
                      cellClassName="bg-rose-500/10 text-rose-200"
                    />
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Tij DEP - Tempos de Separação de Decolagem (segundos):
                    </span>
                    <MatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.tijDep}
                      format={val => val.toFixed(0)}
                      cellClassName="bg-rose-500/10 text-rose-200"
                    />
                  </div>

                  <div>
                    <span className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                      Pij (Probabilidade pi × pj):
                    </span>
                    <MatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.pij}
                      format={val => (val * 100).toFixed(0) + '%'}
                      cellClassName="bg-rose-500/10 text-rose-200"
                    />
                  </div>

                  <div className="pt-2 text-xs font-data-mono">
                    <div className="flex border border-outline-variant rounded-lg overflow-hidden">
                      <div className="bg-surface-container-high px-3 py-2 flex items-center justify-center font-bold text-amber-400 text-lg">
                        β
                      </div>
                      <div className="p-2 flex-1 bg-rose-500/10 text-rose-200 font-bold">
                        <div>{activeRwyCalc.betaSec.toFixed(2)} segundos</div>
                        <div className="text-[10px] text-rose-300/80">{activeRwyCalc.betaMin.toFixed(2)} minutos</div>
                      </div>
                      <div className="bg-surface-container-high px-3 py-2 flex items-center justify-center font-bold text-primary text-xs font-label-caps">
                        D (CAP. EXCLUSIVA)
                      </div>
                      <div className="bg-amber-500/20 px-4 py-2 flex items-center justify-center font-bold text-amber-300 text-xl font-data-mono">
                        {activeRwyCalc.capDepHora} <span className="text-xs ml-1 font-normal">dep/h</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'SISTEMA_PARES' && (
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
                      className={`px-3 py-1.5 rounded-lg text-xs font-label-caps font-bold transition-all cursor-pointer ${
                        selectedRwyId === rwy.id
                          ? 'bg-primary text-on-primary shadow-md'
                          : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
                      }`}
                    >
                      {rwy.name}
                    </button>
                  ))}
                </div>
                <div className="text-xs font-data-mono text-purple-400 font-bold">
                  Buffer b = {activeRwyCalc.bMin.toFixed(2)} min ({activeRwyCalc.bSec.toFixed(1)}s)
                </div>
              </div>

              {/* BLOCO CÁLCULOS 2A1D */}
              <div className="bg-surface-container border border-outline-variant rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
                  <h3 className="font-label-caps text-sm font-bold text-purple-400 flex items-center gap-2">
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
                      Matriz Sijb (Espaçamento em Milhas para 2A1D):
                    </span>
                    <MatrixTable
                      headers={WAKE_ORDER}
                      rows={WAKE_ORDER}
                      data={activeRwyCalc.sijb}
                      format={val => val.toFixed(2)}
                      cellClassName="bg-rose-500/10 text-rose-200 font-semibold"
                    />
                  </div>

                  <div className="flex flex-col justify-center space-y-3 bg-surface-container-lowest p-4 rounded-xl border border-outline-variant font-data-mono text-xs">
                    <div className="flex justify-between py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant">Separação Média Sb:</span>
                      <span className="font-bold text-primary">{activeRwyCalc.sbNm.toFixed(2)} NM</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant">Tempo de Separação Sb (Min):</span>
                      <span className="font-bold text-primary">{activeRwyCalc.sbMin.toFixed(2)} MIN ({activeRwyCalc.sbSec.toFixed(1)}s)</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant">Buffer 2A1D (b = Sb - α):</span>
                      <span className="font-bold text-purple-400">{activeRwyCalc.bMin.toFixed(2)} Min ({activeRwyCalc.bSec.toFixed(1)}s)</span>
                    </div>
                    <div className="flex justify-between py-2 bg-emerald-500/10 px-3 rounded text-emerald-300 font-bold text-sm">
                      <span>Capacidade 2A1D Pousos (A = 60 / (α + b)):</span>
                      <span>{activeRwyCalc.capMistaPousos} pousos/h</span>
                    </div>
                  </div>
                </div>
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
                          <th className="py-2 px-3">alfa (min)</th>
                          <th className="py-2 px-3">PU</th>
                          <th className="py-2 px-3">buffer (min)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60">
                        {runwaysCalculations.map(r => (
                          <tr key={r.runwayId} className="hover:bg-surface-container-high/30">
                            <td className="py-2.5 px-3 text-left font-bold text-primary">{r.runwayName}</td>
                            <td className="py-2.5 px-3">{r.alphaMin.toFixed(2)}</td>
                            <td className="py-2.5 px-3 font-semibold text-emerald-400">{(r.pu * 100).toFixed(0)}%</td>
                            <td className="py-2.5 px-3 text-purple-300">{r.bMin.toFixed(2)}</td>
                          </tr>
                        ))}
                        <tr className="bg-surface-container-high font-bold border-t border-outline-variant">
                          <td className="py-2 px-3 text-left">alfabeta / buffer</td>
                          <td className="py-2 px-3 text-emerald-400">{systemResult.alphaGlobalMin.toFixed(2)}</td>
                          <td className="py-2 px-3">100%</td>
                          <td className="py-2 px-3 text-purple-300">{systemResult.bGlobalMin.toFixed(2)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="p-3 bg-surface-container-lowest rounded-lg border border-outline-variant font-data-mono text-xs flex justify-between items-center">
                    <span className="text-on-surface-variant font-bold">Capacidade Balanceada A:</span>
                    <span className="text-lg font-bold text-emerald-400">{systemResult.capBalanceadaArr} pousos/h</span>
                  </div>
                </div>

                <div className="bg-surface-container border border-outline-variant rounded-xl p-5 shadow-sm space-y-4">
                  <h3 className="font-label-caps text-base font-bold text-primary">
                    Capacidade do Sistema
                  </h3>

                  <div className="p-5 bg-surface-container-lowest border border-outline-variant rounded-xl space-y-3 font-data-mono">
                    <div className="flex justify-between items-center text-sm py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant font-semibold">Pousos Balanceados:</span>
                      <span className="text-xl font-bold text-emerald-400">{systemResult.capBalanceadaArr} A</span>
                    </div>
                    <div className="flex justify-between items-center text-sm py-1 border-b border-outline-variant">
                      <span className="text-on-surface-variant font-semibold">Decolagens Balanceadas:</span>
                      <span className="text-xl font-bold text-amber-400">{systemResult.capBalanceadaDep} D</span>
                    </div>
                    <div className="flex justify-between items-center text-base py-2 bg-emerald-500/10 px-3 rounded border border-emerald-500/30">
                      <span className="font-bold text-emerald-300">Csp (Capacidade Sistema de Pistas):</span>
                      <span className="text-2xl font-bold text-emerald-400">{systemResult.cspBalanceada} mov/h</span>
                    </div>
                    <div className="flex justify-between items-center text-xs py-1.5 px-3 bg-blue-500/10 rounded border border-blue-500/20 text-blue-300">
                      <span>80% da CSP (Planejamento ATFM):</span>
                      <span className="font-bold">{systemResult.csp80Percent.toFixed(1)} mov/h</span>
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
                    Borda destacada marca a capacidade balanceada ({systemResult.capBalanceadaArr}, {systemResult.capBalanceadaDep})
                  </span>
                </div>

                <div className="overflow-x-auto pb-2">
                  <table className="border-collapse text-xs font-data-mono text-center">
                    <tbody>
                      <tr className="border-b border-outline-variant bg-surface-container-high/60">
                        {systemResult.paresOrdenados.map((p, i) => (
                          <td
                            key={i}
                            className={`px-3 py-1 font-bold text-emerald-400 border-r border-outline-variant ${
                              p.isBalanced ? 'border-2 border-primary bg-emerald-500/20' : ''
                            }`}
                          >
                            A
                          </td>
                        ))}
                      </tr>
                      <tr className="border-b border-outline-variant">
                        {systemResult.paresOrdenados.map((p, i) => (
                          <td
                            key={i}
                            className={`px-3 py-2 font-bold text-emerald-300 border-r border-outline-variant ${
                              p.isBalanced ? 'border-2 border-primary bg-emerald-500/20 text-base' : ''
                            }`}
                          >
                            {p.a}
                          </td>
                        ))}
                      </tr>
                      <tr className="border-b border-outline-variant">
                        {systemResult.paresOrdenados.map((p, i) => (
                          <td
                            key={i}
                            className={`px-3 py-2 font-bold text-amber-300 border-r border-outline-variant ${
                              p.isBalanced ? 'border-2 border-primary bg-emerald-500/20 text-base' : ''
                            }`}
                          >
                            {p.d}
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-surface-container-high/60">
                        {systemResult.paresOrdenados.map((p, i) => (
                          <td
                            key={i}
                            className={`px-3 py-1 font-bold text-amber-400 border-r border-outline-variant ${
                              p.isBalanced ? 'border-2 border-primary bg-emerald-500/20' : ''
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
          )}

          {activeTab === 'OBRAS' && (
            <div className="space-y-6">
              <MetodologiaHelpCard tabKey="OBRAS" />
              <div className="bg-surface-container border border-amber-500/40 p-5 rounded-xl shadow-sm">
                <div className="flex items-center justify-between pb-3 border-b border-outline-variant mb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-amber-500/20 text-amber-300 rounded-lg">
                      <Construction size={22} />
                    </div>
                    <div>
                      <h3 className="font-label-caps text-base font-bold text-amber-300">
                        ESTUDO DE REDUÇÃO DE CAPACIDADE DEVIDO A OBRAS
                      </h3>
                      <p className="text-xs text-on-surface-variant font-body-md">
                        Informe o deslocamento adicional imposto no táxi durante pousos e decolagens
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-label-caps text-on-surface-variant block">IMPACTO NO CSP</span>
                    <span className="text-xl font-data-mono font-bold text-rose-400">
                      -{obrasResult.perdaCapacidadeTotal} mov/h (
                      {systemResult.cspBalanceada > 0
                        ? ((obrasResult.perdaCapacidadeTotal / systemResult.cspBalanceada) * 100).toFixed(1)
                        : 0}
                      %)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-3.5 bg-surface-container-lowest border border-outline-variant rounded-xl">
                    <span className="text-xs font-label-caps font-bold text-primary block mb-1">
                      DESLOCAMENTO ADICIONAL (POUSO / ARR)
                    </span>
                    <div className="flex items-center gap-2 my-2">
                      <input
                        type="number"
                        step={10}
                        value={obrasConfig.distanciaArrMetros}
                        onChange={e =>
                          setObrasConfig({ ...obrasConfig, distanciaArrMetros: parseFloat(e.target.value) || 0 })
                        }
                        className="w-28 px-2.5 py-1.5 font-data-mono text-base font-bold rounded border border-outline-variant bg-surface-container text-primary"
                      />
                      <span className="text-xs font-data-mono text-on-surface-variant">metros</span>
                    </div>
                    <div className="text-[11px] font-data-mono text-emerald-400">
                      Acréscimo no α: +{obrasResult.tempoAdicionalArrSec.toFixed(2)}s
                    </div>
                  </div>

                  <div className="p-3.5 bg-surface-container-lowest border border-outline-variant rounded-xl">
                    <span className="text-xs font-label-caps font-bold text-primary block mb-1">
                      DESLOCAMENTO ADICIONAL (DECOLAGEM / DEP)
                    </span>
                    <div className="flex items-center gap-2 my-2">
                      <input
                        type="number"
                        step={10}
                        value={obrasConfig.distanciaDepMetros}
                        onChange={e =>
                          setObrasConfig({ ...obrasConfig, distanciaDepMetros: parseFloat(e.target.value) || 0 })
                        }
                        className="w-28 px-2.5 py-1.5 font-data-mono text-base font-bold rounded border border-outline-variant bg-surface-container text-primary"
                      />
                      <span className="text-xs font-data-mono text-on-surface-variant">metros</span>
                    </div>
                    <div className="text-[11px] font-data-mono text-amber-400">
                      Acréscimo no β: +{obrasResult.tempoAdicionalDepSec.toFixed(2)}s
                    </div>
                  </div>

                  <div className="p-3.5 bg-surface-container-lowest border border-outline-variant rounded-xl">
                    <span className="text-xs font-label-caps font-bold text-primary block mb-1">
                      VELOCIDADE DE TÁXI ESTIMADA
                    </span>
                    <div className="flex items-center gap-2 my-2">
                      <input
                        type="number"
                        step={1}
                        value={obrasConfig.taxiSpeedKt}
                        onChange={e =>
                          setObrasConfig({ ...obrasConfig, taxiSpeedKt: parseFloat(e.target.value) || 20 })
                        }
                        className="w-28 px-2.5 py-1.5 font-data-mono text-base font-bold rounded border border-outline-variant bg-surface-container text-primary"
                      />
                      <span className="text-xs font-data-mono text-on-surface-variant">nós (kt)</span>
                    </div>
                    <div className="text-[11px] font-body-md text-on-surface-variant">
                      Fórmula: <code>(Dist / 1852) / Vtaxi × 3600</code>
                    </div>
                  </div>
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
                        <th className="py-2.5 px-3">α ORIGINAL</th>
                        <th className="py-2.5 px-3 text-rose-300">α COM OBRA</th>
                        <th className="py-2.5 px-3">CAP. ARR</th>
                        <th className="py-2.5 px-3">β ORIGINAL</th>
                        <th className="py-2.5 px-3 text-rose-300">β COM OBRA</th>
                        <th className="py-2.5 px-3">CAP. DEP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {obrasResult.runwaysReduzidas.map(r => (
                        <tr key={r.runwayId} className="hover:bg-surface-container-high/30">
                          <td className="py-2.5 px-3 text-left font-bold text-primary">{r.runwayName}</td>
                          <td className="py-2.5 px-3">{r.alphaOriginalSec.toFixed(1)}s</td>
                          <td className="py-2.5 px-3 font-bold text-rose-400">
                            {r.alphaReduzidoSec.toFixed(1)}s ({r.alphaReduzidoMin.toFixed(2)}m)
                          </td>
                          <td className="py-2.5 px-3 font-semibold">
                            {r.capArrOriginal} → <span className="text-rose-400 font-bold">{r.capArrReduzida}</span>
                          </td>
                          <td className="py-2.5 px-3">{r.betaOriginalSec.toFixed(1)}s</td>
                          <td className="py-2.5 px-3 font-bold text-rose-400">
                            {r.betaReduzidoSec.toFixed(1)}s ({r.betaReduzidoMin.toFixed(2)}m)
                          </td>
                          <td className="py-2.5 px-3 font-semibold">
                            {r.capDepOriginal} → <span className="text-rose-400 font-bold">{r.capDepReduzida}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center justify-between font-data-mono">
                  <div>
                    <span className="font-label-caps text-xs text-rose-300 font-bold block">
                      NOVA CAPACIDADE BALANCEADA COM OBRAS:
                    </span>
                    <span className="text-2xl font-bold text-rose-400">
                      {obrasResult.cspBalanceada} mov/h (A={obrasResult.capBalanceadaArr}, D={obrasResult.capBalanceadaDep})
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-on-surface-variant block">Capacidade Pré-Obras:</span>
                    <span className="text-lg font-bold text-primary">{systemResult.cspBalanceada} mov/h</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'RESUMO' && (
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
                  <span className="text-3xl font-data-mono font-bold text-emerald-400">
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
                    <span className="font-bold text-emerald-400">{systemResult.alphaGlobalSec.toFixed(1)}s ({systemResult.alphaGlobalMin.toFixed(2)}m)</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-outline-variant/60">
                    <span>β Médio Ponderado:</span>
                    <span className="font-bold text-amber-400">{systemResult.betaGlobalSec.toFixed(1)}s ({systemResult.betaGlobalMin.toFixed(2)}m)</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-outline-variant/60">
                    <span>Buffer 2A1D Médio:</span>
                    <span className="font-bold text-purple-400">{systemResult.bGlobalSec.toFixed(1)}s ({systemResult.bGlobalMin.toFixed(2)}m)</span>
                  </div>
                  <div className="flex justify-between py-2 bg-emerald-500/10 px-3 rounded text-emerald-300 font-bold">
                    <span>Capacidade Balanceada (A = D):</span>
                    <span>{systemResult.cspBalanceada} mov/h</span>
                  </div>
                  <div className="flex justify-between py-1.5 bg-blue-500/10 px-3 rounded text-blue-300 font-bold">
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
                          <td className="py-2 text-emerald-400">{rc.alphaSec.toFixed(1)}</td>
                          <td className="py-2 text-amber-400">{rc.betaSec.toFixed(1)}</td>
                          <td className="py-2 font-bold">{rc.capArrHora}</td>
                          <td className="py-2 font-bold">{rc.capDepHora}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* MODAL DE CUSTOMIZAÇÃO DO AERÓDROMO E CABECEIRAS */}
      {showConfigModal && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-surface border border-outline-variant rounded-2xl w-full max-w-xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
              <h3 className="font-label-caps text-base font-bold text-primary flex items-center gap-2">
                <Settings size={18} />
                CUSTOMIZAR AERÓDROMO E CABECEIRAS DO ESTUDO
              </h3>
              <button
                onClick={() => setShowConfigModal(false)}
                className="p-1 hover:bg-surface-container-high rounded text-on-surface-variant cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs font-data-mono">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                    CÓDIGO ICAO:
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={icao}
                    onChange={e => setIcao(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 font-bold text-base rounded border border-outline-variant bg-surface-container text-primary"
                  />
                </div>
                <div className="col-span-2">
                  <label className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                    NOME DO AEROPORTO:
                  </label>
                  <input
                    type="text"
                    value={nomeAeroporto}
                    onChange={e => setNomeAeroporto(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-outline-variant bg-surface-container text-on-surface"
                  />
                </div>
              </div>

              <div>
                <label className="font-label-caps text-[11px] text-on-surface-variant font-bold block mb-1">
                  DESIGNAÇÃO DO SISTEMA DE PISTAS (ex: 07/25, 17R/35L):
                </label>
                <input
                  type="text"
                  value={sistemaPistas}
                  onChange={e => setSistemaPistas(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-outline-variant bg-surface-container text-on-surface"
                />
              </div>

              {/* Gerenciador de Cabeceiras */}
              <div className="pt-2 border-t border-outline-variant">
                <span className="font-label-caps text-xs font-bold text-primary block mb-2">
                  CABECEIRAS ATIVAS NO ESTUDO:
                </span>
                <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
                  {studyRunways.map(rwy => (
                    <div
                      key={rwy.id}
                      className="flex items-center justify-between p-2 bg-surface-container-lowest border border-outline-variant rounded-lg"
                    >
                      <span className="font-bold text-primary">{rwy.name} (PU: {(rwy.pu * 100).toFixed(0)}%)</span>
                      <button
                        onClick={() => handleRemoveRunway(rwy.id)}
                        className="p-1 hover:bg-rose-500/20 text-rose-400 rounded cursor-pointer"
                        title="Remover cabeceira"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2 mt-3">
                  <input
                    type="text"
                    placeholder="Nova cabeceira (ex: 07, 25, 09L)..."
                    value={newRwyName}
                    onChange={e => setNewRwyName(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded border border-outline-variant bg-surface-container text-xs"
                  />
                  <button
                    onClick={handleAddRunway}
                    className="px-3 py-1.5 bg-primary text-on-primary rounded text-xs font-label-caps font-bold cursor-pointer"
                  >
                    + ADICIONAR
                  </button>
                </div>
              </div>

              {/* Ações Rápidas */}
              <div className="pt-3 border-t border-outline-variant flex items-center justify-between">
                <button
                  onClick={handleImportBaseConfig}
                  className="text-xs text-primary font-bold underline cursor-pointer"
                >
                  Importar Configurações da Sessão Atual
                </button>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => handleApplyPreset('SBJR')}
                    className="px-2 py-1 text-[11px] bg-primary/20 text-primary font-bold rounded cursor-pointer"
                  >
                    Preset SBJR
                  </button>
                  <button
                    onClick={() => handleApplyPreset('SBBE')}
                    className="px-2 py-1 text-[11px] bg-surface-container-high rounded text-on-surface cursor-pointer"
                  >
                    Preset SBBE
                  </button>
                  <button
                    onClick={() => handleApplyPreset('SBSP')}
                    className="px-2 py-1 text-[11px] bg-surface-container-high rounded text-on-surface cursor-pointer"
                  >
                    Preset SBSP
                  </button>
                  <button
                    onClick={() => handleApplyPreset('SBBR')}
                    className="px-2 py-1 text-[11px] bg-surface-container-high rounded text-on-surface cursor-pointer"
                  >
                    Preset SBBR
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-2 bg-primary text-on-primary font-label-caps text-xs font-bold rounded-lg cursor-pointer"
              >
                CONCLUIR E APLICAR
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
      className={`px-3.5 py-3 font-label-caps text-xs font-bold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
        active
          ? 'border-primary text-primary bg-surface/50'
          : 'border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
      }`}
    >
      {icon}
      <span>{label}</span>
      {badge && (
        <span
          className={`px-1.5 py-0.2 rounded text-[10px] ${
            active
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

// Subcomponente de Input Editável com Formatação Condicional
function EditableCellInput({
  value,
  isManual,
  onChange,
  unit,
  step = 1
}: {
  value: number;
  isManual: boolean;
  onChange: (val: number) => void;
  unit?: string;
  step?: number;
}) {
  return (
    <div className="inline-flex items-center gap-1 justify-end">
      <input
        type="number"
        step={step}
        value={Number(value.toFixed(2))}
        onChange={e => onChange(parseFloat(e.target.value))}
        className={`w-20 px-2 py-1 text-right font-data-mono text-xs rounded border transition-all ${
          isManual
            ? 'bg-amber-500/25 border-amber-500 text-amber-200 font-bold shadow-[0_0_8px_rgba(245,158,11,0.3)]'
            : 'bg-surface-container/70 border-outline-variant text-on-surface focus:border-primary'
        }`}
      />
      {unit && <span className="text-[10px] text-on-surface-variant font-data-mono">{unit}</span>}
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
