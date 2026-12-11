import React, { useState } from 'react';
import { HelpCircle, BookOpen, ChevronDown, ChevronUp, Info, CheckCircle2, ShieldCheck } from 'lucide-react';

export type MetodologiaTabKey =
  | 'COLETAS'
  | 'MIX_PU'
  | 'PISTAS'
  | 'CALCULOS_RWY'
  | 'SISTEMA_PARES'
  | 'OBRAS'
  | 'RESUMO';

interface HelpSection {
  tabKey: MetodologiaTabKey;
  titulo: string;
  subtitulo: string;
  fundamentacaoMca: string;
  comoFunciona: string[];
  formulas: {
    nome: string;
    expressao: string;
    explicacao: string;
  }[];
  observacoesMca: string;
}

export const METODOLOGIA_HELP_DATA: Record<MetodologiaTabKey, HelpSection> = {
  COLETAS: {
    tabKey: 'COLETAS',
    titulo: 'DADOS COLETADOS & ESTUDOS OPERACIONAIS',
    subtitulo: 'Amostragem empírica e simulação de restrições de infraestrutura',
    fundamentacaoMca: 'MCA 100-26 (Capítulo 3 - Amostragem e Coleta) e Portaria DECEA Nº 1.788/2025 (Art. 4º)',
    comoFunciona: [
      'A capacidade de pista é baseada em dados empíricos observados e cronometrados em Torre de Controle de Aeródromo (TWR) e dados do sistema de visualização TATIC.',
      'Para cada movimento de pouso, cronometra-se o TOPP (Tempo de Ocupação de Pista no Pouso), que se inicia quando a aeronave cruza a cabeceira da pista (THR) e se encerra quando livra completamente a pista ativa (ultrapassa a linha de retenção na taxiway).',
      'Para decolagens, cronometra-se o TOPD (Tempo de Ocupação de Pista na Decolagem), composto pelo tempo de ingresso/alinhamento somado à corrida de decolagem até a aeronave cruzar a cabeceira oposta ou atingir altura segura.',
      'O tempo OM/THR (Outer Marker ou FAF até a cabeceira) mede o intervalo na reta final de aproximação.',
      'Os filtros operacionais permitem simular cenários estratégicos: interdição de uma pista, fechamento de taxiways (forçando backtrack e aumentando o tempo de ocupação) ou restrição a determinadas categorias de esteira.'
    ],
    formulas: [
      {
        nome: 'Tempo de Ocupação de Pouso (TOPP)',
        expressao: 'TOPP = t(Livramento completo da TWY) - t(Cruzamento da Cabeceira / THR)',
        explicacao: 'Mede o tempo real em segundos que a pista permanece fisicamente indisponível durante o pouso.'
      },
      {
        nome: 'Tempo de Ocupação de Decolagem (TOPD)',
        expressao: 'TOPD = t(Ingresso e Alinhamento) + t(Corrida de Decolagem)',
        explicacao: 'Tempo total entre a liberação para ingresso na pista e a efetiva desocupação após a corrida.'
      }
    ],
    observacoesMca:
      'A MCA 100-26 exige amostras representativas dos horários de pico operacional do aeródromo. Ao aplicar filtros para simular fechamento de TWYs ou pistas, a capacidade é recalculada instantaneamente com a nova subamostra operacional.'
  },

  MIX_PU: {
    tabKey: 'MIX_PU',
    titulo: 'DISTRIBUIÇÃO DE MIX DE TRÁFEGO E PERCENTUAL DE UTILIZAÇÃO (PU)',
    subtitulo: 'Composição da frota por esteira de turbulência e distribuição direcional do uso de pistas',
    fundamentacaoMca: 'MCA 100-26 (Capítulo 4, Itens 4.2 e 4.3), ICA 100-37 (Item 4.4) e OACI Doc 8643',
    comoFunciona: [
      'Mix de Aeronaves (pi): Classifica a frota que opera no aeródromo nas 4 categorias regulamentares de esteira de turbulência da OACI/DECEA: Super (A), Pesada / Heavy (B/C), Média / Medium (D) e Leve / Light (E). O percentual de cada categoria (pi) determina a probabilidade estatística de sequenciamento entre aeronaves líderes e seguidoras.',
      'Percentual de Utilização de Pistas (PU): Determina a proporção de movimentos que ocorrem em cada cabeceira do aeródromo (por exemplo, 20% na RWY 03 e 80% na RWY 21), condicionada ao vento predominante, procedimentos ATS e perfil de saídas/chegadas.',
      'O PU atua como o fator de ponderação para o cálculo da capacidade global do sistema de pistas na etapa final.'
    ],
    formulas: [
      {
        nome: 'Mix de Tráfego por Categoria (p_i)',
        expressao: 'p_i = N_i / N_total  (onde ∑ p_i = 100%)',
        explicacao: 'Fração de aeronaves de cada esteira (Super, H, M, L) presentes no universo de coletas.'
      },
      {
        nome: 'Percentual de Utilização da Cabeceira (PU_r)',
        expressao: 'PU_r = Movimentos na Cabeceira r / Movimentos Totais  (onde ∑ PU_r = 100%)',
        explicacao: 'Fator de ponderação da pista r para a unificação da capacidade do sistema de pistas.'
      }
    ],
    observacoesMca:
      'Em estudos onde não se dispõe de dados anuais completos, a MCA orienta utilizar a distribuição observada nas coletas operacionais válidas ou valores históricos consolidados no Anuário Estatístico de Tráfego Aéreo do DECEA.'
  },

  PISTAS: {
    tabKey: 'PISTAS',
    titulo: 'PARÂMETROS GEOMÉTRICOS E O NOVO FATOR K',
    subtitulo: 'Aproximação final (C), velocidades (Va), tempos de ocupação e cálculo dinâmico da separação necessária',
    fundamentacaoMca: 'MCA 100-26 (Capítulo 5) e Portaria DECEA Nº 1.788/2025 (Metodologia do Fator K)',
    comoFunciona: [
      'Comprimento de Aproximação Final (C): Representa a extensão (em Milhas Náuticas - NM) onde as aeronaves voam alinhadas na trajetória de planeio final (ILS/RNP), mantendo a velocidade de aproximação constante até o ponto de toque.',
      'Velocidades de Aproximação (Va): Velocidade média no segmento final (em nós / kt) para cada esteira (Pesada: ~140-150 kt; Média: ~120-130 kt; Leve: ~80-100 kt).',
      'Fator K (Novo Método): Na metodologia anterior, utilizavam-se buffers arbitrários ou buffers humanos fixos (TbD, TbA). A Portaria Nº 1.788/2025 substituiu esse modelo pelo Fator K (Ki), que converte o maior tempo de ocupação física de pista (entre pouso e decolagem) na distância percorrida pela aeronave seguidora.',
      'O Fator K calcula a separação extra necessária no ar para garantir que a pista esteja desocupada antes do próximo toque.'
    ],
    formulas: [
      {
        nome: 'Fator K por Categoria de Esteira (K_i)',
        expressao: 'K_i = [max(TOPD_i, TOPP_i) × V_a,i] / 3600  (em Milhas Náuticas - NM)',
        explicacao: 'Calcula a distância percorrida pela aeronave da categoria i na velocidade de aproximação V_a durante o tempo máximo em que a pista esteve ocupada.'
      },
      {
        nome: 'Velocidade Média Ponderada da Cabeceira (Vm)',
        expressao: 'V_m = ∑ (p_i × V_a,i)  (em nós / kt)',
        explicacao: 'Média harmônica/ponderada da frota segundo o mix de esteira.'
      }
    ],
    observacoesMca:
      'Diferença importante: Em metodologias legadas existiam "buffer fator humano" e "TbD/TbA". A versão vigente da MCA adota formalmente o Fator K, garantindo fundamentação matemática e física rigorosa.'
  },

  CALCULOS_RWY: {
    tabKey: 'CALCULOS_RWY',
    titulo: 'CÁLCULO DOS INTERVALOS HOMOGÊNEOS POR CABECEIRA (α e β)',
    subtitulo: 'Separações mínimas de radar (Sij), tempos de voo (Tij) e intervalos médios de pouso e decolagem',
    fundamentacaoMca: 'MCA 100-26 (Capítulo 6 - Intervalos Alfa e Beta) e ICA 100-37 (Mínimos de Separação ATS)',
    comoFunciona: [
      'Matriz Pij (Probabilidade de Pares): Calculada pela multiplicação dos percentuais de mix da aeronave líder i e seguidora j (Pij = pi × pj).',
      'Cálculo de Alfa (α - Pousos): Intervalo médio entre dois pousos consecutivos na mesma pista. Quando a aeronave líder é mais rápida que a seguidora, a distância entre elas aumenta no glide (divergência), aplicando-se a separação regulamentar no ponto de entrada. Se a líder for mais lenta (convergência), a separação precisa ser maior na entrada para que atinja o mínimo exato no toque.',
      'Cálculo de Beta (β - Decolagens): Intervalo médio entre duas decolagens sucessivas, governado pela separação regulamentar por esteira de turbulência na decolagem (ICA 100-37) ou pelo tempo de ocupação de corrida/alinhamento (TOPD).',
      'Capacidade Exclusiva: Quantidade máxima de pousos (A) ou decolagens (D) se a pista operasse 100% dedicada a apenas um tipo de operação.'
    ],
    formulas: [
      {
        nome: 'Tempo Tij ARR - Líder mais rápida (Va,i > Va,j)',
        expressao: 'T_ij = (S_ij / V_a,j) × 3600  (segundos)',
        explicacao: 'A separação regulamentar S_ij é mantida no início da reta final.'
      },
      {
        nome: 'Tempo Tij ARR - Líder mais lenta ou igual (Va,i ≤ Va,j)',
        expressao: 'T_ij = [ (S_ij / V_a,j) + (C × (V_a,j - V_a,i)) / (V_a,i × V_a,j) ] × 3600  (segundos)',
        explicacao: 'Compensa a convergência na aproximação final ao longo do comprimento C.'
      },
      {
        nome: 'Intervalo Médio de Pousos (α)',
        expressao: 'α = ∑∑ [ P_ij × max(T_ij_ARR, TOPP_j) ]  (segundos)',
        explicacao: 'Média ponderada do tempo entre pousos sucessivos.'
      },
      {
        nome: 'Intervalo Médio de Decolagens (β)',
        expressao: 'β = ∑∑ [ P_ij × max(S_ij_ICA, TOPD_i) ]  (segundos)',
        explicacao: 'Média ponderada do tempo entre decolagens sucessivas.'
      },
      {
        nome: 'Capacidades Exclusivas Horárias (A e D)',
        expressao: 'A = floor(3600 / α)  e  D = floor(3600 / β)',
        explicacao: 'Capacidade máxima teórica se a pista for utilizada exclusivamente para pousos ou decolagens.'
      }
    ],
    observacoesMca:
      'Na teoria da MCA, o modelo considera o efeito físico da compressão no cone de aproximação. Se a pista tiver alto TOPP, o tempo na pista se torna o fator restritivo em vez da separação radar no ar.'
  },

  SISTEMA_PARES: {
    tabKey: 'SISTEMA_PARES',
    titulo: 'OPERAÇÃO MISTA 2A1D, BUFFER OPERACIONAL E CAPACIDADE DO SISTEMA',
    subtitulo: 'Separação requerida (Sijb), buffer da cabeceira (b), unificação por PU e pares ordenados (A, D)',
    fundamentacaoMca: 'MCA 100-26 (Capítulo 7 e Anexo A) e Portaria DECEA Nº 1.788/2025 (Ponderação e Curva CSP)',
    comoFunciona: [
      'Operação 2A1D: Modelo operacional no qual uma decolagem (1D) é intercalada entre dois pousos sucessivos (2A) na mesma pista.',
      'Matriz Sijb: Espaçamento em voo necessário para permitir a decolagem. É obtida somando a separação regulamentar de esteira Sij com o Fator K da aeronave líder (Sijb = Sij + Ki).',
      'Buffer 2A1D (b): Diferença entre o intervalo de tempo necessário no ar para acomodar a decolagem (Sb) e o tempo médio normal de ocupação/separação (max(α, β)). Representa a "folga" cronometrada necessária entre chegadas para liberar uma partida.',
      'Ponderação do Sistema por PU: Como o aeródromo opera diferentes cabeceiras ao longo do tempo, os índices alfabeta e buffer b de cada pista são multiplicados pelos seus respectivos percentuais de utilização (PU) para formar os indicadores globais do sistema.',
      'Pares Ordenados (A, D): Curva de capacidade dinâmica que demonstra a relação de troca: quanto mais chegadas (A) forem priorizadas, menor será o número de decolagens (D) possíveis dentro da mesma hora.'
    ],
    formulas: [
      {
        nome: 'Separação Requerida para 2A1D (Sijb)',
        expressao: 'S_ijb = S_ij + K_i  (em Milhas Náuticas - NM)',
        explicacao: 'Soma a separação de esteira Sij com o Fator K da aeronave líder i.'
      },
      {
        nome: 'Espaçamento Médio Sb e Tempo Mínimo Sb(Min)',
        expressao: 'S_b = ∑∑ (P_ij × S_ijb)  →  S_b(Min) = (S_b / V_m) × 60  (em minutos)',
        explicacao: 'Tempo mínimo em voo entre dois pousos sucessivos para viabilizar 1 decolagem.'
      },
      {
        nome: 'Buffer Operacional 2A1D da Cabeceira (b)',
        expressao: 'b = S_b(Min) - max(α, β)  (em minutos)',
        explicacao: 'Tempo adicional exigido para intercalação de decolagem.'
      },
      {
        nome: 'Indicadores Globais do Sistema (alfabeta e b do Sistema)',
        expressao: 'alfabeta_sist = ∑ [PU_r × max(α_r, β_r)]   e   b_sist = ∑ (PU_r × b_r)',
        explicacao: 'Média ponderada pelo percentual de utilização das pistas (PU).'
      },
      {
        nome: 'Pousos Balanceados (A) e Decolagens Balanceadas (D)',
        expressao: 'A = round( 60 / (alfabeta_sist + b_sist) )   e   D = round( (60 - A × b_sist) / alfabeta_sist )',
        explicacao: 'Ponto de equilíbrio operacional onde o número de pousos atende a uma proporção balanceada com as partidas.'
      },
      {
        nome: 'Capacidade do Sistema de Pistas (CSP) e ATFM (80%)',
        expressao: 'CSP = A + D   e   Capacidade ATFM = CSP × 0.8',
        explicacao: 'CSP é o total horário de movimentos. O índice de 80% é a referência máxima para planejamento de fluxo e malha pelo CGNA.'
      }
    ],
    observacoesMca:
      'Harmonização com a planilha de cálculo: Na formulação teórica da MCA, a fórmula é expressa algebricamente de forma genérica. Na planilha de engenharia do DECEA/CGNA, o cálculo é estruturado de modo que A e D sejam números inteiros arredondados (round), garantindo equilíbrio prático de fluxo.'
  },

  OBRAS: {
    tabKey: 'OBRAS',
    titulo: 'ESTUDO DE REDUÇÃO DE CAPACIDADE DEVIDO A OBRAS',
    subtitulo: 'Impacto de interdições de pistas de táxi, backtracks e degradação temporária na CSP',
    fundamentacaoMca: 'MCA 100-26 (Capítulo 8 - Estudos Especiais de Capacidade e Obras Aeroportuárias)',
    comoFunciona: [
      'Durante reformas no pavimento, obras em pistas de táxi ou recapeamento de cabeceiras, as aeronaves são forçadas a percorrer distâncias maiores de táxi ou realizar manobras de 180° na pista (backtrack).',
      'Este módulo permite informar a distância adicional imposta no pouso (ARR) e na decolagem (DEP) em metros, juntamente com a velocidade média estimada de táxi (tipicamente 15 a 25 nós).',
      'O sistema calcula o tempo em segundos que esse deslocamento acrescenta diretamente aos índices Alfa (α) e Beta (β) de cada cabeceira afetada.',
      'Com os novos tempos degradados, o sistema recalcula automaticamente a nova CSP com obras, indicando a perda exata de capacidade (ΔCSP em movimentos/hora e em percentual).'
    ],
    formulas: [
      {
        nome: 'Tempo Adicional de Táxi (Δt)',
        expressao: 'Δt = [ (Distância_metros / 1852) / V_taxi_kt ] × 3600  (segundos)',
        explicacao: 'Converte a distância em metros para milhas náuticas e calcula o tempo de rolagem.'
      },
      {
        nome: 'Tempos Reduzidos com Obras',
        expressao: 'α_novo = α_original + Δt_ARR   e   β_novo = β_original + Δt_DEP',
        explicacao: 'Acréscimo direto nos tempos de ocupação de cada cabeceira afetada.'
      },
      {
        nome: 'Perda de Capacidade (ΔCSP)',
        expressao: 'ΔCSP = CSP_original - CSP_obras',
        explicacao: 'Redução líquida na quantidade de movimentos suportados por hora pelo sítio aeroportuário.'
      }
    ],
    observacoesMca:
      'Esse estudo subsidia a publicação de NOTAMs de capacidade reduzida e orienta as companhias aéreas e o CGNA na reprogramação de malha (slot allocation) durante o período da intervenção física.'
  },

  RESUMO: {
    tabKey: 'RESUMO',
    titulo: 'RESUMO GERAL E DECLARAÇÃO DA CAPACIDADE ATC',
    subtitulo: 'Consolidação gerencial dos índices, homologação e geração de parecer técnico oficial',
    fundamentacaoMca: 'MCA 100-26 (Capítulo 9 - Declaração de Capacidade) e Portaria DECEA Nº 1.788/2025',
    comoFunciona: [
      'Apresenta o painel executivo consolidado com todos os parâmetros-chave do estudo de capacidade de pista do aeródromo.',
      'Compara a Capacidade Balanceada Nominal (100% da CSP) com a Capacidade de Planejamento ATFM (80%), que é o teto regulamentar adotado pelo CGNA para evitar sobrecargas no espaço aéreo e formação de filas de espera.',
      'Traz o resumo por cabeceira comparando as capacidades exclusivas de chegada e partida com a operação mista 2A1D.',
      'Permite a exportação de dois produtos oficiais: a planilha de auditoria em Excel (.xlsx) contendo todas as matrizes e cálculos matemáticos, e o Relatório Executivo Oficial (Parecer Técnico do CGNA) formatado no padrão A4 oficial para publicação e assinatura.'
    ],
    formulas: [
      {
        nome: 'Capacidade Declarada do Sistema de Pistas (CSP)',
        expressao: 'CSP = A_balanceado + D_balanceado  (movimentos / hora)',
        explicacao: 'Número máximo de pousos e decolagens mistos atendidos em 60 minutos.'
      },
      {
        nome: 'Capacidade de Planejamento ATFM (80%)',
        expressao: 'Capacidade_ATFM = CSP × 0.80',
        explicacao: 'Margem operacional de 20% para absorção de desvios meteorológicos e contingências de tráfego.'
      }
    ],
    observacoesMca:
      'O parecer técnico gerado a partir deste resumo constitui documento probatório oficial que fundamenta a publicação de portarias pelo Subdepartamento de Operações do DECEA.'
  }
};

