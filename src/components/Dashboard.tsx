import React, { useEffect, useState } from 'react';
import { Settings, Download, Moon, Sun, Plus, X, LogOut, SlidersHorizontal, Layers, Edit2, Plane, FileSpreadsheet, Users, Lock as LockIcon, Maximize, Minimize, Search, UploadCloud, Check, BookOpen, Zap, Clock, Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { FlightStrip } from './FlightStrip';
import { ExportModal } from './ExportModal';
import { UserManagementModal } from './UserManagementModal';
import { PasswordModal } from './PasswordModal';
import { ObservationModal } from './ObservationModal';
import { ImportModal } from './ImportModal';
import { TutorialModal } from './TutorialModal';
import { MetodologiaModal } from './MetodologiaModal';
import { Calculator } from 'lucide-react';
import { mockFlights } from '../data';
import { Flight, OperationalConfig } from '../types';
import { auth, db } from '../lib/firebase';
import { signOut } from 'firebase/auth';
import { collection, onSnapshot, doc, setDoc, updateDoc, deleteDoc, writeBatch, deleteField } from 'firebase/firestore';
import { useOfflineStatus } from '../lib/offlineManager';

function parseTimeToMinutes(str: string): number | null {
  if (!str) return null;
  const clean = str.replace(/\D/g, '');
  if (clean.length === 4) {
    const h = parseInt(clean.slice(0, 2), 10);
    const m = parseInt(clean.slice(2, 4), 10);
    if (h >= 0 && h < 24 && m >= 0 && m < 60) return h * 60 + m;
  } else if (clean.length === 3) {
    const h = parseInt(clean.slice(0, 1), 10);
    const m = parseInt(clean.slice(1, 3), 10);
    if (h >= 0 && h < 24 && m >= 0 && m < 60) return h * 60 + m;
  } else if (clean.length === 1 || clean.length === 2) {
    const h = parseInt(clean, 10);
    if (h >= 0 && h < 24) return h * 60;
  }
  return null;
}

interface DashboardProps {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
}

const LOCAL_CONFIG_KEY = 'cgna_operational_config';

export function Dashboard({ theme, toggleTheme }: DashboardProps) {
  const {
    isOnline,
    isForcedOffline,
    isSyncing,
    lastSyncAt,
    syncSuccess,
    setForcedOffline,
    syncNow,
  } = useOfflineStatus();

  const [time, setTime] = useState<string>('');
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState(false);
  const [showMetodologiaModal, setShowMetodologiaModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname.toLowerCase().startsWith('/beta');
  });

  // Detecção do Canal Beta (/beta, ?beta=1, deploy de preview do Vercel ou persistência local)
  const [isBetaChannel, setIsBetaChannel] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname.toLowerCase();
    const query = window.location.search.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const host = window.location.hostname.toLowerCase();

    // Se estiver em um deploy de preview/branch do Vercel ou localhost, ativa automaticamente
    const isPreviewDeployment =
      host.includes('-git-') ||
      host.includes('projects-') ||
      host.includes('localhost') ||
      host.includes('127.0.0.1');

    return (
      isPreviewDeployment ||
      path.includes('/beta') ||
      query.includes('beta') ||
      hash.includes('beta') ||
      localStorage.getItem('app_channel') === 'beta'
    );
  });
  const [operationMode, setOperationMode] = useState<'BOTH' | 'DEP' | 'ARR'>('BOTH');
  const [mobileOpMode, setMobileOpMode] = useState<'DEP' | 'ARR'>('DEP');

  const [flights, setFlights] = useState<Flight[]>([]);
  const [showMoveModal, setShowMoveModal] = useState<string | null>(null);
  const [showObsModal, setShowObsModal] = useState<string | null>(null);
  const [activeAsideModal, setActiveAsideModal] = useState<'AD' | 'RWY' | 'TWY' | 'FAF' | 'HIRO' | null>(null);
  const [holdSearchQuery, setHoldSearchQuery] = useState('');

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  const getInitialConfig = (): Partial<OperationalConfig> => {
    try {
      const saved = localStorage.getItem(LOCAL_CONFIG_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return {};
  };

  const initialConfig = getInitialConfig();

  const [ad, setAd] = useState<string>(initialConfig.ad || 'SBFZ');
  const [rwys, setRwys] = useState<string[]>(initialConfig.rwys ? [...initialConfig.rwys, '', '', '', ''].slice(0, 4) : ['09L', '09R', '', '']);
  const [activeRwyDep, setActiveRwyDep] = useState<string>(initialConfig.activeRwyDep || '09L');
  const [activeRwyArr, setActiveRwyArr] = useState<string>(initialConfig.activeRwyArr || '09R');

  const [twys, setTwys] = useState<string[]>(initialConfig.twys ? [...initialConfig.twys, '', '', '', '', '', '', '', '', '', ''].slice(0, 10) : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', '', '']);
  const [activeTwyDep, setActiveTwyDep] = useState<string>(initialConfig.activeTwyDep || 'A');
  const [activeTwyArr, setActiveTwyArr] = useState<string>(initialConfig.activeTwyArr || 'B');

  const [fafs, setFafs] = useState<string[]>(initialConfig.fafs || ['', '', '']);
  const [hiro, setHiro] = useState<boolean>(initialConfig.hiro ?? false);
  const [hiroSchedule, setHiroSchedule] = useState<{ enabled: boolean; startTime: string; endTime: string }>(
    initialConfig.hiroSchedule || { enabled: false, startTime: '1000', endTime: '1300' }
  );

  // Temporary state for editing in aside modals
  const [tempAd, setTempAd] = useState('');
  const [tempRwys, setTempRwys] = useState<string[]>([]);
  const [tempRwyDep, setTempRwyDep] = useState('');
  const [tempRwyArr, setTempRwyArr] = useState('');
  const [tempTwys, setTempTwys] = useState<string[]>([]);
  const [tempTwyDep, setTempTwyDep] = useState('');
  const [tempTwyArr, setTempTwyArr] = useState('');
  const [tempFafs, setTempFafs] = useState<string[]>([]);
  const [tempHiroAuto, setTempHiroAuto] = useState<boolean>(false);
  const [tempHiroStart, setTempHiroStart] = useState<string>('1000');
  const [tempHiroEnd, setTempHiroEnd] = useState<string>('1300');

  const openAsideModal = (modal: 'AD' | 'RWY' | 'TWY' | 'FAF' | 'HIRO') => {
    if (modal === 'AD') setTempAd(ad);
    if (modal === 'RWY') {
      setTempRwys([...rwys, '', '', '', ''].slice(0, 4));
      setTempRwyDep(activeRwyDep);
      setTempRwyArr(activeRwyArr);
    }
    if (modal === 'TWY') {
      setTempTwys([...twys, '', '', '', '', '', '', '', '', '', ''].slice(0, 10));
      setTempTwyDep(activeTwyDep);
      setTempTwyArr(activeTwyArr);
    }
    if (modal === 'FAF') setTempFafs([...fafs]);
    if (modal === 'HIRO') {
      setTempHiroAuto(hiroSchedule?.enabled ?? false);
      setTempHiroStart(hiroSchedule?.startTime || '1000');
      setTempHiroEnd(hiroSchedule?.endTime || '1300');
    }
    setActiveAsideModal(modal);
  };

  const persistOperationalConfig = async (partial: Partial<OperationalConfig>) => {
    try {
      const updatedConfig: OperationalConfig = {
        ad: partial.ad !== undefined ? partial.ad : ad,
        rwys: (partial.rwys !== undefined ? partial.rwys : rwys).slice(0, 4),
        activeRwyDep: partial.activeRwyDep !== undefined ? partial.activeRwyDep : activeRwyDep,
        activeRwyArr: partial.activeRwyArr !== undefined ? partial.activeRwyArr : activeRwyArr,
        twys: (partial.twys !== undefined ? partial.twys : twys).slice(0, 10),
        activeTwyDep: partial.activeTwyDep !== undefined ? partial.activeTwyDep : activeTwyDep,
        activeTwyArr: partial.activeTwyArr !== undefined ? partial.activeTwyArr : activeTwyArr,
        fafs: partial.fafs !== undefined ? partial.fafs : fafs,
        hiro: partial.hiro !== undefined ? partial.hiro : hiro,
        hiroSchedule: partial.hiroSchedule !== undefined ? partial.hiroSchedule : hiroSchedule,
        updatedAt: Date.now(),
        updatedBy: auth.currentUser?.email || 'OPERATOR'
      };

      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(updatedConfig));
      await setDoc(doc(db, 'settings', 'operational'), updatedConfig, { merge: true });
    } catch (err) {
      console.error('Erro ao persistir configurações operacionais:', err);
    }
  };

  // Real-time Firestore sync for operational configuration
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'operational'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as OperationalConfig;
        if (data.ad) setAd(data.ad);
        if (data.rwys) setRwys([...data.rwys, '', '', '', ''].slice(0, 4));
        if (data.activeRwyDep !== undefined) setActiveRwyDep(data.activeRwyDep);
        if (data.activeRwyArr !== undefined) setActiveRwyArr(data.activeRwyArr);
        if (data.twys) setTwys([...data.twys, '', '', '', '', '', '', '', '', '', ''].slice(0, 10));
        if (data.activeTwyDep !== undefined) setActiveTwyDep(data.activeTwyDep);
        if (data.activeTwyArr !== undefined) setActiveTwyArr(data.activeTwyArr);
        if (data.fafs) setFafs(data.fafs);
        if (data.hiro !== undefined) setHiro(data.hiro);
        if (data.hiroSchedule !== undefined) setHiroSchedule(data.hiroSchedule);

        localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(data));
      } else {
        // Document doesn't exist yet, initialize it
        persistOperationalConfig({
          ad,
          rwys: rwys.slice(0, 4),
          activeRwyDep,
          activeRwyArr,
          twys: twys.slice(0, 10),
          activeTwyDep,
          activeTwyArr,
          fafs,
          hiro,
          hiroSchedule
        });
      }
    });

    return () => unsub();
  }, []);

  const handleLogout = () => {
    signOut(auth);
  };

  const handleCycleRwyDep = () => {
    const valid = rwys.filter(Boolean);
    if (valid.length === 0) return;
    const currIdx = valid.indexOf(activeRwyDep);
    const nextIdx = (currIdx + 1) % valid.length;
    const nextVal = valid[nextIdx];
    setActiveRwyDep(nextVal);
    persistOperationalConfig({ activeRwyDep: nextVal });
  };

  const handleCycleRwyArr = () => {
    const valid = rwys.filter(Boolean);
    if (valid.length === 0) return;
    const currIdx = valid.indexOf(activeRwyArr);
    const nextIdx = (currIdx + 1) % valid.length;
    const nextVal = valid[nextIdx];
    setActiveRwyArr(nextVal);
    persistOperationalConfig({ activeRwyArr: nextVal });
  };

  const handleCycleTwyDep = () => {
    const valid = twys.filter(Boolean);
    if (valid.length === 0) return;
    const currIdx = valid.indexOf(activeTwyDep);
    const nextIdx = (currIdx + 1) % valid.length;
    const nextVal = valid[nextIdx];
    setActiveTwyDep(nextVal);
    persistOperationalConfig({ activeTwyDep: nextVal });
  };

  const handleCycleTwyArr = () => {
    const valid = twys.filter(Boolean);
    if (valid.length === 0) return;
    const currIdx = valid.indexOf(activeTwyArr);
    const nextIdx = (currIdx + 1) % valid.length;
    const nextVal = valid[nextIdx];
    setActiveTwyArr(nextVal);
    persistOperationalConfig({ activeTwyArr: nextVal });
  };

  const handleToggleHiro = () => {
    const nextVal = !hiro;
    setHiro(nextVal);
    persistOperationalConfig({ hiro: nextVal });
  };

  const hiroRef = React.useRef(hiro);
  useEffect(() => {
    hiroRef.current = hiro;
  }, [hiro]);

  const hiroScheduleRef = React.useRef(hiroSchedule);
  useEffect(() => {
    hiroScheduleRef.current = hiroSchedule;
  }, [hiroSchedule]);

  const lastTriggeredActionRef = React.useRef<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(now.toISOString().split('T')[1].split('.')[0] + ' UTC');

      // HIRO Auto Schedule Check (conforme relógio do sistema em UTC)
      const schedule = hiroScheduleRef.current;
      if (schedule && schedule.enabled && schedule.startTime && schedule.endTime) {
        const startMin = parseTimeToMinutes(schedule.startTime);
        const endMin = parseTimeToMinutes(schedule.endTime);

        if (startMin !== null && endMin !== null) {
          const currentUtcHours = now.getUTCHours();
          const currentUtcMinutes = now.getUTCMinutes();
          const currentTotalMin = currentUtcHours * 60 + currentUtcMinutes;

          const dateStr = now.toISOString().slice(0, 10);
          const startTriggerKey = `start_${dateStr}_${startMin}`;
          const endTriggerKey = `end_${dateStr}_${endMin}`;

          // Quando der o horário de início (ex: 1000): mudar HIRO para true, CASO ESTEJA FALSE
          if (currentTotalMin === startMin) {
            if (lastTriggeredActionRef.current !== startTriggerKey) {
              lastTriggeredActionRef.current = startTriggerKey;
              if (!hiroRef.current) {
                setHiro(true);
                persistOperationalConfig({ hiro: true });
              }
            }
          }

          // Quando der o horário de fim (ex: 1300): mudar HIRO para false, CASO ESTEJA TRUE
          if (currentTotalMin === endMin) {
            if (lastTriggeredActionRef.current !== endTriggerKey) {
              lastTriggeredActionRef.current = endTriggerKey;
              if (hiroRef.current) {
                setHiro(false);
                persistOperationalConfig({ hiro: false });
              }
            }
          }
        }
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'flights'), (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Flight));
      setFlights(docs);
    });
    return () => unsub();
  }, []);

  const handleAddStrip = () => {
    const newFlight: Flight = {
      id: 'new-' + Date.now(),
      callsign: 'ACFT',
      type: 'HOLD',
      airport: ad,
      squawk: '',
      aircraft: 'ZZZZ',
      wakeTurbulence: 'M',
      level: '',
      route: '',
      hiro: hiro
    };
    setDoc(doc(db, 'flights', newFlight.id), newFlight).catch(console.error);
  };

  const handleUpdateStrip = (id: string, field: string | Partial<Flight>, value?: any) => {
    const flightRef = doc(db, 'flights', id);
    if (typeof field === 'string') {
      const updates: any = { [field]: value === undefined ? deleteField() : value };
      if (field === 'finished' && value === true) {
        updates.airport = ad;
        const targetFlight = flights.find(f => f.id === id);
        if (targetFlight?.type === 'DEP') {
          updates.adep = ad;
        } else if (targetFlight?.type === 'ARR') {
          updates.ades = ad;
        }
      } else if (field === 'finished' && value === false) {
        updates.assignedAt = Date.now();
      }
      updateDoc(flightRef, updates).catch(console.error);
    } else {
      const cleanFields: any = {};
      Object.entries(field).forEach(([k, v]) => {
        cleanFields[k] = v === undefined ? deleteField() : v;
      });
      if (field.finished === true) {
        cleanFields.airport = ad;
        const targetFlight = flights.find(f => f.id === id);
        if (targetFlight?.type === 'DEP') {
          cleanFields.adep = ad;
        } else if (targetFlight?.type === 'ARR') {
          cleanFields.ades = ad;
        }
      } else if (field.finished === false) {
        cleanFields.assignedAt = Date.now();
      }
      updateDoc(flightRef, cleanFields).catch(console.error);
    }
  };

  const handleMove = (type: 'DEP' | 'ARR') => {
    if (showMoveModal) {
      const flightToMove = flights.find(f => f.id === showMoveModal);
      if (flightToMove) {
        const updates: any = {
          type,
          airport: flightToMove.airport || ad,
          runway: type === 'DEP' ? activeRwyDep : activeRwyArr,
          taxiway: type === 'DEP' ? activeTwyDep : activeTwyArr,
          hiro: hiro,
          assignedAt: Date.now()
        };
        if (type === 'DEP') {
          updates.taxiwayIn = activeTwyDep;
          updates.adep = flightToMove.adep || ad;
        }
        if (type === 'ARR') {
          updates.taxiwayOut = activeTwyArr;
          updates.ades = flightToMove.ades || ad;
        }

        updateDoc(doc(db, 'flights', showMoveModal), updates).catch(console.error);
      }
      setShowMoveModal(null);
    }
  };

  const handleDeleteStrip = (id: string) => {
    deleteDoc(doc(db, 'flights', id)).catch(console.error);
  };

  const handleDragDrop = (id: string, newType: 'DEP' | 'ARR' | 'HOLD') => {
    const f = flights.find(f => f.id === id);
    if (!f) return;

    let updates: Partial<Flight> = {
      type: newType,
      airport: f.airport || ad,
      hiro: (newType === 'DEP' || newType === 'ARR') ? hiro : (f.hiro !== undefined ? f.hiro : hiro),
      assignedAt: newType !== 'HOLD' ? Date.now() : f.assignedAt
    };
    if (newType === 'DEP') {
      updates = {
        ...updates,
        runway: activeRwyDep,
        taxiwayIn: activeTwyDep,
        taxiway: activeTwyDep,
        adep: f.adep || ad
      };
    } else if (newType === 'ARR') {
      updates = {
        ...updates,
        runway: activeRwyArr,
        taxiwayOut: activeTwyArr,
        taxiway: activeTwyArr,
        ades: f.ades || ad
      };
    }

    updateDoc(doc(db, 'flights', id), updates).catch(console.error);
  };

  const sortAssigned = (a: Flight, b: Flight) => {
    if (a.assignedAt && b.assignedAt) return a.assignedAt - b.assignedAt;
    if (a.assignedAt) return 1;
    if (b.assignedAt) return -1;
    return 0;
  };

  const deps = flights.filter(f => f.type === 'DEP' && !f.finished).sort(sortAssigned);
  const arrs = flights.filter(f => f.type === 'ARR' && !f.finished).sort(sortAssigned);
  const news = flights.filter(f => f.type === 'HOLD' && !f.finished &&
    (holdSearchQuery ? (
      f.callsign.toLowerCase().includes(holdSearchQuery.toLowerCase()) ||
      f.aircraft.toLowerCase().includes(holdSearchQuery.toLowerCase())
    ) : true)
  );

  // Effective mobile mode
  const activeMobileOp = operationMode === 'BOTH' ? mobileOpMode : operationMode;

  return (
    <div className="flex flex-col h-screen w-full bg-surface text-on-surface overflow-hidden selection:bg-primary selection:text-on-primary print:hidden">
      {/* Header */}
      <header className="h-12 bg-surface-container-highest border-b border-outline-variant flex justify-between items-center px-3 sm:px-4 shrink-0 z-50 relative">
        {/* Left Section */}
        <div className="flex items-center gap-3 w-1/3">
          <span className="font-label-caps font-bold tracking-widest text-primary text-xs hidden lg:inline">
            SISTEMA DE COLETA // CAPACIDADE ATC
          </span>
          <span className="font-label-caps font-bold tracking-widest text-primary text-xs hidden md:inline lg:hidden">
            CAPACIDADE ATC
          </span>
          {isBetaChannel && (
            <span className="px-2 py-0.5 rounded text-[10px] font-bold font-data-mono tracking-widest bg-amber-500/20 text-amber-300 border border-amber-500/40 hidden sm:inline-flex items-center gap-1">
              CANAL BETA
            </span>
          )}

          {/* Quick desktop/tablet mode switcher */}
          <div className="hidden md:flex items-center gap-1 bg-surface-container/60 p-0.5 rounded-lg border border-outline-variant/40">
            <button
              onClick={() => setOperationMode('BOTH')}
              className={`px-2 py-0.5 rounded text-[10px] font-label-caps transition-colors ${operationMode === 'BOTH' ? 'bg-primary text-on-primary font-bold' : 'text-on-surface-variant hover:text-primary'}`}
            >
              AMBOS
            </button>
            <button
              onClick={() => setOperationMode('DEP')}
              className={`px-2 py-0.5 rounded text-[10px] font-label-caps transition-colors ${operationMode === 'DEP' ? 'bg-functional-dep text-on-primary font-bold' : 'text-on-surface-variant hover:text-primary'}`}
            >
              DEP
            </button>
            <button
              onClick={() => setOperationMode('ARR')}
              className={`px-2 py-0.5 rounded text-[10px] font-label-caps transition-colors ${operationMode === 'ARR' ? 'bg-functional-arr text-on-primary font-bold' : 'text-on-surface-variant hover:text-primary'}`}
            >
              ARR
            </button>
          </div>
        </div>

        {/* Center: Clock */}
        <div className="flex items-center justify-center w-1/3">
          <span className="font-data-mono font-bold text-primary text-[18px] sm:text-[24px] tracking-wider whitespace-nowrap">{time}</span>
        </div>

        {/* Right Section */}
        <div className="flex items-center justify-end gap-2 sm:gap-3 w-1/3">
          {/* Desktop/Tablet Header Actions */}
          <div className="hidden md:flex items-center gap-2 sm:gap-3">
            <button onClick={() => setShowImportModal(true)} className="flex items-center gap-1 text-on-surface-variant hover:text-primary transition-colors group cursor-pointer" title="Importar Tráfegos (PDF/Excel)">
              <UploadCloud size={18} />
              <span className="font-label-caps text-[11px] hidden lg:inline">IMPORTAR</span>
            </button>
            <button onClick={() => setShowExportModal(true)} className="flex items-center gap-1 text-on-surface-variant hover:text-primary transition-colors group cursor-pointer" title="Planilha de Coleta e Dados">
              <FileSpreadsheet size={18} />
              <span className="font-label-caps text-[11px] hidden lg:inline">PLANILHA</span>
            </button>
            <button onClick={toggleTheme} className="text-on-surface-variant hover:text-primary transition-colors p-1 cursor-pointer" title="Toggle Theme">
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>

          {/* Offline / Connectivity Indicator */}
          <button
            onClick={() => setShowSettingsModal(true)}
            className={`flex items-center gap-1.5 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[10px] font-label-caps font-bold transition-all cursor-pointer border ${
              isSyncing
                ? 'bg-blue-500/15 border-blue-500/40 text-blue-400'
                : isForcedOffline || !isOnline
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}
            title={
              isSyncing
                ? 'Sincronizando coletas com a nuvem...'
                : isForcedOffline
                ? 'Modo Campo Ativo (Desconectado da nuvem - gravando localmente no aparelho)'
                : !isOnline
                ? 'Sem conexão de internet (Gravando localmente no aparelho)'
                : 'Online (Nuvem conectada e sincronizada)'
            }
          >
            {isSyncing ? (
              <div className="flex items-center gap-1 text-blue-400">
                <RefreshCw size={11} className="animate-spin" />
                <span className="hidden sm:inline">SINCRONIZANDO</span>
              </div>
            ) : isForcedOffline ? (
              <div className="flex items-center gap-1 text-amber-400">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                <WifiOff size={11} />
                <span className="hidden sm:inline">CAMPO</span>
              </div>
            ) : !isOnline ? (
              <div className="flex items-center gap-1 text-amber-400">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                <WifiOff size={11} />
                <span className="hidden sm:inline">OFFLINE</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span className="hidden sm:inline">ONLINE</span>
              </div>
            )}
          </button>

          <button
            onClick={toggleFullscreen}
            className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
            title="Tela Cheia"
          >
            {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
          </button>

          {/* Settings Gear Button (Always available, main portal on Mobile) */}
          <button
            onClick={() => setShowSettingsModal(true)}
            className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
            title="Configurações e Ferramentas"
          >
            <Settings size={20} />
          </button>

          <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-outline-variant">
            <span className="font-label-caps text-[12px] text-on-surface-variant uppercase">
              {auth.currentUser?.email?.split('@')[0] || 'ALPHA-1'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* Sidebar Aside (Desktop & Tablet) */}
        <aside className="hidden md:flex w-14 lg:w-16 bg-surface-container-low border-r border-outline-variant flex-col items-center py-3 lg:py-4 shrink-0 z-40">
          <div className="flex flex-col gap-2 w-full px-1">
            <SidebarButton
              icon={<Plane size={18} />}
              label="AD"
              onClick={() => openAsideModal('AD')}
            />
            <SidebarButton
              icon={
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 22L8 2" />
                  <path d="M20 22L16 2" />
                  <path d="M12 6L12 10" />
                  <path d="M12 14L12 18" />
                </svg>
              }
              label="RWY"
              onClick={() => openAsideModal('RWY')}
            />
            <SidebarButton
              icon={
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 18h16" />
                  <path d="M4 6h16" />
                  <path d="M12 6v12" />
                </svg>
              }
              label="TWY"
              onClick={() => openAsideModal('TWY')}
            />
            <SidebarButton
              icon={<span className="font-bold text-[18px] leading-none">C</span>}
              label="FAF"
              onClick={() => openAsideModal('FAF')}
            />
            <SidebarButton
              icon={
                <div className="relative flex items-center justify-center">
                  <Zap size={18} className={hiro ? "text-emerald-400 fill-emerald-400" : ""} />
                  {hiroSchedule?.enabled && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-blue-500 animate-pulse" title="Programação Automática Ativa" />
                  )}
                </div>
              }
              label="HIRO"
              onClick={() => openAsideModal('HIRO')}
            />
            <SidebarButton
              icon={<FileSpreadsheet size={18} />}
              label="LOGS"
              onClick={() => setShowExportModal(true)}
            />
          </div>

          <div className="mt-auto w-full px-1 space-y-2">
            {isBetaChannel && (
              <SidebarButton
                icon={<Calculator size={18} className="text-amber-400" />}
                label="METODOLOGIA"
                onClick={() => setShowMetodologiaModal(true)}
              />
            )}
            <SidebarButton
              icon={<BookOpen size={18} />}
              label="TUTORIAL"
              onClick={() => setShowTutorialModal(true)}
            />
            <button onClick={handleLogout} className="flex flex-col items-center w-full py-2 text-on-surface-variant hover:bg-surface-container-high hover:text-error transition-colors rounded-lg cursor-pointer">
              <LogOut size={18} />
              <span className="font-data-mono text-[9px] mt-1">LOGOUT</span>
            </button>
          </div>
        </aside>

        {/* DESKTOP / TABLET WORKSPACE (md and above) */}
        <main className="hidden md:grid flex-1 h-full grid-cols-12 gap-px bg-outline-variant">

          {/* Column 1: DEPARTURES (Shown in BOTH or DEP mode) */}
          {(operationMode === 'BOTH' || operationMode === 'DEP') && (
            <section
              className={`${operationMode === 'BOTH' ? 'col-span-4' : 'col-span-6'} bg-surface flex flex-col overflow-hidden`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('flightId');
                if (id) handleDragDrop(id, 'DEP');
              }}
            >
              <ColumnHeader title="DEPARTURES (DEP)" count={deps.length.toString().padStart(2, '0')} />
              <div className="flex-1 overflow-y-auto p-1 space-y-1 scrollbar-hide">
                {deps.map(f => (
                  <FlightStrip
                    key={f.id}
                    flight={f}
                    onUpdate={handleUpdateStrip}
                    onObsRequest={setShowObsModal} availableRunways={rwys}
                    availableTaxiways={twys}
                    activeTwyIn={activeTwyDep}
                    activeTwyOut={activeTwyArr}
                    activeRwyDep={activeRwyDep}
                    activeRwyArr={activeRwyArr}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Column 2: ARRIVALS (Shown in BOTH or ARR mode) */}
          {(operationMode === 'BOTH' || operationMode === 'ARR') && (
            <section
              className={`${operationMode === 'BOTH' ? 'col-span-4' : 'col-span-6'} bg-surface flex flex-col overflow-hidden`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('flightId');
                if (id) handleDragDrop(id, 'ARR');
              }}
            >
              <ColumnHeader title="ARRIVALS (ARR)" count={arrs.length.toString().padStart(2, '0')} />
              <div className="flex-1 overflow-y-auto p-1 space-y-1 scrollbar-hide">
                {arrs.map(f => (
                  <FlightStrip
                    key={f.id}
                    flight={f}
                    onUpdate={handleUpdateStrip}
                    onObsRequest={setShowObsModal} availableRunways={rwys}
                    availableTaxiways={twys}
                    activeTwyIn={activeTwyDep}
                    activeTwyOut={activeTwyArr}
                    activeRwyDep={activeRwyDep}
                    activeRwyArr={activeRwyArr}
                    fafs={fafs}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Column 3: HOLD STRIPS (Always shown) */}
          <section
            className={`${operationMode === 'BOTH' ? 'col-span-4' : 'col-span-6'
              } bg-surface-container flex flex-col overflow-hidden border-l border-outline-variant`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const id = e.dataTransfer.getData('flightId');
              if (id) handleDragDrop(id, 'HOLD');
            }}
          >
            <div className="h-12 bg-surface-container-highest px-3 flex items-center justify-between border-b border-outline-variant shrink-0 gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant opacity-60" />
                <input
                  type="text"
                  placeholder="Buscar tráfego..."
                  value={holdSearchQuery}
                  onChange={(e) => setHoldSearchQuery(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant rounded pl-7 pr-2 py-1.5 text-xs font-data-mono outline-none focus:border-primary transition-colors text-on-surface uppercase"
                />
                {holdSearchQuery && (
                  <button onClick={() => setHoldSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary">
                    <X size={12} />
                  </button>
                )}
              </div>
              <button
                onClick={handleAddStrip}
                className="shrink-0 bg-blue-600 hover:bg-blue-500 text-white font-bold py-1.5 px-3 rounded shadow-[0_2px_10px_rgba(37,99,235,0.3)] flex items-center justify-center gap-1.5 transition-all active:scale-95"
                title="Nova Strip"
              >
                <Plus size={16} strokeWidth={3} />
                <span className="font-label-caps text-[11px] uppercase tracking-wider hidden xl:inline">Nova Strip</span>
              </button>
            </div>

            <div className="p-1 space-y-1 flex-1 overflow-y-auto scrollbar-hide">
              {news.map(f => (
                <FlightStrip
                  key={f.id}
                  flight={f}
                  onUpdate={handleUpdateStrip}
                  onMoveRequest={setShowMoveModal}
                  onDelete={handleDeleteStrip}
                  onObsRequest={setShowObsModal} availableRunways={rwys}
                  availableTaxiways={twys}
                  activeTwyIn={activeTwyDep}
                  activeTwyOut={activeTwyArr}
                  activeRwyDep={activeRwyDep}
                  activeRwyArr={activeRwyArr}
                />
              ))}
            </div>

            {/* Column 3 Footer */}
            <div className="h-14 bg-surface-container-highest px-3 flex justify-center items-center border-t border-outline-variant shrink-0 gap-3 font-data-mono overflow-x-auto scrollbar-hide">
              <span className="font-bold text-primary text-[18px] tracking-wider shrink-0">{ad}</span>

              <div className="w-[1px] h-7 bg-outline-variant/60 shrink-0"></div>

              {/* DEP Group */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCycleRwyDep}
                  className="font-bold text-primary hover:bg-surface-container-high px-2 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 border border-outline-variant/50 hover:border-outline-variant text-[14px]"
                  title="Clique para alternar a Pista DEP Padrão"
                >
                  <span className="text-[9px] text-on-surface-variant font-normal leading-none mt-[1px]">RWY<br />DEP:</span>
                  <span>{activeRwyDep || '-'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCycleTwyDep}
                  className="font-bold text-primary hover:bg-surface-container-high px-2 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 border border-outline-variant/50 hover:border-outline-variant text-[14px]"
                  title="Clique para alternar a Taxiway DEP Padrão"
                >
                  <span className="text-[9px] text-on-surface-variant font-normal leading-none mt-[1px]">TWY<br />DEP:</span>
                  <span>{activeTwyDep || '-'}</span>
                </button>
              </div>

              <div className="w-[2px] h-8 bg-outline-variant rounded-full shrink-0"></div>

              {/* ARR Group */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCycleRwyArr}
                  className="font-bold text-primary hover:bg-surface-container-high px-2 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 border border-outline-variant/50 hover:border-outline-variant text-[14px]"
                  title="Clique para alternar a Pista ARR Padrão"
                >
                  <span className="text-[9px] text-on-surface-variant font-normal leading-none mt-[1px]">RWY<br />ARR:</span>
                  <span>{activeRwyArr || '-'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCycleTwyArr}
                  className="font-bold text-primary hover:bg-surface-container-high px-2 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 border border-outline-variant/50 hover:border-outline-variant text-[14px]"
                  title="Clique para alternar a Taxiway ARR Padrão"
                >
                  <span className="text-[9px] text-on-surface-variant font-normal leading-none mt-[1px]">TWY<br />ARR:</span>
                  <span>{activeTwyArr || '-'}</span>
                </button>
              </div>

              <div className="w-[1px] h-7 bg-outline-variant/60 shrink-0"></div>

              {/* HIRO Toggle Button */}
              <button
                type="button"
                onClick={handleToggleHiro}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 text-[13px] font-bold shrink-0 ${hiro
                    ? 'text-emerald-400 border-2 border-white bg-emerald-500/10 shadow-[0_0_10px_rgba(52,211,153,0.2)]'
                    : 'text-on-surface-variant border border-outline-variant/50 hover:border-outline-variant bg-surface-container/40'
                  }`}
                title={hiro ? 'Operação HIRO Ativa (Clique para desativar)' : 'Operação HIRO Inativa (Clique para ativar)'}
              >
                <span className="font-label-caps tracking-wider">HIRO</span>
                {hiro ? (
                  <Check size={15} strokeWidth={3} className="text-emerald-400" />
                ) : (
                  <X size={15} strokeWidth={2.5} className="text-on-surface-variant/70" />
                )}
              </button>
            </div>
          </section>
        </main>

        {/* MOBILE RESPONSIVE LAYOUT (below md screen size) */}
        <div className="md:hidden flex-1 flex flex-col h-full bg-surface">

          {/* UPPER PART: HOLD STRIPS (Coluna 3) */}
          <section 
            className="h-1/2 flex flex-col bg-surface-container border-b-2 border-outline-variant overflow-hidden"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const id = e.dataTransfer.getData('flightId');
              if (id) handleDragDrop(id, 'HOLD');
            }}
          >
            <div className="h-11 bg-surface-container-highest px-2 flex items-center justify-between border-b border-outline-variant shrink-0 gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant opacity-60" />
                <input
                  type="text"
                  placeholder="Buscar tráfego..."
                  value={holdSearchQuery}
                  onChange={(e) => setHoldSearchQuery(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant rounded pl-7 pr-2 py-1 text-xs font-data-mono outline-none focus:border-primary transition-colors text-on-surface uppercase"
                />
                {holdSearchQuery && (
                  <button onClick={() => setHoldSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary">
                    <X size={12} />
                  </button>
                )}
              </div>
              <button
                onClick={handleAddStrip}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-1 px-3 rounded text-[11px] font-label-caps flex items-center gap-1 shadow shrink-0"
              >
                <Plus size={14} strokeWidth={3} />
                <span>STRIP</span>
              </button>
            </div>

            <div className="p-1 space-y-1 flex-1 overflow-y-auto scrollbar-hide">
              {news.length === 0 ? (
                <div className="flex items-center justify-center h-full text-on-surface-variant/50 text-xs italic">
                  Nenhuma nova strip no momento
                </div>
              ) : (
                news.map(f => (
                  <FlightStrip
                    key={f.id}
                    flight={f}
                    onUpdate={handleUpdateStrip}
                    onMoveRequest={setShowMoveModal}
                    onDelete={handleDeleteStrip}
                    onObsRequest={setShowObsModal} availableRunways={rwys}
                    availableTaxiways={twys}
                    activeTwyIn={activeTwyDep}
                    activeTwyOut={activeTwyArr}
                    activeRwyDep={activeRwyDep}
                    activeRwyArr={activeRwyArr}
                  />
                ))
              )}
            </div>
          </section>

          {/* LOWER PART: DATA COLLECTION (Coluna 1 DEP ou Coluna 2 ARR) */}
          <section 
            className="h-1/2 flex flex-col bg-surface overflow-hidden"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const id = e.dataTransfer.getData('flightId');
              if (id) handleDragDrop(id, activeMobileOp);
            }}
          >
            {/* Operation mode switcher header for mobile */}
            <div className="h-11 bg-surface-container-high px-3 flex items-center justify-between border-b border-outline-variant shrink-0">
              <div className="flex items-center gap-1 bg-surface-container-lowest p-0.5 rounded-lg border border-outline-variant">
                <button
                  onClick={() => setMobileOpMode('DEP')}
                  className={`px-3 py-1 rounded text-[11px] font-label-caps font-bold transition-all ${activeMobileOp === 'DEP'
                      ? 'bg-functional-dep text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-primary'
                    }`}
                >
                  DEPARTURES ({deps.length})
                </button>
                <button
                  onClick={() => setMobileOpMode('ARR')}
                  className={`px-3 py-1 rounded text-[11px] font-label-caps transition-all ${activeMobileOp === 'ARR'
                      ? 'bg-functional-arr text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-primary'
                    }`}
                >
                  ARRIVALS ({arrs.length})
                </button>
              </div>

              {/* Quick Cycle RWY/TWY info and HIRO on mobile */}
              <div className="flex items-center gap-1.5 font-data-mono text-[11px] text-primary">
                <button onClick={activeMobileOp === 'DEP' ? handleCycleRwyDep : handleCycleRwyArr} className="px-1.5 py-0.5 rounded hover:bg-surface-container border border-outline-variant/40">
                  R:{activeMobileOp === 'DEP' ? activeRwyDep : activeRwyArr}
                </button>
                <button onClick={activeMobileOp === 'DEP' ? handleCycleTwyDep : handleCycleTwyArr} className="px-1.5 py-0.5 rounded hover:bg-surface-container border border-outline-variant/40">
                  T:{activeMobileOp === 'DEP' ? activeTwyDep : activeTwyArr}
                </button>
                <button
                  type="button"
                  onClick={handleToggleHiro}
                  className={`px-1.5 py-0.5 rounded font-bold flex items-center gap-1 transition-all ${hiro
                      ? 'text-emerald-400 border border-white bg-emerald-500/10'
                      : 'text-on-surface-variant border border-outline-variant/40'
                    }`}
                  title="Alternar Operação HIRO"
                >
                  <span>HIRO</span>
                  {hiro ? <Check size={11} strokeWidth={3} /> : <X size={11} />}
                </button>
              </div>
            </div>

            {/* List for Active Operational Strips */}
            <div className="p-1 space-y-1 flex-1 overflow-y-auto scrollbar-hide">
              {activeMobileOp === 'DEP' ? (
                deps.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-on-surface-variant/50 text-xs italic">
                    Nenhuma decolagem pendente
                  </div>
                ) : (
                  deps.map(f => (
                    <FlightStrip
                      key={f.id}
                      flight={f}
                      onUpdate={handleUpdateStrip}
                      onObsRequest={setShowObsModal}
                      availableRunways={rwys}
                      availableTaxiways={twys}
                      activeTwyIn={activeTwyDep}
                      activeTwyOut={activeTwyArr}
                      activeRwyDep={activeRwyDep}
                      activeRwyArr={activeRwyArr}
                    />
                  ))
                )
              ) : (
                arrs.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-on-surface-variant/50 text-xs italic">
                    Nenhum pouso pendente
                  </div>
                ) : (
                  arrs.map(f => (
                    <FlightStrip
                      key={f.id}
                      flight={f}
                      onUpdate={handleUpdateStrip}
                      onObsRequest={setShowObsModal}
                      availableRunways={rwys}
                      availableTaxiways={twys}
                      activeTwyIn={activeTwyDep}
                      activeTwyOut={activeTwyArr}
                      activeRwyDep={activeRwyDep}
                      activeRwyArr={activeRwyArr}
                      fafs={fafs}
                    />
                  ))
                )
              )}
            </div>
          </section>

        </div>
      </div>

      {/* Settings Gear Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface-container-highest border border-outline-variant rounded-2xl shadow-2xl flex flex-col max-w-md w-full max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-outline-variant flex justify-between items-center bg-surface-container">
              <div className="flex items-center gap-2">
                <Settings size={20} className="text-primary" />
                <h3 className="font-label-caps font-bold text-primary text-base">CONFIGURAÇÕES DO SISTEMA</h3>
              </div>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="text-on-surface-variant hover:text-primary p-1.5 rounded-lg hover:bg-surface-container-high transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-6">
              {/* Modo de Operação */}
              <div className="space-y-2">
                <label className="text-xs font-label-caps text-on-surface-variant font-bold tracking-wider flex items-center gap-1.5">
                  <Layers size={14} className="text-primary" /> MODO DE EXIBIÇÃO / OPERAÇÃO
                </label>
                <div className="grid grid-cols-3 gap-2 p-1 bg-surface-container rounded-xl border border-outline-variant">
                  <button
                    onClick={() => setOperationMode('BOTH')}
                    className={`py-2 px-2 rounded-lg font-label-caps text-xs font-bold transition-all flex flex-col items-center gap-1 ${operationMode === 'BOTH' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high'
                      }`}
                  >
                    <span>AMBOS</span>
                    <span className="text-[9px] opacity-80 font-normal">DEP + ARR</span>
                  </button>
                  <button
                    onClick={() => { setOperationMode('DEP'); setMobileOpMode('DEP'); }}
                    className={`py-2 px-2 rounded-lg font-label-caps text-xs font-bold transition-all flex flex-col items-center gap-1 ${operationMode === 'DEP' ? 'bg-functional-dep text-on-primary shadow-sm' : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high'
                      }`}
                  >
                    <span>SÓ DEP</span>
                    <span className="text-[9px] opacity-80 font-normal">Decolagens</span>
                  </button>
                  <button
                    onClick={() => { setOperationMode('ARR'); setMobileOpMode('ARR'); }}
                    className={`py-2 px-2 rounded-lg font-label-caps text-xs font-bold transition-all flex flex-col items-center gap-1 ${operationMode === 'ARR' ? 'bg-functional-arr text-on-primary shadow-sm' : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high'
                      }`}
                  >
                    <span>SÓ ARR</span>
                    <span className="text-[9px] opacity-80 font-normal">Pousos</span>
                  </button>
                </div>
              </div>

              {/* Configurações Operacionais */}
              <div className="space-y-2">
                <label className="text-xs font-label-caps text-on-surface-variant font-bold tracking-wider flex items-center gap-1.5">
                  <SlidersHorizontal size={14} className="text-primary" /> PARÂMETROS DE PISTA E PÁTIO
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => openAsideModal('AD')}
                    className="p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl text-left transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="text-[10px] font-label-caps text-on-surface-variant">AERÓDROMO</div>
                      <div className="font-data-mono font-bold text-primary text-base">{ad}</div>
                    </div>
                    <Edit2 size={16} className="text-on-surface-variant" />
                  </button>

                  <button
                    onClick={() => openAsideModal('RWY')}
                    className="p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl text-left transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="text-[10px] font-label-caps text-on-surface-variant">PISTAS (RWY)</div>
                      <div className="font-data-mono font-bold text-primary text-xs truncate max-w-[90px]">
                        {rwys.filter(Boolean).join(', ') || 'Nenhuma'}
                      </div>
                    </div>
                    <Edit2 size={16} className="text-on-surface-variant" />
                  </button>

                  <button
                    onClick={() => openAsideModal('TWY')}
                    className="p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl text-left transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="text-[10px] font-label-caps text-on-surface-variant">TAXIWAYS (TWY)</div>
                      <div className="font-data-mono font-bold text-primary text-xs truncate max-w-[90px]">
                        {twys.filter(Boolean).join(', ') || 'Nenhuma'}
                      </div>
                    </div>
                    <Edit2 size={16} className="text-on-surface-variant" />
                  </button>

                  <button
                    onClick={() => openAsideModal('FAF')}
                    className="p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl text-left transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="text-[10px] font-label-caps text-on-surface-variant">PONTOS FAF</div>
                      <div className="font-data-mono font-bold text-primary text-xs truncate max-w-[90px]">
                        {fafs.filter(Boolean).join(', ') || 'FAF Padrão'}
                      </div>
                    </div>
                    <Edit2 size={16} className="text-on-surface-variant" />
                  </button>

                  <button
                    onClick={() => { setShowSettingsModal(false); openAsideModal('HIRO'); }}
                    className="p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl text-left transition-colors flex items-center justify-between col-span-2"
                  >
                    <div>
                      <div className="text-[10px] font-label-caps text-on-surface-variant">OPERAÇÃO HIRO</div>
                      <div className="font-data-mono font-bold text-primary text-xs flex items-center gap-2 mt-0.5">
                        <span className={hiro ? "text-emerald-400 font-bold" : "text-on-surface-variant"}>
                          {hiro ? 'ATIVO' : 'INATIVO'}
                        </span>
                        {hiroSchedule?.enabled && (
                          <span className="text-[11px] text-blue-400 font-normal">
                            (Auto: {hiroSchedule.startTime}-{hiroSchedule.endTime}Z)
                          </span>
                        )}
                      </div>
                    </div>
                    <Zap size={16} className={hiro ? "text-emerald-400 fill-emerald-400" : "text-on-surface-variant"} />
                  </button>
                </div>
              </div>

              {/* Ferramentas e Tema */}
              <div className="space-y-2 pt-2 border-t border-outline-variant">
                <label className="text-xs font-label-caps text-on-surface-variant font-bold tracking-wider">
                  SISTEMA E DADOS
                </label>
                <div className="space-y-2">
                  <button
                    onClick={toggleTheme}
                    className="w-full p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      {theme === 'dark' ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} className="text-blue-500" />}
                      <span className="font-label-caps text-xs font-bold">TEMA DA INTERFACE</span>
                    </div>
                    <span className="font-data-mono text-xs text-primary font-bold uppercase">{theme}</span>
                  </button>

                  <button
                    onClick={() => { setShowExportModal(true); setShowSettingsModal(false); }}
                    className="w-full p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet size={18} className="text-primary" />
                      <span className="font-label-caps text-xs font-bold">PLANILHA DE COLETA (LOGS)</span>
                    </div>
                  </button>

                  <button
                    onClick={() => { setShowImportModal(true); setShowSettingsModal(false); }}
                    className="w-full p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <UploadCloud size={18} className="text-primary" />
                      <span className="font-label-caps text-xs font-bold">IMPORTAR TRÁFEGOS</span>
                    </div>
                  </button>

                  <div className="pt-2"></div>
                  <label className="text-xs font-label-caps text-on-surface-variant font-bold tracking-wider flex items-center justify-between">
                    <span>OPERAÇÃO E SINCRONIZAÇÃO OFFLINE</span>
                    {lastSyncAt && (
                      <span className="text-[10px] font-data-mono font-normal opacity-70">
                        Último sync: {new Date(lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </label>

                  {/* Toggle: Modo Campo (Forçar Offline) */}
                  <div className="p-3 bg-surface-container border border-outline-variant rounded-xl space-y-2">
                    <div 
                      className="flex items-center justify-between cursor-pointer select-none" 
                      onClick={() => setForcedOffline(!isForcedOffline)}
                    >
                      <div className="pr-2">
                        <div className="text-xs font-label-caps font-bold text-on-surface flex items-center gap-2">
                          <WifiOff size={15} className={isForcedOffline ? "text-amber-400" : "text-on-surface-variant"} />
                          <span>MODO CAMPO (FORÇAR OFFLINE)</span>
                        </div>
                        <div className="text-[10px] text-on-surface-variant leading-tight mt-1">
                          Desconecta da nuvem para operar em pistas/hangares com sinal oscilante. Todas as coletas são salvas instantaneamente no aparelho.
                        </div>
                      </div>
                      <div className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors shrink-0 ${isForcedOffline ? 'bg-amber-500 justify-end' : 'bg-surface-container-highest justify-start border border-outline-variant'}`}>
                        <div className={`w-4 h-4 rounded-full transition-transform ${isForcedOffline ? 'bg-black' : 'bg-on-surface-variant'}`} />
                      </div>
                    </div>
                  </div>

                  {/* Button: Sincronizar Manualmente */}
                  <button
                    onClick={async () => {
                      await syncNow();
                    }}
                    disabled={isSyncing}
                    className={`w-full p-3 border rounded-xl transition-all flex items-center justify-between cursor-pointer ${
                      isSyncing 
                        ? 'bg-blue-500/15 border-blue-500/40 text-blue-400 cursor-wait'
                        : syncSuccess 
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400' 
                        : 'bg-surface-container hover:bg-surface-container-high border-outline-variant text-primary'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <RefreshCw size={18} className={isSyncing ? "animate-spin text-blue-400" : syncSuccess ? "text-emerald-400" : "text-primary"} />
                      <div className="text-left">
                        <div className="font-label-caps text-xs font-bold">
                          {isSyncing ? 'SINCRONIZANDO COM A NUVEM...' : syncSuccess ? 'SINCRONIZAÇÃO CONCLUÍDA!' : 'SINCRONIZAR MANUALMENTE'}
                        </div>
                        <div className="text-[10px] text-on-surface-variant">
                          {isSyncing ? 'Enviando coletas pendentes...' : syncSuccess ? 'Todos os dados salvos na nuvem com sucesso' : 'Reconectar e enviar todas as coletas locais para a nuvem'}
                        </div>
                      </div>
                    </div>
                    <Wifi size={16} className={isOnline && !isForcedOffline ? "text-emerald-400" : "text-on-surface-variant"} />
                  </button>

                  <div className="pt-2"></div>
                  <label className="text-xs font-label-caps text-on-surface-variant font-bold tracking-wider">
                    CONTA E SEGURANÇA
                  </label>

                  <button
                    onClick={() => { setShowUserModal(true); setShowSettingsModal(false); }}
                    className="w-full p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2 text-primary">
                      <Users size={18} />
                      <span className="font-label-caps text-xs font-bold">GERENCIAR USUÁRIOS</span>
                    </div>
                  </button>

                  <button
                    onClick={() => { setShowPasswordModal(true); setShowSettingsModal(false); }}
                    className="w-full p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2 text-primary">
                      <LockIcon size={18} />
                      <span className="font-label-caps text-xs font-bold">ALTERAR SENHA</span>
                    </div>
                  </button>

                  {isBetaChannel ? (
                    <button
                      onClick={() => { setShowMetodologiaModal(true); setShowSettingsModal(false); }}
                      className="w-full p-3 bg-surface-container hover:bg-surface-container-high border border-amber-500/40 rounded-xl transition-colors flex items-center justify-between text-amber-300 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Calculator size={18} />
                        <span className="font-label-caps text-xs font-bold">METODOLOGIA E CÁLCULOS</span>
                      </div>
                      <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-bold font-data-mono border border-amber-500/30">
                        BETA
                      </span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        window.history.pushState({}, '', '/beta');
                        setIsBetaChannel(true);
                        localStorage.setItem('app_channel', 'beta');
                        setShowMetodologiaModal(true);
                        setShowSettingsModal(false);
                      }}
                      className="w-full p-2.5 bg-surface-container/40 hover:bg-surface-container border border-outline-variant/60 rounded-xl transition-colors flex items-center justify-between text-on-surface-variant text-[11px] cursor-pointer"
                      title="Ativar e acessar o canal de metodologia MCA 100-26"
                    >
                      <div className="flex items-center gap-2">
                        <Calculator size={16} />
                        <span className="font-label-caps">TESTAR METODOLOGIA (CANAL BETA)</span>
                      </div>
                      <span className="text-[10px] text-primary font-bold font-data-mono">/beta</span>
                    </button>
                  )}

                  <button
                    onClick={() => { setShowTutorialModal(true); setShowSettingsModal(false); }}
                    className="w-full p-3 bg-surface-container hover:bg-surface-container-high border border-outline-variant rounded-xl transition-colors flex items-center justify-between text-primary"
                  >
                    <div className="flex items-center gap-2">
                      <BookOpen size={18} />
                      <span className="font-label-caps text-xs font-bold">TUTORIAL E DOCUMENTAÇÃO</span>
                    </div>
                  </button>

                  <button
                    onClick={handleLogout}
                    className="w-full p-3 bg-surface-container hover:bg-error/20 border border-outline-variant hover:border-error/50 rounded-xl transition-colors flex items-center justify-between text-error"
                  >
                    <div className="flex items-center gap-2">
                      <LogOut size={18} />
                      <span className="font-label-caps text-xs font-bold">ENCERRAR SESSÃO</span>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 bg-surface-container border-t border-outline-variant flex justify-end">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="bg-primary text-on-primary font-label-caps font-bold px-6 py-2 rounded-xl text-xs hover:opacity-90 transition-opacity"
              >
                CONCLUÍDO
              </button>
            </div>
          </div>
        </div>
      )}

      {showExportModal && (
        <ExportModal
          onClose={() => setShowExportModal(false)}
          flights={flights}
          currentAd={ad}
          onUpdateFlight={handleUpdateStrip}
          onDeleteFlight={handleDeleteStrip}
          onClearFlights={async (ids) => {
            const batch = writeBatch(db);
            ids.forEach(id => {
              batch.delete(doc(db, 'flights', id));
            });
            await batch.commit().catch(console.error);
          }}
        />
      )}

      {showMoveModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-container-highest p-6 border border-outline-variant rounded-xl shadow-xl flex flex-col gap-6 w-[300px]">
            <h3 className="font-label-caps text-primary text-center">ASSIGN STRIP</h3>
            <div className="flex gap-4">
              <button onClick={() => handleMove('DEP')} className="flex-1 py-3 bg-functional-dep hover:opacity-90 text-on-primary font-bold rounded-lg shadow-lg transition-opacity cursor-pointer">DEP</button>
              <button onClick={() => handleMove('ARR')} className="flex-1 py-3 bg-functional-arr hover:opacity-90 text-on-primary font-bold rounded-lg shadow-lg transition-opacity cursor-pointer">ARR</button>
            </div>
            <button onClick={() => setShowMoveModal(null)} className="mt-2 text-on-surface-variant hover:text-primary font-label-caps text-[10px]">CANCEL</button>
          </div>
        </div>
      )}

      {activeAsideModal === 'AD' && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface-container-highest p-6 border border-outline-variant rounded-xl shadow-xl flex flex-col gap-4 w-[340px]">
            <div className="flex justify-between items-center mb-1">
              <h3 className="font-label-caps text-primary text-sm font-bold">AERÓDROMO (ICAO)</h3>
              <button onClick={() => setActiveAsideModal(null)} className="text-on-surface-variant hover:text-primary"><X size={16} /></button>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-label-caps text-on-surface-variant font-bold">QUADRIGRAMA DO AD</label>
              <input
                type="text"
                value={tempAd}
                onChange={(e) => setTempAd(e.target.value.toUpperCase())}
                maxLength={4}
                className="w-full bg-surface-container/50 border border-outline-variant p-3 font-data-mono text-primary uppercase outline-none focus:border-primary/50 rounded-lg text-center tracking-widest text-xl font-bold"
                placeholder="SBFZ"
                autoFocus
              />
            </div>
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                onClick={() => setActiveAsideModal(null)}
                className="w-1/2 bg-surface-container hover:bg-surface-container-high text-on-surface-variant py-2.5 rounded-lg font-label-caps font-bold transition-colors cursor-pointer"
              >
                CANCELAR
              </button>
              <button
                type="button"
                onClick={async () => {
                  const clean = tempAd.trim().toUpperCase();
                  if (!clean) return;
                  setAd(clean);
                  await persistOperationalConfig({ ad: clean });
                  setActiveAsideModal(null);
                }}
                className="w-1/2 bg-primary text-on-primary py-2.5 rounded-lg font-label-caps font-bold hover:brightness-110 transition-all cursor-pointer shadow-md"
              >
                SALVAR
              </button>
            </div>
          </div>
        </div>
      )}

      {activeAsideModal === 'RWY' && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface-container-highest p-6 border border-outline-variant rounded-xl shadow-xl flex flex-col gap-4 w-[420px]">
            <div className="flex justify-between items-center mb-1">
              <h3 className="font-label-caps text-primary text-sm font-bold">CONFIGURAÇÃO DE PISTAS (RWY)</h3>
              <button onClick={() => setActiveAsideModal(null)} className="text-on-surface-variant hover:text-primary"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[0, 1, 2, 3].map(i => (
                <div key={i} className="space-y-1">
                  <label className="text-[10px] font-label-caps text-on-surface-variant flex gap-1">
                    RWY {i + 1} {i <= 1 ? <span className="text-error">*</span> : ''}
                  </label>
                  <input
                    type="text"
                    value={tempRwys[i] || ''}
                    onChange={(e) => {
                      const next = [...tempRwys];
                      next[i] = e.target.value.toUpperCase();
                      setTempRwys(next);
                      if (!tempRwyDep) setTempRwyDep(next.find(r => r) || '');
                      if (!tempRwyArr) setTempRwyArr(next.find(r => r) || '');
                    }}
                    maxLength={3}
                    className="w-full bg-surface-container/50 border border-outline-variant p-2 font-data-mono text-primary uppercase outline-none focus:border-primary/50 rounded-lg text-center font-bold"
                    placeholder="09L"
                  />
                </div>
              ))}
            </div>

            {/* Pistas Ativas Padrão DEP / ARR */}
            <div className="pt-2 border-t border-outline-variant/60 grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">PISTA PADRÃO DEP</label>
                <select
                  value={tempRwyDep}
                  onChange={(e) => setTempRwyDep(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-data-mono text-primary uppercase rounded-lg text-xs font-bold outline-none cursor-pointer"
                >
                  {tempRwys.filter(Boolean).map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                  {tempRwys.filter(Boolean).length === 0 && <option value="">Nenhuma</option>}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">PISTA PADRÃO ARR</label>
                <select
                  value={tempRwyArr}
                  onChange={(e) => setTempRwyArr(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-data-mono text-primary uppercase rounded-lg text-xs font-bold outline-none cursor-pointer"
                >
                  {tempRwys.filter(Boolean).map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                  {tempRwys.filter(Boolean).length === 0 && <option value="">Nenhuma</option>}
                </select>
              </div>
            </div>

            <div className="flex gap-2 mt-1">
              <button
                type="button"
                onClick={() => setActiveAsideModal(null)}
                className="w-1/2 bg-surface-container hover:bg-surface-container-high text-on-surface-variant py-2.5 rounded-lg font-label-caps font-bold transition-colors cursor-pointer"
              >
                CANCELAR
              </button>
              <button
                type="button"
                onClick={async () => {
                  const cleaned = tempRwys.map(r => (r || '').trim().toUpperCase());
                  const valids = cleaned.filter(Boolean);
                  const chosenDep = valids.includes(tempRwyDep) ? tempRwyDep : (valids[0] || '');
                  const chosenArr = valids.includes(tempRwyArr) ? tempRwyArr : (valids[0] || '');
                  setRwys(cleaned);
                  setActiveRwyDep(chosenDep);
                  setActiveRwyArr(chosenArr);
                  await persistOperationalConfig({
                    rwys: cleaned,
                    activeRwyDep: chosenDep,
                    activeRwyArr: chosenArr
                  });
                  setActiveAsideModal(null);
                }}
                className="w-1/2 bg-primary text-on-primary py-2.5 rounded-lg font-label-caps font-bold hover:brightness-110 transition-all cursor-pointer shadow-md"
              >
                SALVAR CONFIG
              </button>
            </div>
          </div>
        </div>
      )}

      {activeAsideModal === 'TWY' && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface-container-highest p-6 border border-outline-variant rounded-xl shadow-xl flex flex-col gap-4 w-[520px]">
            <div className="flex justify-between items-center mb-1">
              <h3 className="font-label-caps text-primary text-sm font-bold">CONFIGURAÇÃO DE TAXIWAYS (TWY)</h3>
              <button onClick={() => setActiveAsideModal(null)} className="text-on-surface-variant hover:text-primary"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-5 gap-2.5">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => (
                <div key={i} className="space-y-1">
                  <label className="text-[10px] font-label-caps text-on-surface-variant flex gap-1">
                    TWY {i + 1}
                  </label>
                  <input
                    type="text"
                    value={tempTwys[i] || ''}
                    onChange={(e) => {
                      const next = [...tempTwys];
                      next[i] = e.target.value.toUpperCase();
                      setTempTwys(next);
                      if (!tempTwyDep) setTempTwyDep(next.find(t => t) || '');
                      if (!tempTwyArr) setTempTwyArr(next.find(t => t) || '');
                    }}
                    maxLength={2}
                    className="w-full bg-surface-container/50 border border-outline-variant p-2 font-data-mono text-primary uppercase outline-none focus:border-primary/50 rounded-lg text-center font-bold"
                    placeholder={`T${i + 1}`}
                  />
                </div>
              ))}
            </div>

            {/* Taxiways Ativas Padrão DEP / ARR */}
            <div className="pt-2 border-t border-outline-variant/60 grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">TWY PADRÃO DEP (IN)</label>
                <select
                  value={tempTwyDep}
                  onChange={(e) => setTempTwyDep(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-data-mono text-primary uppercase rounded-lg text-xs font-bold outline-none cursor-pointer"
                >
                  {tempTwys.filter(Boolean).map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                  {tempTwys.filter(Boolean).length === 0 && <option value="">Nenhuma</option>}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">TWY PADRÃO ARR (OUT)</label>
                <select
                  value={tempTwyArr}
                  onChange={(e) => setTempTwyArr(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-data-mono text-primary uppercase rounded-lg text-xs font-bold outline-none cursor-pointer"
                >
                  {tempTwys.filter(Boolean).map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                  {tempTwys.filter(Boolean).length === 0 && <option value="">Nenhuma</option>}
                </select>
              </div>
            </div>

            <div className="flex gap-2 mt-1">
              <button
                type="button"
                onClick={() => setActiveAsideModal(null)}
                className="w-1/2 bg-surface-container hover:bg-surface-container-high text-on-surface-variant py-2.5 rounded-lg font-label-caps font-bold transition-colors cursor-pointer"
              >
                CANCELAR
              </button>
              <button
                type="button"
                onClick={async () => {
                  const cleaned = tempTwys.map(t => (t || '').trim().toUpperCase());
                  const valids = cleaned.filter(Boolean);
                  const chosenDep = valids.includes(tempTwyDep) ? tempTwyDep : (valids[0] || '');
                  const chosenArr = valids.includes(tempTwyArr) ? tempTwyArr : (valids[0] || '');
                  setTwys(cleaned);
                  setActiveTwyDep(chosenDep);
                  setActiveTwyArr(chosenArr);
                  await persistOperationalConfig({
                    twys: cleaned,
                    activeTwyDep: chosenDep,
                    activeTwyArr: chosenArr
                  });
                  setActiveAsideModal(null);
                }}
                className="w-1/2 bg-primary text-on-primary py-2.5 rounded-lg font-label-caps font-bold hover:brightness-110 transition-all cursor-pointer shadow-md"
              >
                SALVAR CONFIG
              </button>
            </div>
          </div>
        </div>
      )}

      {activeAsideModal === 'FAF' && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface-container-highest p-6 border border-outline-variant rounded-xl shadow-xl flex flex-col gap-4 w-[340px]">
            <div className="flex justify-between items-center mb-1">
              <h3 className="font-label-caps text-primary text-sm font-bold">FINAL APPROACH FIX (FAF)</h3>
              <button onClick={() => setActiveAsideModal(null)} className="text-on-surface-variant hover:text-primary"><X size={16} /></button>
            </div>
            <div className="flex gap-2">
              {['FAF2', 'FAF 1', 'FAF'].map((label, idx) => (
                <div key={label} className="space-y-1 flex-1">
                  <label className="text-[10px] font-label-caps text-on-surface-variant flex gap-1">
                    {label} {idx === 2 ? <span className="text-error">*</span> : ''}
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    value={tempFafs[idx] || ''}
                    onChange={(e) => {
                      const next = [...tempFafs];
                      next[idx] = e.target.value.toUpperCase();
                      setTempFafs(next);
                    }}
                    className="w-full bg-surface-container/50 border border-outline-variant p-3 font-data-mono text-primary outline-none focus:border-primary/50 rounded-lg text-center text-lg uppercase font-bold"
                    placeholder={idx === 2 ? "FAF" : "00"}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-1">
              <button
                type="button"
                onClick={() => setActiveAsideModal(null)}
                className="w-1/2 bg-surface-container hover:bg-surface-container-high text-on-surface-variant py-2.5 rounded-lg font-label-caps font-bold transition-colors cursor-pointer"
              >
                CANCELAR
              </button>
              <button
                type="button"
                onClick={async () => {
                  const cleaned = tempFafs.map(f => (f || '').trim().toUpperCase());
                  setFafs(cleaned);
                  await persistOperationalConfig({ fafs: cleaned });
                  setActiveAsideModal(null);
                }}
                className="w-1/2 bg-primary text-on-primary py-2.5 rounded-lg font-label-caps font-bold hover:brightness-110 transition-all cursor-pointer shadow-md"
              >
                SALVAR CONFIG
              </button>
            </div>
          </div>
        </div>
      )}

      {activeAsideModal === 'HIRO' && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface-container-highest p-6 border border-outline-variant rounded-xl shadow-xl flex flex-col gap-4 w-[380px]">
            {/* Header */}
            <div className="flex justify-between items-center mb-1">
              <div className="flex items-center gap-2">
                <Zap size={18} className="text-primary" />
                <h3 className="font-label-caps text-primary text-sm font-bold">CONFIGURAÇÃO HIRO</h3>
              </div>
              <button onClick={() => setActiveAsideModal(null)} className="text-on-surface-variant hover:text-primary cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {/* Current Status and Live UTC Clock */}
            <div className="p-3 bg-surface-container/60 border border-outline-variant/60 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-[10px] font-label-caps text-on-surface-variant">RELÓGIO UTC (SISTEMA)</div>
                <div className="font-data-mono font-bold text-primary text-sm tracking-wider">{time}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleHiro}
                  className={`px-2.5 py-1 rounded-lg text-xs font-label-caps font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    hiro 
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50' 
                      : 'bg-surface-container text-on-surface-variant border border-outline-variant'
                  }`}
                  title="Clique para alternar o status HIRO imediatamente"
                >
                  <span className={`w-2 h-2 rounded-full ${hiro ? 'bg-emerald-400 animate-pulse' : 'bg-on-surface-variant/40'}`}></span>
                  <span>{hiro ? 'HIRO ATIVO' : 'HIRO INATIVO'}</span>
                </button>
              </div>
            </div>

            {/* Time inputs: Start and End */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold flex items-center gap-1">
                  <Clock size={11} className="text-primary" /> INÍCIO (UTC)
                </label>
                <input
                  type="text"
                  value={tempHiroStart}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9:]/g, '').slice(0, 5);
                    setTempHiroStart(clean);
                  }}
                  placeholder="1000"
                  maxLength={5}
                  className="w-full bg-surface-container/50 border border-outline-variant p-2.5 font-data-mono text-primary uppercase outline-none focus:border-primary/50 rounded-lg text-center font-bold text-base"
                />
                <span className="text-[9px] text-on-surface-variant block text-center opacity-70">Ex: 1000 ou 10:00</span>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold flex items-center gap-1">
                  <Clock size={11} className="text-primary" /> FIM (UTC)
                </label>
                <input
                  type="text"
                  value={tempHiroEnd}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9:]/g, '').slice(0, 5);
                    setTempHiroEnd(clean);
                  }}
                  placeholder="1300"
                  maxLength={5}
                  className="w-full bg-surface-container/50 border border-outline-variant p-2.5 font-data-mono text-primary uppercase outline-none focus:border-primary/50 rounded-lg text-center font-bold text-base"
                />
                <span className="text-[9px] text-on-surface-variant block text-center opacity-70">Ex: 1300 ou 13:00</span>
              </div>
            </div>

            {/* Toggle: Auto Activation */}
            <div className="p-3 bg-surface-container/50 border border-outline-variant/60 rounded-xl space-y-2">
              <div className="flex items-center justify-between cursor-pointer select-none" onClick={() => setTempHiroAuto(!tempHiroAuto)}>
                <div className="pr-2">
                  <div className="text-xs font-label-caps font-bold text-on-surface">ATIVAÇÃO AUTOMÁTICA</div>
                  <div className="text-[10px] text-on-surface-variant leading-tight mt-0.5">
                    Alternar HIRO automaticamente conforme a programação UTC
                  </div>
                </div>
                <div className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${tempHiroAuto ? 'bg-primary justify-end' : 'bg-surface-container-highest justify-start border border-outline-variant'}`}>
                  <div className={`w-4 h-4 rounded-full transition-transform ${tempHiroAuto ? 'bg-on-primary' : 'bg-on-surface-variant'}`} />
                </div>
              </div>

              {tempHiroAuto && (
                <div className="pt-2 border-t border-outline-variant/40 text-[10px] font-data-mono text-primary flex items-start gap-1.5">
                  <span className="text-blue-400 font-bold">ℹ</span>
                  <span>
                    Às <strong>{tempHiroStart || '--'}Z</strong> mudará HIRO para <strong>TRUE</strong> (caso esteja FALSE).
                    <br />
                    Às <strong>{tempHiroEnd || '--'}Z</strong> mudará HIRO para <strong>FALSE</strong> (caso esteja TRUE).
                  </span>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 mt-1">
              <button
                type="button"
                onClick={() => setActiveAsideModal(null)}
                className="w-1/2 bg-surface-container hover:bg-surface-container-high text-on-surface-variant py-2.5 rounded-lg font-label-caps font-bold transition-colors cursor-pointer"
              >
                CANCELAR
              </button>
              <button
                type="button"
                onClick={async () => {
                  const cleanStart = tempHiroStart.trim();
                  const cleanEnd = tempHiroEnd.trim();
                  const newSchedule = {
                    enabled: tempHiroAuto,
                    startTime: cleanStart || '1000',
                    endTime: cleanEnd || '1300'
                  };
                  setHiroSchedule(newSchedule);

                  // If auto is enabled and current time is already inside the window, activate if currently false
                  let nextHiro = hiro;
                  if (tempHiroAuto) {
                    const startM = parseTimeToMinutes(newSchedule.startTime);
                    const endM = parseTimeToMinutes(newSchedule.endTime);
                    if (startM !== null && endM !== null) {
                      const now = new Date();
                      const curM = now.getUTCHours() * 60 + now.getUTCMinutes();
                      let isInside = false;
                      if (startM < endM) {
                        isInside = curM >= startM && curM < endM;
                      } else if (startM > endM) {
                        isInside = curM >= startM || curM < endM;
                      }
                      if (isInside && !hiro) {
                        nextHiro = true;
                        setHiro(true);
                      }
                    }
                  }

                  await persistOperationalConfig({
                    hiro: nextHiro,
                    hiroSchedule: newSchedule
                  });
                  setActiveAsideModal(null);
                }}
                className="w-1/2 bg-primary text-on-primary py-2.5 rounded-lg font-label-caps font-bold hover:brightness-110 transition-all cursor-pointer shadow-md"
              >
                SALVAR CONFIG
              </button>
            </div>
          </div>
        </div>
      )}

      {showUserModal && (
        <UserManagementModal onClose={() => setShowUserModal(false)} />
      )}
      {showPasswordModal && (
        <PasswordModal onClose={() => setShowPasswordModal(false)} />
      )}
      {showMetodologiaModal && (
        <MetodologiaModal
          onClose={() => setShowMetodologiaModal(false)}
          flights={flights}
          currentAd={ad}
          rwys={rwys}
        />
      )}
      {showTutorialModal && (
        <TutorialModal onClose={() => setShowTutorialModal(false)} />
      )}
      {showObsModal && (
        <ObservationModal
          flight={flights.find(f => f.id === showObsModal)!}
          onClose={() => setShowObsModal(null)}
          onSave={(id, obs) => {
            handleUpdateStrip(id, 'observacao', obs);
            setShowObsModal(null);
          }}
        />
      )}
      {showImportModal && (
        <ImportModal
          onClose={() => setShowImportModal(false)}
          currentAd={ad}
          currentHiro={hiro}
          onImport={async (importedFlights) => {
            const batch = writeBatch(db);
            importedFlights.forEach(f => {
              batch.set(doc(db, 'flights', f.id!), f);
            });
            await batch.commit().catch(console.error);
            setShowImportModal(false);
          }}
        />
      )}
    </div>
  );
}

function ColumnHeader({ title, count }: { title: string, count: string }) {
  return (
    <div className="h-8 bg-surface-container-high px-2 flex items-center justify-between border-b border-outline-variant shrink-0 font-data-mono">
      <h2 className="font-label-caps text-[11px] text-primary">{title}</h2>
      <span className="text-[12px] text-on-surface-variant font-bold">{count}</span>
    </div>
  );
}

function SidebarButton({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active?: boolean, onClick?: () => void }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center py-2 w-full transition-colors cursor-pointer rounded-lg ${active
        ? 'bg-secondary-container text-on-secondary-container border-l-2 border-secondary scale-95 duration-75'
        : 'text-on-surface-variant hover:bg-surface-container-high hover:text-primary'
      }`}>
      {icon}
      <span className="font-data-mono text-[9px] mt-1 tracking-wider">{label}</span>
    </button>
  );
}
