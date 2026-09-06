import React, { useState } from 'react';
import { X, Pencil, Save, Clock, Plane, Check } from 'lucide-react';
import { Flight } from '../types';

interface EditFlightModalProps {
  flight: Flight;
  onClose: () => void;
  onSave: (id: string, updates: Partial<Flight>) => void;
}

function formatHHMMSS(ms?: number) {
  if (!ms) return '';
  const d = new Date(ms);
  const h = d.getUTCHours().toString().padStart(2, '0');
  const m = d.getUTCMinutes().toString().padStart(2, '0');
  const s = d.getUTCSeconds().toString().padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function parseHHMMSSToMs(str: string, baseMs?: number): number | undefined {
  const clean = str.trim();
  if (!clean) return undefined;
  const parts = clean.split(':');
  if (parts.length < 2) return undefined;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const s = parts[2] ? parseInt(parts[2], 10) : 0;
  if (isNaN(h) || isNaN(m) || isNaN(s)) return undefined;

  const d = new Date(baseMs || Date.now());
  d.setUTCHours(h, m, s, 0);
  return d.getTime();
}

function getDiffSecs(start?: number, end?: number) {
  if (!start || !end) return '';
  return Math.floor((end - start) / 1000).toString();
}

export function EditFlightModal({ flight, onClose, onSave }: EditFlightModalProps) {
  const [callsign, setCallsign] = useState(flight.callsign || '');
  const [aircraft, setAircraft] = useState(flight.aircraft || '');
  const [wakeTurbulence, setWakeTurbulence] = useState(flight.wakeTurbulence || 'M');
  const [type, setType] = useState<'DEP' | 'ARR' | 'HOLD'>(flight.type || 'DEP');
  const [airport, setAirport] = useState(flight.airport || '');
  const [adep, setAdep] = useState(flight.adep || '');
  const [ades, setAdes] = useState(flight.ades || '');
  const [runway, setRunway] = useState(flight.runway || '');
  const [taxiway, setTaxiway] = useState(flight.taxiway || flight.taxiwayIn || flight.taxiwayOut || '');
  const [hiro, setHiro] = useState<boolean>(flight.hiro ?? false);
  const [observacao, setObservacao] = useState(flight.observacao || '');

  // DEP checkpoints (in HH:MM:SS)
  const [inicioStr, setInicioStr] = useState(formatHHMMSS(flight.inicioTime));
  const [autorizacaoStr, setAutorizacaoStr] = useState(formatHHMMSS(flight.autorizacaoTime));
  const [ingressoStr, setIngressoStr] = useState(formatHHMMSS(flight.ingressoTime));
  const [reacaoStr, setReacaoStr] = useState(formatHHMMSS(flight.reacaoTime));
  const [corridaStr, setCorridaStr] = useState(formatHHMMSS(flight.corridaTime));

  // ARR checkpoints (in HH:MM:SS)
  const [faf2Str, setFaf2Str] = useState(formatHHMMSS(flight.faf2Time));
  const [faf1Str, setFaf1Str] = useState(formatHHMMSS(flight.faf1Time));
  const [fafStr, setFafStr] = useState(formatHHMMSS(flight.fafTime));
  const [thrStr, setThrStr] = useState(formatHHMMSS(flight.thrTime));
  const [pLivreStr, setPLivreStr] = useState(formatHHMMSS(flight.pLivreTime));

  // Base timestamp reference
  const baseMs = flight.inicioTime || flight.thrTime || flight.fafTime || Date.now();

  // Parse strings to ms for live delta calculation
  const parsedInicio = parseHHMMSSToMs(inicioStr, baseMs);
  const parsedAut = parseHHMMSSToMs(autorizacaoStr, baseMs);
  const parsedIngresso = parseHHMMSSToMs(ingressoStr, baseMs);
  const parsedReacao = parseHHMMSSToMs(reacaoStr, baseMs);
  const parsedCorrida = parseHHMMSSToMs(corridaStr, baseMs);

  const parsedFaf2 = parseHHMMSSToMs(faf2Str, baseMs);
  const parsedFaf1 = parseHHMMSSToMs(faf1Str, baseMs);
  const parsedFaf = parseHHMMSSToMs(fafStr, baseMs);
  const parsedThr = parseHHMMSSToMs(thrStr, baseMs);
  const parsedPLivre = parseHHMMSSToMs(pLivreStr, baseMs);

  // Live metrics calculation
  const liveIngresso = type === 'DEP' ? getDiffSecs(parsedInicio, parsedIngresso) : '';
  const prevToCorrida = parsedReacao || parsedAut || parsedIngresso || parsedInicio;
  const liveCorrida = type === 'DEP' ? getDiffSecs(prevToCorrida, parsedCorrida) : '';
  let liveTopd = '';
  if (type === 'DEP' && parsedIngresso && parsedCorrida) {
    const ingSecs = parsedInicio ? Math.floor((parsedIngresso - parsedInicio) / 1000) : 0;
    const corSecs = prevToCorrida ? Math.floor((parsedCorrida - prevToCorrida) / 1000) : 0;
    liveTopd = (ingSecs + corSecs).toString();
  }

  const liveFaf2 = type === 'ARR' ? getDiffSecs(parsedFaf2, parsedThr) : '';
  const liveFaf1 = type === 'ARR' ? getDiffSecs(parsedFaf1, parsedThr) : '';
  const liveFaf = type === 'ARR' ? getDiffSecs(parsedFaf, parsedThr) : '';
  const liveTopp = type === 'ARR' ? getDiffSecs(parsedThr, parsedPLivre) : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const cleanCallsign = callsign.trim().toUpperCase();
    if (!cleanCallsign) {
      alert('Indicativo de chamada é obrigatório.');
      return;
    }

    const updates: Partial<Flight> = {
      callsign: cleanCallsign,
      aircraft: aircraft.trim().toUpperCase() || 'ZZZZ',
      wakeTurbulence: wakeTurbulence.toUpperCase(),
      type,
      airport: airport.trim().toUpperCase(),
      adep: adep.trim().toUpperCase(),
      ades: ades.trim().toUpperCase(),
      runway: runway.trim().toUpperCase(),
      taxiway: taxiway.trim().toUpperCase(),
      hiro,
      observacao: observacao.trim().toUpperCase()
    };

    if (type === 'DEP') {
      updates.taxiwayIn = taxiway.trim().toUpperCase();
      updates.inicioTime = parseHHMMSSToMs(inicioStr, baseMs);
      updates.autorizacaoTime = parseHHMMSSToMs(autorizacaoStr, baseMs);
      updates.ingressoTime = parseHHMMSSToMs(ingressoStr, baseMs);
      updates.reacaoTime = parseHHMMSSToMs(reacaoStr, baseMs);
      updates.corridaTime = parseHHMMSSToMs(corridaStr, baseMs);
    } else if (type === 'ARR') {
      updates.taxiwayOut = taxiway.trim().toUpperCase();
      updates.faf2Time = parseHHMMSSToMs(faf2Str, baseMs);
      updates.faf1Time = parseHHMMSSToMs(faf1Str, baseMs);
      updates.fafTime = parseHHMMSSToMs(fafStr, baseMs);
      updates.thrTime = parseHHMMSSToMs(thrStr, baseMs);
      updates.pLivreTime = parseHHMMSSToMs(pLivreStr, baseMs);
    }

    onSave(flight.id, updates);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="bg-surface-bright border border-outline-variant rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-outline-variant bg-surface-container-lowest flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary/10 text-primary rounded-xl">
              <Pencil size={20} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-primary font-label-caps tracking-wide">
                EDITAR REGISTRO // {flight.callsign}
              </h2>
              <p className="text-xs text-on-surface-variant font-data-mono">
                Ajuste os dados de identificação, aeródromos e cronometragem.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-full transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 font-data-mono text-xs">
          
          {/* Section 1: Identificação do Voo */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-primary font-label-caps font-bold text-[11px] pb-1 border-b border-outline-variant/60">
              <Plane size={14} />
              <span>DADOS DA AERONAVE E OPERAÇÃO</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">INDICATIVO *</label>
                <input
                  type="text"
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value.toUpperCase())}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-bold text-primary rounded-lg uppercase outline-none focus:border-primary"
                  placeholder="GLO1234"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">EQUIPAMENTO</label>
                <input
                  type="text"
                  value={aircraft}
                  onChange={(e) => setAircraft(e.target.value.toUpperCase())}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-bold text-on-surface rounded-lg uppercase outline-none focus:border-primary"
                  placeholder="B738"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">ESTEIRA</label>
                <select
                  value={wakeTurbulence}
                  onChange={(e) => setWakeTurbulence(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-bold text-on-surface rounded-lg outline-none cursor-pointer focus:border-primary"
                >
                  <option value="S">S (Super)</option>
                  <option value="H">H (Heavy)</option>
                  <option value="M">M (Medium)</option>
                  <option value="L">L (Light)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">OPERAÇÃO</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as any)}
                  className={`w-full bg-surface-container border border-outline-variant p-2 font-bold rounded-lg outline-none cursor-pointer focus:border-primary ${
                    type === 'DEP' ? 'text-functional-dep' : type === 'ARR' ? 'text-functional-arr' : 'text-on-surface'
                  }`}
                >
                  <option value="DEP">DEP (Decolagem)</option>
                  <option value="ARR">ARR (Pouso)</option>
                  <option value="HOLD">HOLD (Espera)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Aeródromos, RWY, TWY e HIRO */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-primary font-label-caps font-bold text-[11px] pb-1 border-b border-outline-variant/60">
              <div className="flex items-center gap-2">
                <span>AERÓDROMOS, PISTA E TÁXI</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">AD COLETADO</label>
                <input
                  type="text"
                  value={airport}
                  onChange={(e) => setAirport(e.target.value.toUpperCase())}
                  maxLength={4}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-bold text-primary rounded-lg uppercase outline-none focus:border-primary text-center"
                  placeholder="SBFZ"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">ADEP</label>
                <input
                  type="text"
                  value={adep}
                  onChange={(e) => setAdep(e.target.value.toUpperCase())}
                  maxLength={4}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-bold text-on-surface rounded-lg uppercase outline-none focus:border-primary text-center"
                  placeholder="SBSP"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">ADES</label>
                <input
                  type="text"
                  value={ades}
                  onChange={(e) => setAdes(e.target.value.toUpperCase())}
                  maxLength={4}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-bold text-on-surface rounded-lg uppercase outline-none focus:border-primary text-center"
                  placeholder="SBGL"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">PISTA (RWY)</label>
                <input
                  type="text"
                  value={runway}
                  onChange={(e) => setRunway(e.target.value.toUpperCase())}
                  maxLength={3}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-bold text-on-surface rounded-lg uppercase outline-none focus:border-primary text-center"
                  placeholder="09L"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">TÁXI (TWY)</label>
                <input
                  type="text"
                  value={taxiway}
                  onChange={(e) => setTaxiway(e.target.value.toUpperCase())}
                  maxLength={3}
                  className="w-full bg-surface-container border border-outline-variant p-2 font-bold text-on-surface rounded-lg uppercase outline-none focus:border-primary text-center"
                  placeholder="A"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">HIRO</label>
                <button
                  type="button"
                  onClick={() => setHiro(!hiro)}
                  className={`w-full py-2 px-3 rounded-lg font-bold font-data-mono text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                    hiro
                      ? 'bg-emerald-500/20 text-emerald-400 border-white'
                      : 'bg-surface-container text-on-surface-variant border-outline-variant/60'
                  }`}
                >
                  {hiro ? <Check size={14} className="text-white" /> : <X size={14} />}
                  <span>{hiro ? 'SIM' : 'NÃO'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Section 3: Checkpoints de Tempo */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-primary font-label-caps font-bold text-[11px] pb-1 border-b border-outline-variant/60">
              <div className="flex items-center gap-2">
                <Clock size={14} />
                <span>CRONOMETRAGEM (HORÁRIOS UTC EM HH:MM:SS)</span>
              </div>
              <span className="text-[10px] text-on-surface-variant font-normal">
                Deixe em branco para desmarcar um marco.
              </span>
            </div>

            {type === 'DEP' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">1. INÍCIO</label>
                    <input
                      type="text"
                      value={inicioStr}
                      onChange={(e) => setInicioStr(e.target.value)}
                      placeholder="14:00:00"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">2. AUTORIZAÇÃO</label>
                    <input
                      type="text"
                      value={autorizacaoStr}
                      onChange={(e) => setAutorizacaoStr(e.target.value)}
                      placeholder="14:02:15"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">3. INGRESSO</label>
                    <input
                      type="text"
                      value={ingressoStr}
                      onChange={(e) => setIngressoStr(e.target.value)}
                      placeholder="14:03:00"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">4. REAÇÃO</label>
                    <input
                      type="text"
                      value={reacaoStr}
                      onChange={(e) => setReacaoStr(e.target.value)}
                      placeholder="14:03:10"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">5. CORRIDA</label>
                    <input
                      type="text"
                      value={corridaStr}
                      onChange={(e) => setCorridaStr(e.target.value)}
                      placeholder="14:03:45"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>
                </div>

                {/* Live Metrics preview */}
                <div className="bg-surface-container-high/60 border border-outline-variant/60 rounded-xl p-3 flex flex-wrap items-center justify-around gap-2 text-xs">
                  <div>
                    <span className="text-on-surface-variant text-[10px] block">INGRESSO</span>
                    <strong className="text-primary font-bold">{liveIngresso ? `${liveIngresso}s` : '-'}</strong>
                  </div>
                  <div className="border-l border-outline-variant/60 pl-4">
                    <span className="text-on-surface-variant text-[10px] block">CORRIDA</span>
                    <strong className="text-primary font-bold">{liveCorrida ? `${liveCorrida}s` : '-'}</strong>
                  </div>
                  <div className="border-l border-outline-variant/60 pl-4">
                    <span className="text-on-surface-variant text-[10px] block">TOPD CALCULADO</span>
                    <strong className="text-functional-dep font-bold text-sm">{liveTopd ? `${liveTopd}s` : '-'}</strong>
                  </div>
                </div>
              </div>
            ) : type === 'ARR' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">1. FAF 2</label>
                    <input
                      type="text"
                      value={faf2Str}
                      onChange={(e) => setFaf2Str(e.target.value)}
                      placeholder="14:10:00"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">2. FAF 1</label>
                    <input
                      type="text"
                      value={faf1Str}
                      onChange={(e) => setFaf1Str(e.target.value)}
                      placeholder="14:11:30"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">3. FAF</label>
                    <input
                      type="text"
                      value={fafStr}
                      onChange={(e) => setFafStr(e.target.value)}
                      placeholder="14:13:00"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">4. THR (POUSO)</label>
                    <input
                      type="text"
                      value={thrStr}
                      onChange={(e) => setThrStr(e.target.value)}
                      placeholder="14:15:00"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">5. P. LIVRE</label>
                    <input
                      type="text"
                      value={pLivreStr}
                      onChange={(e) => setPLivreStr(e.target.value)}
                      placeholder="14:15:45"
                      className="w-full bg-surface-container border border-outline-variant p-2 text-center rounded-lg outline-none focus:border-primary font-bold text-on-surface"
                    />
                  </div>
                </div>

                {/* Live Metrics preview */}
                <div className="bg-surface-container-high/60 border border-outline-variant/60 rounded-xl p-3 flex flex-wrap items-center justify-around gap-2 text-xs">
                  <div>
                    <span className="text-on-surface-variant text-[10px] block">FAF 2</span>
                    <strong className="text-primary font-bold">{liveFaf2 ? `${liveFaf2}s` : '-'}</strong>
                  </div>
                  <div className="border-l border-outline-variant/60 pl-4">
                    <span className="text-on-surface-variant text-[10px] block">FAF 1</span>
                    <strong className="text-primary font-bold">{liveFaf1 ? `${liveFaf1}s` : '-'}</strong>
                  </div>
                  <div className="border-l border-outline-variant/60 pl-4">
                    <span className="text-on-surface-variant text-[10px] block">FAF</span>
                    <strong className="text-primary font-bold">{liveFaf ? `${liveFaf}s` : '-'}</strong>
                  </div>
                  <div className="border-l border-outline-variant/60 pl-4">
                    <span className="text-on-surface-variant text-[10px] block">TOPP CALCULADO</span>
                    <strong className="text-functional-arr font-bold text-sm">{liveTopp ? `${liveTopp}s` : '-'}</strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-surface-container rounded-xl text-center text-on-surface-variant text-xs">
                Tráfego em espera (HOLD) não possui métricas de cronometragem de pista.
              </div>
            )}
          </div>

          {/* Section 4: Observações */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-label-caps text-on-surface-variant font-bold">OBSERVAÇÕES</label>
            <input
              type="text"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex: ARREMETIDA, COND METEO, PRIORIDADE..."
              className="w-full bg-surface-container border border-outline-variant p-2.5 font-data-mono text-on-surface rounded-lg uppercase outline-none focus:border-primary"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex gap-3 pt-3 border-t border-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 bg-surface-container border border-outline-variant hover:bg-surface-container-high text-on-surface font-bold rounded-xl transition-all font-label-caps cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 py-3 bg-primary text-on-primary hover:opacity-90 font-bold rounded-xl transition-all font-label-caps flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Save size={18} /> Salvar Alterações
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