interface MetodologiaHelpCardProps {
  tabKey: MetodologiaTabKey;
  defaultOpen?: boolean;
}

export function MetodologiaHelpCard({ tabKey, defaultOpen = false }: MetodologiaHelpCardProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const data = METODOLOGIA_HELP_DATA[tabKey];

  if (!data) return null;

  return (
    <div className="bg-surface-container/70 border border-primary/30 rounded-xl overflow-hidden shadow-sm transition-all duration-200">
      {/* Botão de Toggle */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-2.5 flex items-center justify-between bg-primary/10 hover:bg-primary/15 transition-colors text-left cursor-pointer group"
      >
        <div className="flex items-center gap-2.5">
          <div className="p-1 rounded bg-primary/20 text-primary">
            <HelpCircle size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-label-caps text-xs font-bold text-primary tracking-wide">
                COMO FUNCIONA ESTA ABA? FUNDAMENTAÇÃO MCA 100-26
              </span>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 px-2 py-0.2 rounded font-bold font-data-mono">
                REGULAMENTAR
              </span>
            </div>
            <span className="text-[11px] text-on-surface-variant font-body-md block line-clamp-1">
              {data.subtitulo}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-primary text-xs font-label-caps font-bold">
          <span>{isOpen ? 'OCULTAR GUIA' : 'VER EXPLICAÇÃO E FÓRMULAS'}</span>
          {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>

      {/* Conteúdo Expandido */}
      {isOpen && (
        <div className="p-4 md:p-5 border-t border-primary/20 space-y-4 bg-surface-container-lowest/60 text-xs font-body-md leading-relaxed animate-in fade-in duration-150">
          
          {/* Base Normativa */}
          <div className="flex items-start gap-2 bg-primary/10 border border-primary/30 p-2.5 rounded-lg text-primary">
            <BookOpen size={16} className="shrink-0 mt-0.5" />
            <div>
              <strong className="font-label-caps text-[11px] block text-primary">
                BASE NORMATIVA DE REFERÊNCIA:
              </strong>
              <span className="text-xs font-data-mono font-semibold text-primary">
                {data.fundamentacaoMca}
              </span>
            </div>
          </div>

          {/* Lógica e Como Funciona */}
          <div>
            <h4 className="font-label-caps text-xs font-bold text-on-surface flex items-center gap-1.5 mb-2">
              <Info size={14} className="text-primary" />
              LÓGICA OPERACIONAL E COMO FUNCIONA
            </h4>
            <ul className="space-y-1.5 text-on-surface-variant pl-1">
              {data.comoFunciona.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 size={13} className="text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Fórmulas Matemáticas */}
          {data.formulas.length > 0 && (
            <div>
              <h4 className="font-label-caps text-xs font-bold text-on-surface flex items-center gap-1.5 mb-2">
                <ShieldCheck size={14} className="text-amber-800 dark:text-amber-400" />
                FÓRMULAS MATEMÁTICAS APLICADAS
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.formulas.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-surface-container border border-outline-variant rounded-lg space-y-1.5"
                  >
                    <span className="font-label-caps text-[11px] font-bold text-primary block">
                      {f.nome}:
                    </span>
                    <div className="px-2 py-1.5 bg-black/40 border border-outline-variant rounded font-data-mono text-[11px] text-amber-800 dark:text-amber-300 font-bold overflow-x-auto scrollbar-hide">
                      <code>{f.expressao}</code>
                    </div>
                    <p className="text-[11px] text-on-surface-variant leading-tight">
                      {f.explicacao}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Observações MCA / Harmonização com a Planilha */}
          {data.observacoesMca && (
            <div className="pt-2 border-t border-outline-variant/60 text-[11px] text-on-surface-variant italic">
              <strong>Nota Técnica / Aplicação Prática:</strong> {data.observacoesMca}
            </div>
          )}

        </div>
      )}
    </div>
  );
}
