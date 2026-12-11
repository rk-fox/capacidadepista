import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  Download,
  Edit3,
  Check,
  FileText,
  ArrowLeft,
  Plus,
  Trash2,
  Image as ImageIcon,
  Upload,
  BookOpen,
  Sparkles
} from 'lucide-react';
import {
  ParecerMetadata,
  DEFAULT_PARECER_METADATA,
  SecaoCustomizada,
  Assinante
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

const TEMPLATES_SECOES = [
  {
    titulo: '4.3 Operações de Pista de Alta Intensidade (HIRO)',
    conteudo:
      'As Operações de Pista de Alta Intensidade (HIRO) são aplicadas em horários de pico operacional com pista seca, visando minimizar o tempo de ocupação de pista (TOPP e TOPD) e otimizar o sequenciamento de chegadas e partidas, conforme preconizado nas cartas de acordo operacional locais.',
    imagemLegenda: 'Figura: Esquema de Saídas de Pista e Circulação HIRO'
  },
  {
    titulo: '4.4 Carta de Aeródromo (ADC) e Infraestrutura',
    conteudo:
      'A disposição geométrica das pistas de táxi, as posições de espera e os pontos de livramento rápido condicionam diretamente os tempos de corrida e rolagem observados na amostragem, definindo a capacidade de escoamento no solo.',
    imagemLegenda: 'Figura: Carta de Aeródromo (ADC) e traçado de pistas'
  },
  {
    titulo: '4.5 Procedimentos de Pouso e Decolagem',
    conteudo:
      'Os procedimentos de aproximação final e os perfis de decolagem foram analisados considerando os perfis de velocidade de aproximação e a absorção de esteira de turbulência conforme a ICA 100-37 e MCA 100-26.',
    imagemLegenda: 'Figura: Perfil Operacional de Pouso e Decolagem'
  }
];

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
    sistemaPistas,
    assunto: `CAPACIDADE DO SISTEMA DE PISTAS ${sistemaPistas} DO ${nomeAeroporto.toUpperCase()} (${icao.toUpperCase()}).`,
    elaboradores: DEFAULT_PARECER_METADATA.elaboradores || [
      {
        nome: DEFAULT_PARECER_METADATA.elaboradoPorNome || 'Robson Costa Cassemiro',
        cargo: DEFAULT_PARECER_METADATA.elaboradoPorCargo || '1S QSS BCT - Encarregado da Seção de Capacidade ATC'
      }
    ],
    documentacaoAnalisada: DEFAULT_PARECER_METADATA.documentacaoAnalisada || [
      'Anuário Estatístico de Tráfego Aéreo do Departamento de Controle do Espaço Aéreo;',
      'Informações Aeronáuticas do portal AISWEB (aisweb.decea.mil.br);',
      'Modelo Operacional e Cartas de Acordo Operacional do aeródromo;',
      'Manual do Comando da Aeronáutica – MCA 100-26 (Capacidade ATC);',
      'Instrução do Comando da Aeronáutica – ICA 100-37 (Serviços de Tráfego Aéreo); e',
      'Portaria DECEA/DNOR1 Nº 1.788, de 18 de junho de 2025.'
    ],
    secoesCustomizadas: DEFAULT_PARECER_METADATA.secoesCustomizadas || []
  });

  const [isEditing, setIsEditing] = useState(false);
  const [formatoTabelaPares, setFormatoTabelaPares] = useState<'horizontal' | 'vertical'>('horizontal');

  // Adiciona classe de isolamento no body para que apenas o Parecer Oficial seja impresso
  useEffect(() => {
    document.body.classList.add('parecer-modal-active');
    const handleBeforePrint = () => {
      setIsEditing(false);
    };
    window.addEventListener('beforeprint', handleBeforePrint);
    return () => {
      document.body.classList.remove('parecer-modal-active');
      window.removeEventListener('beforeprint', handleBeforePrint);
    };
  }, []);

  const handlePrint = () => {
    setIsEditing(false);
    const origTitle = document.title;
    const docSubject = metadata.assunto || `CAPACIDADE DO SISTEMA DE PISTAS ${metadata.sistemaPistas} DO ${metadata.nomeAeroporto} (${metadata.icao})`;
    document.title = docSubject;
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.title = origTitle;
      }, 1000);
    }, 150);
  };

  // Upload de imagem para uma seção customizada (converte para Base64 Data URL)
  const handleImageUpload = (sectionId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = e => {
      const dataUrl = e.target?.result as string;
      setMetadata(prev => ({
        ...prev,
        secoesCustomizadas: prev.secoesCustomizadas.map(sec =>
          sec.id === sectionId ? { ...sec, imagemUrl: dataUrl } : sec
        )
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleAddTemplateSection = (tmpl: (typeof TEMPLATES_SECOES)[0]) => {
    const newSec: SecaoCustomizada = {
      id: 'sec_' + Date.now() + Math.random().toString(36).substring(2, 6),
      titulo: tmpl.titulo,
      conteudo: tmpl.conteudo,
      imagemLegenda: tmpl.imagemLegenda
    };
    setMetadata(prev => ({
      ...prev,
      secoesCustomizadas: [...prev.secoesCustomizadas, newSec]
    }));
  };

  const handleAddCustomSection = () => {
    const nextNum = (metadata.secoesCustomizadas.length + 3);
    const newSec: SecaoCustomizada = {
      id: 'sec_' + Date.now(),
      titulo: `4.${nextNum} Título da Seção`,
      conteudo: 'Insira o texto descritivo do parágrafo aqui.',
      imagemLegenda: 'Figura: Legenda descritiva da imagem'
    };
    setMetadata(prev => ({
      ...prev,
      secoesCustomizadas: [...prev.secoesCustomizadas, newSec]
    }));
  };

  const handleRemoveCustomSection = (id: string) => {
    setMetadata(prev => ({
      ...prev,
      secoesCustomizadas: prev.secoesCustomizadas.filter(s => s.id !== id)
    }));
  };

  return (
    <div
      id="parecer-modal-portal"
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-2 md:p-4 overflow-y-auto print:p-0 print:bg-white print:static print:overflow-visible print:z-auto"
    >
      {/* Container Principal */}
      <div
        id="parecer-modal-card"
        className="bg-surface text-on-surface border border-outline-variant shadow-2xl rounded-2xl w-full max-w-5xl my-auto flex flex-col max-h-[96vh] print:max-h-none print:border-none print:shadow-none print:w-full print:rounded-none print:bg-white print:m-0 print:p-0"
      >
        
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
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40'
                  : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
              }`}
            >
              {isEditing ? <Check size={14} /> : <Edit3 size={14} />}
              {isEditing ? 'CONCLUIR EDIÇÃO' : 'EDITAR TEXTOS & SEÇÕES'}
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
        <div className="flex-1 overflow-y-auto p-6 md:p-12 font-serif text-slate-900 bg-white print:p-0 print:overflow-visible print:w-full">
          <div
            id="parecer-documento-oficial"
            className="max-w-3xl mx-auto space-y-6 text-[13px] leading-relaxed print:max-w-none print:w-full print:m-0 print:p-0"
          >
            
            {/* CABEÇALHO OFICIAL DO PARECER */}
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
              <div className="p-2.5 font-bold uppercase bg-slate-50 flex items-center gap-2">
                <span className="shrink-0 text-slate-800">Assunto:</span>
                {isEditing ? (
                  <input
                    type="text"
                    value={metadata.assunto ?? `CAPACIDADE DO SISTEMA DE PISTAS ${metadata.sistemaPistas} DO ${metadata.nomeAeroporto} (${metadata.icao}).`}
                    onChange={e => setMetadata({ ...metadata, assunto: e.target.value })}
                    className="border border-slate-400 px-2 py-0.5 text-xs w-full uppercase font-bold text-slate-900 bg-white"
                    placeholder="Digite o assunto do parecer..."
                  />
                ) : (
                  <span>{metadata.assunto || `CAPACIDADE DO SISTEMA DE PISTAS ${metadata.sistemaPistas} DO ${metadata.nomeAeroporto} (${metadata.icao}).`}</span>
                )}
              </div>
            </div>

            {/* QUADRO DE ASSINATURAS (Elaborado - até 2 pessoas, Revisado, Aprovado) */}
            <div className="border border-slate-900 text-xs">
              <div className="grid grid-cols-2 border-b border-slate-900 font-bold bg-slate-100 text-center py-1">
                <div className="border-r border-slate-900">
                  Elaborado por {metadata.elaboradores.length > 1 ? `(${metadata.elaboradores.length})` : ''}
                </div>
                <div>Aprovado por</div>
              </div>

              <div className="grid grid-cols-2 border-b border-slate-900 min-h-[90px]">
                {/* Célula Elaborado por (Suporta 1 ou 2 elaboradores) */}
                <div className="border-r border-slate-900 p-3 flex flex-col justify-end text-center">
                  {isEditing ? (
                    <div className="space-y-2">
                      {metadata.elaboradores.map((elab, idx) => (
                        <div key={idx} className="p-1.5 bg-slate-50 border border-slate-200 rounded space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-slate-600 font-bold">
                            <span>Elaborador {idx + 1}:</span>
                            {metadata.elaboradores.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = metadata.elaboradores.filter((_, i) => i !== idx);
                                  setMetadata({ ...metadata, elaboradores: next });
                                }}
                                className="text-rose-600 hover:text-rose-800 text-[10px] cursor-pointer"
                              >
                                Remover
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={elab.nome}
                            onChange={e => {
                              const next = [...metadata.elaboradores];
                              next[idx] = { ...next[idx], nome: e.target.value };
                              setMetadata({ ...metadata, elaboradores: next });
                            }}
                            placeholder="Nome Completo"
                            className="border border-slate-300 w-full text-center font-bold text-xs px-1 py-0.5"
                          />
                          <input
                            type="text"
                            value={elab.cargo}
                            onChange={e => {
                              const next = [...metadata.elaboradores];
                              next[idx] = { ...next[idx], cargo: e.target.value };
                              setMetadata({ ...metadata, elaboradores: next });
                            }}
                            placeholder="Posto / Cargo"
                            className="border border-slate-300 w-full text-center text-[10px] px-1 py-0.5"
                          />
                        </div>
                      ))}

                      {metadata.elaboradores.length < 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMetadata({
                              ...metadata,
                              elaboradores: [
                                ...metadata.elaboradores,
                                { nome: '', cargo: '' }
                              ]
                            });
                          }}
                          className="w-full py-1 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                        >
                          + Incluir 2º Elaborador
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {metadata.elaboradores.length === 1 ? (
                        <div className="border-t border-slate-400 pt-1">
                          <div className="font-bold">{metadata.elaboradores[0].nome}</div>
                          <div className="text-[11px] text-slate-700">{metadata.elaboradores[0].cargo}</div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 text-center">
                          <div className="border-t border-slate-400 pt-1">
                            <div className="font-bold text-[11px] leading-tight">{metadata.elaboradores[0].nome}</div>
                            <div className="text-[10px] text-slate-700 leading-tight">{metadata.elaboradores[0].cargo}</div>
                          </div>
                          <div className="border-t border-slate-400 pt-1 border-l border-slate-300 pl-1.5">
                            <div className="font-bold text-[11px] leading-tight">{metadata.elaboradores[1].nome}</div>
                            <div className="text-[10px] text-slate-700 leading-tight">{metadata.elaboradores[1].cargo}</div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Célula Aprovado por */}
                <div className="p-3 flex flex-col justify-end text-center">
                  <div className="border-t border-slate-400 pt-1">
                    {isEditing ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={metadata.aprovadoPorNome}
                          onChange={e => setMetadata({ ...metadata, aprovadoPorNome: e.target.value })}
                          className="border border-slate-300 w-full text-center font-bold"
                          placeholder="Nome do Aprovador"
                        />
                        <input
                          type="text"
                          value={metadata.aprovadoPorCargo}
                          onChange={e => setMetadata({ ...metadata, aprovadoPorCargo: e.target.value })}
                          className="border border-slate-300 w-full text-center text-[10px]"
                          placeholder="Cargo do Aprovador"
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
                          placeholder="Nome do Revisor"
                        />
                        <input
                          type="text"
                          value={metadata.revisadoPorCargo}
                          onChange={e => setMetadata({ ...metadata, revisadoPorCargo: e.target.value })}
                          className="border border-slate-300 w-full text-center text-[10px]"
                          placeholder="Cargo do Revisor"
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

            {/* SEÇÃO 2: DOCUMENTAÇÃO ANALISADA (Editável, com inclusão e remoção) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">2. Documentação Analisada</h3>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setMetadata({
                        ...metadata,
                        documentacaoAnalisada: [
                          ...metadata.documentacaoAnalisada,
                          'Nova referência documental de suporte;'
                        ]
                      });
                    }}
                    className="px-2 py-0.5 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer flex items-center gap-1"
                  >
                    <Plus size={12} /> Adicionar Documento
                  </button>
                )}
              </div>

              {isEditing ? (
                <div className="space-y-1.5 pl-2">
                  {metadata.documentacaoAnalisada.map((doc, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-700 w-8 shrink-0">2.{idx + 1}</span>
                      <input
                        type="text"
                        value={doc}
                        onChange={e => {
                          const next = [...metadata.documentacaoAnalisada];
                          next[idx] = e.target.value;
                          setMetadata({ ...metadata, documentacaoAnalisada: next });
                        }}
                        className="border border-slate-300 rounded px-2 py-1 text-xs w-full"
                      />
                      {metadata.documentacaoAnalisada.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = metadata.documentacaoAnalisada.filter((_, i) => i !== idx);
                            setMetadata({ ...metadata, documentacaoAnalisada: next });
                          }}
                          className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer shrink-0"
                          title="Remover documento"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <ul className="list-none space-y-1 pl-4 text-justify">
                  {metadata.documentacaoAnalisada.map((doc, idx) => (
                    <li key={idx}>2.{idx + 1} {doc}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* SEÇÃO 3: PERÍODO DE ANÁLISE (Com data editável) */}
            <div className="space-y-2">
              <h3 className="font-bold text-sm">3. Período de Análise</h3>
              <p className="text-justify">
                A análise técnica considerou as amostragens operacionais registradas nos sistemas de monitoramento (TATIC / SIGMA) e coletas cronometradas em torre de controle, compreendendo o período:{' '}
                {isEditing ? (
                  <input
                    type="text"
                    value={metadata.periodoAnalise}
                    onChange={e => setMetadata({ ...metadata, periodoAnalise: e.target.value })}
                    className="border border-slate-400 rounded px-2 py-0.5 text-xs font-semibold w-72 text-slate-900 inline-block align-middle ml-1"
                    placeholder="Ex.: 01 a 15 de julho de 2025"
                  />
                ) : (
                  <strong><em>{metadata.periodoAnalise}</em></strong>
                )}
                .
              </p>
            </div>

            {/* SEÇÃO 4: ANÁLISE E METODOLOGIA APLICADA */}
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

              {/* SEÇÕES CUSTOMIZADAS (HIRO, ADC, Operação de Pouso, etc.) */}
              {metadata.secoesCustomizadas.map(sec => (
                <div key={sec.id} className="space-y-2 pt-3 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    {isEditing ? (
                      <input
                        type="text"
                        value={sec.titulo}
                        onChange={e => {
                          const next = metadata.secoesCustomizadas.map(s =>
                            s.id === sec.id ? { ...s, titulo: e.target.value } : s
                          );
                          setMetadata({ ...metadata, secoesCustomizadas: next });
                        }}
                        className="border border-slate-400 rounded px-2 py-1 font-bold text-xs w-full max-w-md"
                        placeholder="Título da Seção (ex: 4.3 Operações HIRO)"
                      />
                    ) : (
                      <h4 className="font-bold text-xs uppercase">{sec.titulo}</h4>
                    )}

                    {isEditing && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomSection(sec.id)}
                        className="text-rose-500 hover:text-rose-700 text-xs flex items-center gap-1 cursor-pointer ml-2"
                        title="Remover esta seção"
                      >
                        <Trash2 size={14} /> Excluir
                      </button>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={sec.conteudo}
                        onChange={e => {
                          const next = metadata.secoesCustomizadas.map(s =>
                            s.id === sec.id ? { ...s, conteudo: e.target.value } : s
                          );
                          setMetadata({ ...metadata, secoesCustomizadas: next });
                        }}
                        rows={3}
                        className="w-full border border-slate-300 rounded p-2 text-xs font-serif leading-relaxed"
                        placeholder="Texto explicativo do parágrafo..."
                      />

                      {/* Controle de Imagem da Seção */}
                      <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                            <ImageIcon size={14} className="text-blue-600" />
                            IMAGEM / CARTA ILUSTRATIVA DA SEÇÃO:
                          </span>
                          {sec.imagemUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = metadata.secoesCustomizadas.map(s =>
                                  s.id === sec.id ? { ...s, imagemUrl: undefined } : s
                                );
                                setMetadata({ ...metadata, secoesCustomizadas: next });
                              }}
                              className="text-[10px] text-rose-600 hover:text-rose-800 cursor-pointer"
                            >
                              Remover Imagem
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <label className="px-3 py-1 bg-white border border-slate-300 rounded text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-1.5 cursor-pointer">
                            <Upload size={13} />
                            {sec.imagemUrl ? 'Substituir Imagem' : 'Carregar Imagem'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={e => {
                                const file = e.target.files?.[0];
                                if (file) handleImageUpload(sec.id, file);
                              }}
                            />
                          </label>

                          <input
                            type="text"
                            value={sec.imagemLegenda || ''}
                            onChange={e => {
                              const next = metadata.secoesCustomizadas.map(s =>
                                s.id === sec.id ? { ...s, imagemLegenda: e.target.value } : s
                              );
                              setMetadata({ ...metadata, secoesCustomizadas: next });
                            }}
                            placeholder="Legenda (ex: Figura: Carta ADC)"
                            className="border border-slate-300 rounded px-2 py-1 text-xs flex-1"
                          />
                        </div>

                        {sec.imagemUrl && (
                          <div className="mt-2 text-center">
                            <img
                              src={sec.imagemUrl}
                              alt={sec.imagemLegenda || sec.titulo}
                              className="max-h-48 mx-auto object-contain rounded border border-slate-200"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-justify text-indent whitespace-pre-line">{sec.conteudo}</p>
                      {sec.imagemUrl && (
                        <div className="my-3 text-center">
                          <img
                            src={sec.imagemUrl}
                            alt={sec.imagemLegenda || sec.titulo}
                            className="max-h-72 mx-auto object-contain border border-slate-300 rounded shadow-sm"
                          />
                          {sec.imagemLegenda && (
                            <span className="block text-[11px] text-slate-600 italic mt-1 font-serif">
                              {sec.imagemLegenda}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Botões para Adicionar Novas Seções (Disponível apenas em modo Edição) */}
              {isEditing && (
                <div className="pt-3 border-t border-dashed border-slate-300 space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 block">
                    + ADICIONAR SEÇÃO COM PARÁGRAFO E IMAGEM:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {TEMPLATES_SECOES.map((tmpl, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleAddTemplateSection(tmpl)}
                        className="px-2.5 py-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded cursor-pointer transition-colors flex items-center gap-1"
                      >
                        <Plus size={12} /> {tmpl.titulo.replace(/^[0-9.]+\s*/, '')}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleAddCustomSection}
                      className="px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded cursor-pointer transition-colors flex items-center gap-1"
                    >
                      <Plus size={12} /> Seção Personalizada
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* SEÇÃO 5: AÇÕES RECOMENDADAS */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">5. Ações Recomendadas</h3>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setMetadata({
                        ...metadata,
                        acoesRecomendadas: [
                          ...metadata.acoesRecomendadas,
                          'Nova recomendação operacional para o sítio aeroportuário.'
                        ]
                      });
                    }}
                    className="px-2 py-0.5 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer flex items-center gap-1"
                  >
                    <Plus size={12} /> Adicionar Ação
                  </button>
                )}
              </div>

              {isEditing ? (
                <div className="space-y-2 pl-2">
                  {metadata.acoesRecomendadas.map((acao, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-700 w-6 shrink-0">{idx + 1}.</span>
                      <input
                        type="text"
                        value={acao}
                        onChange={e => {
                          const next = [...metadata.acoesRecomendadas];
                          next[idx] = e.target.value;
                          setMetadata({ ...metadata, acoesRecomendadas: next });
                        }}
                        className="border border-slate-300 rounded px-2 py-1 text-xs w-full"
                      />
                      {metadata.acoesRecomendadas.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = metadata.acoesRecomendadas.filter((_, i) => i !== idx);
                            setMetadata({ ...metadata, acoesRecomendadas: next });
                          }}
                          className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer shrink-0"
                          title="Remover ação"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <ol className="list-decimal pl-5 space-y-1 text-justify">
                  {metadata.acoesRecomendadas.map((acao, i) => (
                    <li key={i}>{acao}</li>
                  ))}
                </ol>
              )}
            </div>

            {/* SEÇÃO 6: CONCLUSÃO E TABELAS OFICIAIS */}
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

              {/* TABELA DE PARES ORDENADOS (A, D) */}
              <div className="pt-2">
                <div className="flex items-center justify-between mb-1">
                  <h4 className="font-bold text-xs uppercase">
                    6.1 Pares Ordenados da Capacidade Dinâmica Recomendada (A, D):
                  </h4>
                  {isEditing && (
                    <div className="flex items-center gap-1 text-[11px] font-sans print:hidden">
                      <button
                        type="button"
                        onClick={() => setFormatoTabelaPares('horizontal')}
                        className={`px-2 py-0.5 rounded font-bold transition-colors cursor-pointer ${
                          formatoTabelaPares === 'horizontal'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        Horizontal (Padrão)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormatoTabelaPares('vertical')}
                        className={`px-2 py-0.5 rounded font-bold transition-colors cursor-pointer ${
                          formatoTabelaPares === 'vertical'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        Vertical (3 Colunas)
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-justify text-xs text-slate-700 mb-2">
                  A relação abaixo detalha a curva de capacidade mista hora a hora, indicando a quantidade de partidas atendíveis em função do número de chegadas priorizadas. A coluna em destaque corresponde à capacidade balanceada recomendada.
                </p>

                {formatoTabelaPares === 'horizontal' ? (
                  /* TABELA HORIZONTAL - EXATAMENTE COMO NO PRINT DO USUÁRIO */
                  <div className="border border-slate-900 my-2 overflow-x-auto print:overflow-visible">
                    <table className="w-full border-collapse text-center table-fixed text-[9px] print:text-[8px] font-mono">
                      <tbody>
                        <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                          {systemResult.paresOrdenados.map((p, idx) => (
                            <td
                              key={idx}
                              className={`py-1 border-r border-slate-400 text-emerald-800 ${
                                p.isBalanced
                                  ? 'bg-emerald-100 border-x-2 border-slate-900 font-extrabold text-[10px]'
                                  : ''
                              }`}
                            >
                              A
                            </td>
                          ))}
                        </tr>
                        <tr className="border-b border-slate-900 font-bold">
                          {systemResult.paresOrdenados.map((p, idx) => (
                            <td
                              key={idx}
                              className={`py-1.5 border-r border-slate-400 text-emerald-900 text-[10px] ${
                                p.isBalanced
                                  ? 'bg-emerald-50 border-x-2 border-slate-900 font-extrabold text-[11px] underline'
                                  : ''
                              }`}
                            >
                              {p.a}
                            </td>
                          ))}
                        </tr>
                        <tr className="border-b border-slate-900 font-bold">
                          {systemResult.paresOrdenados.map((p, idx) => (
                            <td
                              key={idx}
                              className={`py-1.5 border-r border-slate-400 text-amber-900 text-[10px] ${
                                p.isBalanced
                                  ? 'bg-amber-50 border-x-2 border-slate-900 font-extrabold text-[11px] underline'
                                  : ''
                              }`}
                            >
                              {p.d}
                            </td>
                          ))}
                        </tr>
                        <tr className="bg-slate-100 text-[9px] font-bold">
                          {systemResult.paresOrdenados.map((p, idx) => (
                            <td
                              key={idx}
                              className={`py-1 border-r border-slate-400 text-amber-800 ${
                                p.isBalanced
                                  ? 'bg-amber-100 border-x-2 border-slate-900 font-extrabold text-[10px]'
                                  : ''
                              }`}
                            >
                              D
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : (
                  /* TABELA VERTICAL - LIMPA SEM A COLUNA REGIME (APENAS A, D, TOTAL) */
                  <div className="border border-slate-900 my-2 max-w-md mx-auto">
                    <table className="w-full text-center border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                          <th className="py-1.5 px-3 border-r border-slate-900">POUSOS (A)</th>
                          <th className="py-1.5 px-3 border-r border-slate-900">DECOLAGENS (D)</th>
                          <th className="py-1.5 px-3">CAPACIDADE TOTAL (A + D)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-300 font-mono">
                        {systemResult.paresOrdenados.map((p, idx) => (
                          <tr
                            key={idx}
                            className={
                              p.isBalanced
                                ? 'bg-slate-200 font-bold border-y-2 border-slate-900'
                                : idx % 2 === 0
                                ? 'bg-white'
                                : 'bg-slate-50'
                            }
                          >
                            <td className="py-1 px-3 border-r border-slate-900 text-emerald-900 font-bold">
                              {p.a}
                            </td>
                            <td className="py-1 px-3 border-r border-slate-900 text-amber-900 font-bold">
                              {p.d}
                            </td>
                            <td className="py-1 px-3 font-bold text-slate-900">
                              {p.total} mov/h {p.isBalanced ? '★' : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
