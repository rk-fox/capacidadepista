import React, { useState } from 'react';
import { X, Printer, Download, Edit3, Check, FileText, ArrowLeft } from 'lucide-react';
import {
  ParecerMetadata,
  DEFAULT_PARECER_METADATA
} from '../lib/metodologiaExport';
import {
  RunwayCalculationResult,
  SystemPistasResult,
  WakeMix
} from '../lib/metodologia';

interface ParecerTecnicoModalProps {
  onClose: () => void;
  icao: string;
  nomeAeroporto: string;
  sistemaPistas: string;
  mix: WakeMix;
  runwaysCalculations: RunwayCalculationResult[];
  systemResult: SystemPistasResult;
}

export function ParecerTecnicoModal({
  onClose,
  icao,
  nomeAeroporto,
  sistemaPistas,
  mix,
  runwaysCalculations,
  systemResult
}: ParecerTecnicoModalProps) {
  const [metadata, setMetadata] = useState<ParecerMetadata>({
    ...DEFAULT_PARECER_METADATA,
    icao,
    nomeAeroporto,
    sistemaPistas
  });

  const [isEditing, setIsEditing] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-2 md:p-4 overflow-y-auto print:p-0 print:bg-white print:static">
      {/* Container Principal */}
      <div className="bg-surface text-on-surface border border-outline-variant shadow-2xl rounded-2xl w-full max-w-5xl my-auto flex flex-col max-h-[96vh] print:max-h-none print:border-none print:shadow-none print:w-full print:rounded-none">
        
        {/* Barra Superior de Ações (Oculta na Impressão) */}
        <div className="px-6 py-3.5 bg-surface-container border-b border-outline-variant flex items-center justify-between shrink-0 print:hidden">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-surface-container-high rounded-lg text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              title="Voltar ao estudo"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="flex items-center gap-2">
              <FileText size={20} className="text-primary" />
              <h2 className="font-label-caps text-sm md:text-base font-bold text-primary">
                RELATÓRIO EXECUTIVO OFICIAL (PARECER TÉCNICO CGNA)
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsEditing(!isEditing)}
              className={`px-3 py-1.5 rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isEditing
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
              }`}
            >
              {isEditing ? <Check size={14} /> : <Edit3 size={14} />}
              {isEditing ? 'CONCLUIR EDIÇÃO' : 'EDITAR TEXTOS'}
            </button>

            <button
              onClick={handlePrint}
              className="px-4 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-label-caps font-bold flex items-center gap-1.5 hover:opacity-90 shadow cursor-pointer"
            >
              <Printer size={15} />
              IMPRIMIR / SALVAR PDF
            </button>

            <button
              onClick={onClose}
              className="p-1.5 hover:bg-surface-container-high rounded-lg text-on-surface-variant hover:text-error transition-colors cursor-pointer"
              title="Fechar"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* ÁREA DO DOCUMENTO FORMATADA EM PADRÃO OFICIAL A4 (DECEA / CGNA) */}
        <div className="flex-1 overflow-y-auto p-6 md:p-12 font-serif text-slate-900 bg-white print:p-0 print:overflow-visible">
          <div className="max-w-3xl mx-auto space-y-6 text-[13px] leading-relaxed">
            
            {/* CABEÇALHO OFICIAL DO PARECER (Exatamente como na pág 1 do PDF enviado) */}
            <div className="border border-slate-900 text-xs">
              <div className="grid grid-cols-12 border-b border-slate-900">
                <div className="col-span-3 p-3 flex items-center justify-center font-bold text-lg border-r border-slate-900 tracking-wider">
                  PARECER
                </div>
                <div className="col-span-4 p-2 border-r border-slate-900 space-y-1">
                  <div>
                    <strong>Número: </strong>
                    {isEditing ? (
                      <input
                        type="text"
                        value={metadata.numero}
                        onChange={e => setMetadata({ ...metadata, numero: e.target.value })}
                        className="border border-slate-400 px-1 py-0.5 text-xs w-28"
                      />
                    ) : (
                      <span>{metadata.numero}</span>
                    )}
                  </div>
                  <div>
                    <strong>Data: </strong>
                    {isEditing ? (
                      <input
                        type="text"
                        value={metadata.data}
                        onChange={e => setMetadata({ ...metadata, data: e.target.value })}
                        className="border border-slate-400 px-1 py-0.5 text-xs w-24"
                      />
                    ) : (
                      <span>{metadata.data}</span>
                    )}
                  </div>
                </div>
                <div className="col-span-5 p-2 space-y-1">
                  <div>
                    <strong>Emitente: </strong>
                    {isEditing ? (
                      <input
                        type="text"
                        value={metadata.emitente}
                        onChange={e => setMetadata({ ...metadata, emitente: e.target.value })}
                        className="border border-slate-400 px-1 py-0.5 text-xs w-40"
                      />
                    ) : (
                      <span>{metadata.emitente}</span>
                    )}
                  </div>
                  <div>
                    <strong>Solicitante: </strong>
                    {isEditing ? (
                      <input
                        type="text"
                        value={metadata.solicitante}
                        onChange={e => setMetadata({ ...metadata, solicitante: e.target.value })}
                        className="border border-slate-400 px-1 py-0.5 text-xs w-32"
                      />
                    ) : (
                      <span>{metadata.solicitante}</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="p-2.5 font-bold uppercase bg-slate-50">
                Assunto: CAPACIDADE DO SISTEMA DE PISTAS {metadata.sistemaPistas} DO {metadata.nomeAeroporto} ({metadata.icao}).
              </div>
            </div>

            {/* QUADRO DE ASSINATURAS (Elaborado, Revisado, Aprovado) */}
            <div className="border border-slate-900 text-xs">
              <div className="grid grid-cols-2 border-b border-slate-900 font-bold bg-slate-100 text-center py-1">
                <div className="border-r border-slate-900">Elaborado por</div>
                <div>Aprovado por</div>
              </div>
              <div className="grid grid-cols-2 border-b border-slate-900 min-h-[90px]">
                <div className="border-r border-slate-900 p-3 flex flex-col justify-end text-center">
                  <div className="border-t border-slate-400 pt-1">
                    {isEditing ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={metadata.elaboradoPorNome}
                          onChange={e => setMetadata({ ...metadata, elaboradoPorNome: e.target.value })}
                          className="border border-slate-300 w-full text-center font-bold"
                        />
                        <input
                          type="text"
                          value={metadata.elaboradoPorCargo}
                          onChange={e => setMetadata({ ...metadata, elaboradoPorCargo: e.target.value })}
                          className="border border-slate-300 w-full text-center text-[10px]"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="font-bold">{metadata.elaboradoPorNome}</div>
                        <div className="text-[11px] text-slate-700">{metadata.elaboradoPorCargo}</div>
                      </>
                    )}
                  </div>
                </div>
                <div className="p-3 flex flex-col justify-end text-center">
                  <div className="border-t border-slate-400 pt-1">
                    {isEditing ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={metadata.aprovadoPorNome}
                          onChange={e => setMetadata({ ...metadata, aprovadoPorNome: e.target.value })}
                          className="border border-slate-300 w-full text-center font-bold"
                        />
                        <input
                          type="text"
                          value={metadata.aprovadoPorCargo}
                          onChange={e => setMetadata({ ...metadata, aprovadoPorCargo: e.target.value })}
                          className="border border-slate-300 w-full text-center text-[10px]"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="font-bold">{metadata.aprovadoPorNome}</div>
                        <div className="text-[11px] text-slate-700">{metadata.aprovadoPorCargo}</div>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 font-bold bg-slate-100 text-center py-1 border-b border-slate-900">
                <div className="border-r border-slate-900">Revisado por</div>
                <div></div>
              </div>
              <div className="grid grid-cols-2 min-h-[90px]">
                <div className="border-r border-slate-900 p-3 flex flex-col justify-end text-center">
                  <div className="border-t border-slate-400 pt-1">
                    {isEditing ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={metadata.revisadoPorNome}
                          onChange={e => setMetadata({ ...metadata, revisadoPorNome: e.target.value })}
                          className="border border-slate-300 w-full text-center font-bold"
                        />
                        <input
                          type="text"
                          value={metadata.revisadoPorCargo}
                          onChange={e => setMetadata({ ...metadata, revisadoPorCargo: e.target.value })}
                          className="border border-slate-300 w-full text-center text-[10px]"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="font-bold">{metadata.revisadoPorNome}</div>
                        <div className="text-[11px] text-slate-700">{metadata.revisadoPorCargo}</div>
                      </>
                    )}
                  </div>
                </div>
                <div></div>
              </div>
            </div>

            {/* SEÇÃO 1: FINALIDADE */}
            <div className="space-y-2 pt-2">
              <h3 className="font-bold text-sm">1. Finalidade</h3>
              <p className="text-justify text-indent">
                Apresentar os estudos e as conclusões da análise sobre a capacidade do sistema de pistas{' '}
                <strong>{metadata.sistemaPistas}</strong> do <strong>{metadata.nomeAeroporto} ({metadata.icao})</strong>,
                realizada pelo Centro de Gerenciamento da Navegação Aérea (CGNA), e propor ações que levem à otimização da operação naquele sítio aeroportuário.
              </p>
            </div>

            {/* SEÇÃO 2: DOCUMENTAÇÃO ANALISADA */}
            <div className="space-y-2">
              <h3 className="font-bold text-sm">2. Documentação Analisada</h3>
              <ul className="list-none space-y-1 pl-4 text-justify">
                <li>2.1 Anuário Estatístico de Tráfego Aéreo do Departamento de Controle do Espaço Aéreo;</li>
                <li>2.2 Informações Aeronáuticas do portal AISWEB (aisweb.decea.mil.br);</li>
                <li>2.3 Modelo Operacional e Cartas de Acordo Operacional do aeródromo;</li>
                <li>2.4 Manual do Comando da Aeronáutica – <strong>MCA 100-26 (Capacidade ATC)</strong>;</li>
                <li>2.5 Instrução do Comando da Aeronáutica – <strong>ICA 100-37 (Serviços de Tráfego Aéreo)</strong>; e</li>
                <li>2.6 Portaria DECEA/DNOR1 Nº 1.788, de 18 de junho de 2025.</li>
              </ul>
            </div>

            {/* SEÇÃO 3: PERÍODO DE ANÁLISE */}
            <div className="space-y-2">
              <h3 className="font-bold text-sm">3. Período de Análise</h3>
              <p className="text-justify">
                A análise técnica considerou as amostragens operacionais registradas nos sistemas de monitoramento (TATIC / SIGMA) e coletas cronometradas em torre de controle, compreendendo o período: <em>{metadata.periodoAnalise}</em>.
              </p>
            </div>

            {/* SEÇÃO 4: ANÁLISE */}
            <div className="space-y-3">
              <h3 className="font-bold text-sm">4. Análise e Metodologia Aplicada</h3>
              <p className="text-justify">
                A Capacidade do Sistema de Pistas (CSP) é calculada para um intervalo regulamentar de sessenta minutos, em função do tempo médio de ocupação de pista (TOPP e TOPD), acrescido da separação regulamentar por esteira de turbulência entre as aeronaves e fatores operacionais.
              </p>

              {/* Tabela de Utilização das Pistas (PU) */}
              <div className="space-y-1.5 pt-2">
                <h4 className="font-bold text-xs uppercase">
                  4.1 Percentual de Utilização das Cabeceiras (PU)
                </h4>
                <div className="border border-slate-900 max-w-md mx-auto">
                  <table className="w-full text-center border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                        <th className="py-1 px-3 border-r border-slate-900">RWY / CABECEIRA</th>
                        <th className="py-1 px-3">PERCENTUAL DE UTILIZAÇÃO (PU)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400">
                      {runwaysCalculations.map(r => (
                        <tr key={r.runwayId}>
                          <td className="py-1 px-3 border-r border-slate-900 font-bold">{r.runwayName}</td>
                          <td className="py-1 px-3">{(r.pu * 100).toFixed(2)} %</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tabela de Mix de Aeronaves */}
              <div className="space-y-1.5 pt-2">
                <h4 className="font-bold text-xs uppercase">
                  4.2 Mix de Aeronaves por Esteira de Turbulência
                </h4>
                <div className="border border-slate-900 max-w-md mx-auto">
                  <table className="w-full text-center border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                        <th className="py-1 px-3 border-r border-slate-900">CATEGORIA / ESTEIRA</th>
                        <th className="py-1 px-3">DISTRIBUIÇÃO PERCENTUAL (MIX)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400">
                      <tr>
                        <td className="py-1 px-3 border-r border-slate-900 font-bold">SUPER (A)</td>
                        <td className="py-1 px-3">{(mix.super * 100).toFixed(2)} %</td>
                      </tr>
                      <tr>
                        <td className="py-1 px-3 border-r border-slate-900 font-bold">PESADA / HEAVY (B/C)</td>
                        <td className="py-1 px-3">{(mix.h * 100).toFixed(2)} %</td>
                      </tr>
                      <tr>
                        <td className="py-1 px-3 border-r border-slate-900 font-bold">MÉDIA / MEDIUM (D)</td>
                        <td className="py-1 px-3">{(mix.m * 100).toFixed(2)} %</td>
                      </tr>
                      <tr>
                        <td className="py-1 px-3 border-r border-slate-900 font-bold">LEVE / LIGHT (E)</td>
                        <td className="py-1 px-3">{(mix.l * 100).toFixed(2)} %</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* SEÇÃO 5: AÇÕES RECOMENDADAS */}
            <div className="space-y-2 pt-2">
              <h3 className="font-bold text-sm">5. Ações Recomendadas</h3>
              <ol className="list-decimal pl-5 space-y-1 text-justify">
                {metadata.acoesRecomendadas.map((acao, i) => (
                  <li key={i}>{acao}</li>
                ))}
              </ol>
            </div>

            {/* SEÇÃO 6: CONCLUSÃO E TABELA FINAL DA CSP (Exatamente como na pág 10 do PDF) */}
            <div className="space-y-3 pt-3">
              <h3 className="font-bold text-sm">6. Conclusão</h3>
              <p className="text-justify">
                O estudo levou em consideração a separação para cada cabeceira com o objetivo de assegurar uma decolagem entre dois pousos na mesma pista (Buffer 2A1D), e o valor de capacidade do sistema de pistas foi ponderado com base nos percentuais de utilização de cabeceira (PU).
              </p>
              <p className="text-justify">
                Dessa forma, o estudo concluiu que a capacidade operacional do sistema de pistas <strong>{metadata.sistemaPistas}</strong> do <strong>{metadata.nomeAeroporto} ({metadata.icao})</strong> é a seguinte:
              </p>

              {/* TABELA OFICIAL: CAPACIDADE DO SISTEMA DE PISTAS */}
              <div className="border border-slate-900 my-4">
                <div className="bg-slate-200 py-1.5 px-3 text-center font-bold uppercase tracking-wider text-xs border-b border-slate-900">
                  CAPACIDADE DO SISTEMA DE PISTAS DE {metadata.icao}
                </div>
                <table className="w-full text-center border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                      <th className="py-2 px-3 border-r border-slate-900">SISTEMA</th>
                      <th className="py-2 px-3 border-r border-slate-900">POUSOS (A)</th>
                      <th className="py-2 px-3 border-r border-slate-900">DECOLAGENS (D)</th>
                      <th className="py-2 px-3 border-r border-slate-900">CAPACIDADE/H (100%)</th>
                      <th className="py-2 px-3">CAPACIDADE ATFM (80%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="font-bold text-sm">
                      <td className="py-2.5 px-3 border-r border-slate-900">{metadata.sistemaPistas}</td>
                      <td className="py-2.5 px-3 border-r border-slate-900">{systemResult.capBalanceadaArr}</td>
                      <td className="py-2.5 px-3 border-r border-slate-900">{systemResult.capBalanceadaDep}</td>
                      <td className="py-2.5 px-3 border-r border-slate-900 text-base">{systemResult.cspBalanceada} mov/h</td>
                      <td className="py-2.5 px-3 text-slate-700">{systemResult.csp80Percent.toFixed(1)} mov/h</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Parágrafo de Pares Ordenados */}
              <div className="pt-2">
                <h4 className="font-bold text-xs uppercase mb-1">
                  Pares Ordenados da Capacidade Dinâmica Recomendada (A, D):
                </h4>
                <div className="p-2 border border-slate-400 bg-slate-50 text-xs font-mono">
                  {systemResult.paresOrdenados
                    .filter((_, idx) => idx % 2 === 0 || systemResult.paresOrdenados[idx].isBalanced)
                    .map(p => `(${p.a}, ${p.d})`)
                    .join(' • ')}
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
