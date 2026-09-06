import React, { useState, useMemo } from 'react';
import {
  X, Search, BookOpen, Layers, SlidersHorizontal, Clock,
  FileSpreadsheet, UploadCloud, Users, ChevronRight, CheckCircle2,
  AlertCircle, ArrowRight, Zap, RefreshCw, Pencil, Trash2, Check, ShieldCheck
} from 'lucide-react';

interface TutorialModalProps {
  onClose: () => void;
}

interface Section {
  id: string;
  title: string;
  icon: React.ReactNode;
  badge?: string;
  content: React.ReactNode;
}

export function TutorialModal({ onClose }: TutorialModalProps) {
  const [activeSectionId, setActiveSectionId] = useState<string>('intro');
  const [searchQuery, setSearchQuery] = useState('');

  const sections: Section[] = useMemo(() => [
    {
      id: 'intro',
      title: '1. Visão Geral e Interface',
      icon: <BookOpen size={18} />,
      content: (
        <div className="space-y-6 text-on-surface text-sm">
          <div>
            <h3 className="text-lg font-bold text-primary mb-2 flex items-center gap-2">
              <BookOpen size={20} /> Visão Geral do Sistema de Coletas CGNA
            </h3>
            <p className="text-on-surface-variant leading-relaxed">
              O <strong>Sistema de Coletas CGNA</strong> foi desenvolvido para otimizar e digitalizar a coleta operacional de capacidade de pista em tempo real durante missões do CGNA em torres de controle (TWR). Ele substitui planilhas manuais e cronômetros analógicos por strips eletrônicas inteligentes e relatórios automatizados.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60">
              <div className="flex items-center gap-2 font-bold text-xs font-label-caps text-on-surface mb-1">
                <div className="w-2.5 h-2.5 rounded-full bg-surface-container-high border border-outline"></div>
                1. FILA DE ESPERA (HOLD)
              </div>
              <p className="text-xs text-on-surface-variant">
                Strips importadas do SIGMA ou criadas manualmente que aguardam autorização de início de movimento.
              </p>
            </div>

            <div className="p-3.5 bg-surface-container rounded-xl border border-functional-dep/30">
              <div className="flex items-center gap-2 font-bold text-xs font-label-caps text-functional-dep mb-1">
                <div className="w-2.5 h-2.5 rounded-full bg-functional-dep"></div>
                2. DECOLAGENS (DEP)
              </div>
              <p className="text-xs text-on-surface-variant">
                Tráfegos em procedimento de decolagem. Coleta de INÍCIO, INGRESSO, AUTORIZ., REAÇÃO e CORRIDA (TOPD).
              </p>
            </div>

            <div className="p-3.5 bg-surface-container rounded-xl border border-functional-arr/30">
              <div className="flex items-center gap-2 font-bold text-xs font-label-caps text-functional-arr mb-1">
                <div className="w-2.5 h-2.5 rounded-full bg-functional-arr"></div>
                3. POUSOS (ARR)
              </div>
              <p className="text-xs text-on-surface-variant">
                Aeronaves em aproximação final. Coleta dos fixos FAF2, FAF1, FAF, THR (Cabeceira) e P_LIVRE (TOPP).
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-xs font-label-caps text-primary tracking-wider">MODOS DE EXIBIÇÃO</h4>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              No menu de Configurações, você pode alternar a visualização da tela principal:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="p-3 bg-surface-container rounded-lg border border-outline-variant/60 text-xs">
                <strong className="text-primary block mb-1">AMBOS (DEP + ARR)</strong>
                Exibe as colunas de Decolagens e Pousos simultaneamente em tela dividida (ideal para pista mista).
              </div>
              <div className="p-3 bg-surface-container rounded-lg border border-outline-variant/60 text-xs">
                <strong className="text-functional-dep block mb-1">SÓ DEP</strong>
                Foca exclusivamente na coluna de decolagens (ideal para operador dedicado de partidas).
              </div>
              <div className="p-3 bg-surface-container rounded-lg border border-outline-variant/60 text-xs">
                <strong className="text-functional-arr block mb-1">SÓ ARR</strong>
                Foca exclusivamente na coluna de chegadas (ideal para operador dedicado de pousos).
              </div>
            </div>
          </div>

          <div className="p-3 bg-primary/10 rounded-xl border border-primary/20 text-xs flex gap-2.5 items-start">
            <Zap size={16} className="text-primary shrink-0 mt-0.5" />
            <div>
              <strong className="text-primary block font-bold">Modo Tela Cheia (Fullscreen):</strong>
              Clique no botão de expansão no topo direito da barra de título para maximizar a área útil de trabalho e evitar interferência de barras do navegador em tablets e notebooks.
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'strips',
      title: '2. Gerenciamento de Strips',
      icon: <Layers size={18} />,
      content: (
        <div className="space-y-6 text-on-surface text-sm">
          <div>
            <h3 className="text-lg font-bold text-primary mb-2 flex items-center gap-2">
              <Layers size={20} /> Ciclo de Vida e Manipulação de Strips
            </h3>
            <p className="text-on-surface-variant leading-relaxed">
              Cada aeronave é representada por uma strip de voo interativa contendo indicativo, tipo de aeronave, esteira de turbulência, pista, taxiway e cronometragem.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-xs font-label-caps text-primary tracking-wider">COMO DESLOCAR PARA DEP OU ARR</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
                <strong className="text-primary text-xs flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-[11px]">A</span>
                  No Desktop e Tablet (Arraste / Botão)
                </strong>
                <ul className="text-xs text-on-surface-variant space-y-1.5 list-disc list-inside">
                  <li><strong>Botão de Atribuição (Seta):</strong> Clique na seta <span className="font-bold text-primary">&larr;</span> no corpo da strip em HOLD. Um modal rápido permite escolher <em>DEP</em> ou <em>ARR</em>.</li>
                  <li><strong>Drag-and-Drop:</strong> Clique e arraste a strip diretamente para a coluna de DEPARTURES ou ARRIVALS.</li>
                </ul>
              </div>

              <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
                <strong className="text-primary text-xs flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-[11px]">B</span>
                  No Mobile e Dispositivos Touch (Android / iPad)
                </strong>
                <p className="text-xs text-on-surface-variant">
                  O sistema possui suporte a toque longo integrado:
                </p>
                <ul className="text-xs text-on-surface-variant space-y-1.5 list-disc list-inside">
                  <li><strong>Toque Rápido:</strong> Clica normalmente nos botões e inputs sem disparar arraste acidental.</li>
                  <li><strong>Manter Pressionado (300ms):</strong> Ativa o modo de arraste com resposta visual e tátil, permitindo soltar a strip na coluna desejada.</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
            <h4 className="font-bold text-xs font-label-caps text-primary tracking-wider">ORDENAÇÃO CRONOLÓGICA DE INSERÇÃO</h4>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              As strips nas colunas DEP e ARR são automaticamente ordenadas pelo <strong>momento exato em que foram adicionadas à coluna</strong> (<code className="text-primary font-bold">assignedAt</code>). Se você mover a strip 2, depois a 4, depois a 1, a fila respeitará exatamente a sequência cronológica real da sua operação.
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-xs font-label-caps text-primary tracking-wider">EDIÇÃO RÁPIDA DIRETO NA STRIP</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="p-3 bg-surface-container rounded-lg border border-outline-variant/60">
                <strong className="text-on-surface block mb-1">Indicativo e Tipo de Aeronave:</strong>
                Clique sobre o texto. O valor existente será <strong>selecionado por completo</strong> para evitar apagamentos acidentais (<em>missclick</em>). Digite o novo indicativo ou aperte Backspace.
              </div>
              <div className="p-3 bg-surface-container rounded-lg border border-outline-variant/60">
                <strong className="text-on-surface block mb-1">Esteira, Pista e Taxiway:</strong>
                Clique sobre a letra da esteira (<code className="text-primary font-bold">S/H/M/L</code>) para ciclar. Clique em <code className="text-primary font-bold">RWY</code> ou <code className="text-primary font-bold">TWY</code> para alternar rapidamente entre as pistas e taxiways configuradas.
              </div>
              <div className="p-3 bg-surface-container rounded-lg border border-outline-variant/60 sm:col-span-2">
                <strong className="text-on-surface block mb-1">Observações de Voo:</strong>
                Clique no ícone de balão de mensagem central da strip para registrar anotações operacionais rápidas (ex: <em>ARREMETIDA, PRIORIDADE, COND METEO</em>). A presença de observação deixa o ícone amarelo.
              </div>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'configs',
      title: '3. Pistas, Pátio e HIRO',
      icon: <SlidersHorizontal size={18} />,
      content: (
        <div className="space-y-6 text-on-surface text-sm">
          <div>
            <h3 className="text-lg font-bold text-primary mb-2 flex items-center gap-2">
              <SlidersHorizontal size={20} /> Parâmetros Operacionais e HIRO
            </h3>
            <p className="text-on-surface-variant leading-relaxed">
              As configurações de aeródromo, pistas, taxiways e fixos são sincronizadas em tempo real com o banco de dados Firestore e mantidas em cache local para funcionamento imediato.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
              <div className="font-bold text-xs font-label-caps text-primary flex items-center justify-between">
                <span>AERÓDROMO (AD)</span>
                <span className="text-[10px] bg-primary/20 px-2 py-0.5 rounded text-primary font-mono">4 Letras</span>
              </div>
              <p className="text-xs text-on-surface-variant">
                Código ICAO do aeródromo sob estudo (ex: <code className="text-primary font-bold">SBSP</code>, <code className="text-primary font-bold">SBGL</code>, <code className="text-primary font-bold">SBFZ</code>). Ao finalizar uma strip, o AD ativo é gravado no registro imutável do voo.
              </p>
            </div>

            <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
              <div className="font-bold text-xs font-label-caps text-primary flex items-center justify-between">
                <span>PISTAS (RWY)</span>
                <span className="text-[10px] bg-primary/20 px-2 py-0.5 rounded text-primary font-mono">Até 4 Pistas</span>
              </div>
              <p className="text-xs text-on-surface-variant">
                Permite cadastrar até 4 cabeceiras em grid 2x2 (ex: <code className="text-primary font-bold">09L, 09R, 27L, 27R</code>). Permite definir a <strong>Pista Padrão DEP</strong> e a <strong>Pista Padrão ARR</strong>.
              </p>
            </div>

            <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
              <div className="font-bold text-xs font-label-caps text-primary flex items-center justify-between">
                <span>TAXIWAYS (TWY)</span>
                <span className="text-[10px] bg-primary/20 px-2 py-0.5 rounded text-primary font-mono">Até 10 Opções</span>
              </div>
              <p className="text-xs text-on-surface-variant">
                Permite cadastrar até 10 pontos de táxi/acesso (ex: <code className="text-primary font-bold">A, B, C, D, M, N...</code>) e selecionar a TWY Padrão DEP e TWY Padrão ARR.
              </p>
            </div>

            <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
              <div className="font-bold text-xs font-label-caps text-primary flex items-center justify-between">
                <span>FIXOS FAF</span>
                <span className="text-[10px] bg-primary/20 px-2 py-0.5 rounded text-primary font-mono">3 Fixos</span>
              </div>
              <p className="text-xs text-on-surface-variant">
                Configura a distância dos pontos de aproximação final: <strong>FAF2</strong> (ex: 10NM), <strong>FAF1</strong> (ex: 6NM) e <strong>FAF</strong> (Fixo Final).
              </p>
            </div>
          </div>

          <div className="p-4 bg-surface-container rounded-xl border border-emerald-500/40 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg">
                  <Check size={16} />
                </div>
                <strong className="text-xs font-label-caps text-emerald-400 font-bold">OPERAÇÕES HIRO (HIGH INTENSITY RUNWAY OPERATIONS)</strong>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 bg-emerald-500/20 text-emerald-300 rounded font-bold">ATIVÁVEL</span>
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              O botão HIRO está disponível no rodapé operacional (Desktop) e no cabeçalho (Mobile).
            </p>
            <ul className="text-xs text-on-surface-variant space-y-1 list-disc list-inside">
              <li><strong>HIRO Ativo (<code className="text-emerald-400 font-bold">SIM</code>):</strong> Botão com texto em verde esmeralda, borda branca e ícone <Check size={12} className="inline text-white" />. Strips atribuídas ou finalizadas sob este modo herdam <code className="text-emerald-400 font-bold">hiro = true</code>.</li>
              <li><strong>HIRO Inativo (<code className="text-on-surface-variant">NÃO</code>):</strong> Ícone <X size={12} className="inline" /> e registro com valor "NÃO" na planilha.</li>
            </ul>
          </div>

          <div className="p-3 bg-surface-container rounded-lg border border-outline-variant/60 text-xs">
            <strong className="text-primary block mb-1">Ciclo Rápido no Rodapé:</strong>
            Você não precisa abrir as configurações toda vez para mudar a pista ativa: basta clicar diretamente nas tags de pista (RWY DEP / RWY ARR) ou taxiway (TWY DEP / TWY ARR) no rodapé da tela para ciclá-las instantaneamente.
          </div>
        </div>
      )
    },
    {
      id: 'coleta',
      title: '4. Coleta de Tempos (DEP & ARR)',
      icon: <Clock size={18} />,
      badge: 'Regras Críticas',
      content: (
        <div className="space-y-6 text-on-surface text-sm">
          <div>
            <h3 className="text-lg font-bold text-primary mb-2 flex items-center gap-2">
              <Clock size={20} /> Regras de Cronometragem e Combinações de Pulo
            </h3>
            <p className="text-on-surface-variant leading-relaxed">
              A cronometragem foi projetada para garantir fidelidade aos dados de capacidade de pista do CGNA, suportando diferentes perfis de procedimentos operacionais de torre.
            </p>
          </div>

          {/* Coluna DEP */}
          <div className="p-4 bg-surface-container rounded-xl border border-functional-dep/40 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-2">
              <div className="flex items-center gap-2 text-functional-dep font-bold text-xs font-label-caps">
                <span className="w-2.5 h-2.5 rounded-full bg-functional-dep"></span>
                DECOLAGENS (DEP) — REGRAS E COMBINAÇÕES
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-functional-dep/20 text-functional-dep font-bold">5 CHECKPOINTS</span>
            </div>

            <div className="p-3 bg-functional-dep/10 rounded-lg border border-functional-dep/30 text-xs space-y-1">
              <strong className="text-functional-dep font-bold flex items-center gap-1.5">
                <AlertCircle size={14} /> REGRA OBRIGATÓRIA: O PRIMEIRO TEMPO É SEMPRE "INÍCIO"
              </strong>
              <p className="text-on-surface-variant leading-relaxed">
                Na strip de DEP, os checkpoints <strong>INGRESSO, AUTORIZ., REAÇÃO e CORRIDA ficam desabilitados</strong> até que o marco <strong>INÍCIO</strong> seja registrado. O primeiro clique (direto na célula INÍCIO ou no botão do cronômetro ⏱️) sempre gravará o horário de INÍCIO em formato UTC (<code className="font-mono text-primary">HH:MM:SS</code>).
              </p>
            </div>

            <div className="space-y-2">
              <h5 className="font-bold text-xs font-label-caps text-primary">Combinações Permitidas após o INÍCIO:</h5>
              <div className="space-y-2 text-xs">
                <div className="p-2.5 bg-surface-container-high rounded-lg border border-outline-variant/60 flex items-center justify-between">
                  <div>
                    <strong className="text-on-surface block font-bold">1. Sequência Completa Padrão:</strong>
                    <span className="text-on-surface-variant text-[11px]">Alinhamento normal com autorização concedida na pista</span>
                  </div>
                  <span className="font-mono text-[11px] text-functional-dep font-bold bg-functional-dep/10 px-2 py-1 rounded">
                    INÍCIO ➔ INGRESSO ➔ AUTORIZ. ➔ REAÇÃO ➔ CORRIDA
                  </span>
                </div>

                <div className="p-2.5 bg-surface-container-high rounded-lg border border-outline-variant/60 flex items-center justify-between">
                  <div>
                    <strong className="text-on-surface block font-bold">2. Decolagem Imediata (Sem espera alinhado):</strong>
                    <span className="text-on-surface-variant text-[11px]">Aeronave ingressa na pista já autorizada a decolar</span>
                  </div>
                  <span className="font-mono text-[11px] text-functional-dep font-bold bg-functional-dep/10 px-2 py-1 rounded">
                    INÍCIO ➔ INGRESSO ➔ CORRIDA
                  </span>
                </div>

                <div className="p-2.5 bg-surface-container-high rounded-lg border border-outline-variant/60 flex items-center justify-between">
                  <div>
                    <strong className="text-on-surface block font-bold">3. Pulo de Ingresso / Corrida Direta:</strong>
                    <span className="text-on-surface-variant text-[11px]">Quando a entrada em pista não pôde ser observada</span>
                  </div>
                  <span className="font-mono text-[11px] text-functional-dep font-bold bg-functional-dep/10 px-2 py-1 rounded">
                    INÍCIO ➔ AUTORIZ. ➔ CORRIDA ou INÍCIO ➔ CORRIDA
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 bg-surface-container-highest rounded-lg text-xs space-y-1">
              <strong className="text-primary block font-bold">Cálculo de TOPD (Tempo de Ocupação de Pista na Decolagem):</strong>
              <p className="text-on-surface-variant">
                O sistema calcula: <code className="text-primary font-bold">TOPD = Ingresso (s) + Corrida (s)</code>. Caso algum marco intermediário seja pulado, a diferença de segundos é calculada dinamicamente com relação ao último marco preenchido.
              </p>
            </div>
          </div>

          {/* Coluna ARR */}
          <div className="p-4 bg-surface-container rounded-xl border border-functional-arr/40 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-2">
              <div className="flex items-center gap-2 text-functional-arr font-bold text-xs font-label-caps">
                <span className="w-2.5 h-2.5 rounded-full bg-functional-arr"></span>
                POUSOS (ARR) — REGRAS E BLOQUEIO DE P_LIVRE
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-functional-arr/20 text-functional-arr font-bold">5 CHECKPOINTS</span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 bg-surface-container-high rounded-lg border border-outline-variant/60 space-y-1">
                <strong className="text-primary block font-bold">Flexibilidade de Início em Aproximação:</strong>
                <p className="text-on-surface-variant">
                  Em chegadas, o tráfego pode começar a ser observado em qualquer momento. Você pode iniciar a coleta em <strong>FAF2</strong> (ex: 10NM), <strong>FAF1</strong> (ex: 6NM), <strong>FAF</strong> ou direto no <strong>THR</strong> (Cabeceira).
                </p>
              </div>

              <div className="p-3 bg-functional-arr/10 rounded-lg border border-functional-arr/30 space-y-1">
                <strong className="text-functional-arr font-bold flex items-center gap-1.5">
                  <AlertCircle size={14} /> REGRA ESTRITA: P_LIVRE REQUER THR PREENCHIDO
                </strong>
                <p className="text-on-surface-variant leading-relaxed">
                  Não é possível registrar a desocupação da pista (<strong>P_LIVRE</strong>) sem antes registrar o cruzamento da cabeceira (<strong>THR</strong>). A célula de P_LIVRE permanece bloqueada (<code className="opacity-60">opacity-40 cursor-not-allowed</code>) até o THR ser marcado.
                </p>
              </div>

              <div className="p-3 bg-surface-container-highest rounded-lg space-y-1">
                <strong className="text-primary block font-bold">Cálculo de TOPP (Tempo de Ocupação de Pista no Pouso):</strong>
                <p className="text-on-surface-variant">
                  O TOPP é a diferença em segundos entre o cruzamento da cabeceira e o momento em que a aeronave livra a pista: <code className="text-primary font-bold">TOPP = P_LIVRE - THR</code>.
                </p>
              </div>
            </div>
          </div>

          {/* Botão Cronômetro */}
          <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
            <div className="flex items-center gap-2 text-primary font-bold text-xs font-label-caps">
              <Clock size={16} /> USO DO CRONÔMETRO RÁPIDO (⏱️)
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              O botão circular azul com ícone de relógio na strip permite avançar os tempos sequencialmente com um único toque:
            </p>
            <ul className="text-xs text-on-surface-variant space-y-1 list-disc list-inside">
              <li><strong>DEP:</strong> 1º toque marca INÍCIO ➔ 2º marca INGRESSO ➔ 3º AUTORIZ. ➔ 4º REAÇÃO ➔ 5º CORRIDA ➔ 6º Finaliza a strip.</li>
              <li><strong>ARR:</strong> Avança pelos FAFs até THR e P_LIVRE; o clique seguinte finaliza a strip.</li>
              <li>Se você tiver marcado células diretamente pulando etapas, o cronômetro avança a partir do último marco preenchido.</li>
            </ul>
          </div>
        </div>
      )
    },
    {
      id: 'logs',
      title: '5. Planilha de Coleta (LOGS)',
      icon: <FileSpreadsheet size={18} />,
      content: (
        <div className="space-y-6 text-on-surface text-sm">
          <div>
            <h3 className="text-lg font-bold text-primary mb-2 flex items-center gap-2">
              <FileSpreadsheet size={20} /> Consulta, Auditoria, Edição e Exportação
            </h3>
            <p className="text-on-surface-variant leading-relaxed">
              A planilha de logs reúne todos os registros de voo processados na sessão. O acesso é feito pelo botão <strong>LOGS</strong> na barra lateral ou pelo menu de Configurações.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
              <strong className="text-primary text-xs flex items-center gap-1.5 font-label-caps">
                <Search size={14} /> FILTROS E PESQUISA
              </strong>
              <ul className="text-xs text-on-surface-variant space-y-1.5 list-disc list-inside">
                <li><strong>Finalizados:</strong> Exibe apenas os voos com cronometragem concluída.</li>
                <li><strong>Todos:</strong> Exibe inclusive voos ativos ou em espera.</li>
                <li><strong>Busca Rápida:</strong> Filtra em tempo real por indicativo, tipo de aeronave ou pista.</li>
              </ul>
            </div>

            <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
              <strong className="text-primary text-xs flex items-center gap-1.5 font-label-caps">
                <Pencil size={14} /> AÇÕES NA LINHA DE REGISTRO
              </strong>
              <ul className="text-xs text-on-surface-variant space-y-1.5 list-disc list-inside">
                <li><RefreshCw size={12} className="inline text-primary" /> <strong>Restaurar:</strong> Retorna a strip finalizada para a tela principal para continuidade de cronometragem.</li>
                <li><Pencil size={12} className="inline text-amber-400" /> <strong>Editar (Lápis):</strong> Abre o modal completo de edição pós-voo para corrigir horários UTC, AD, pista ou observações.</li>
                <li><Trash2 size={12} className="inline text-error" /> <strong>Excluir:</strong> Remove o registro da base de dados.</li>
              </ul>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-xs font-label-caps text-primary tracking-wider">FORMATOS DE EXPORTAÇÃO</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-surface-container rounded-xl border border-outline-variant/60 space-y-1">
                <strong className="text-primary block font-bold">1. Formato Padrão CGNA (Oficial)</strong>
                <p className="text-on-surface-variant">
                  Gera as colunas padrão dos modelos analíticos de capacidade do CGNA:
                </p>
                <code className="text-[10px] text-on-surface-variant block font-mono bg-surface-container-highest p-2 rounded mt-1">
                  CALLSIGN, DATA, HORA, ACFT, WAKE, ADEP, ADES, EVENTO, RWY, TOPD, FAF, TOPP...
                </code>
              </div>

              <div className="p-3 bg-surface-container rounded-xl border border-outline-variant/60 space-y-1">
                <strong className="text-primary block font-bold">2. Formato Detalhado</strong>
                <p className="text-on-surface-variant">
                  Gera todas as métricas detalhadas de cronometragem:
                </p>
                <code className="text-[10px] text-on-surface-variant block font-mono bg-surface-container-highest p-2 rounded mt-1">
                  Indicativo, Tipo, Esteira, AD, RWY, Táxi, Operação, Ingresso, Corrida, TOPD, FAF2, FAF1, FAF, TOPP, HIRO, OBS
                </code>
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
            <strong className="text-primary text-xs font-bold font-label-caps">COMO EXPORTAR OS DADOS</strong>
            <div className="flex flex-wrap gap-2 text-xs">
              <div className="p-2.5 bg-surface-container-high rounded-lg flex-1 min-w-[200px]">
                <strong className="text-on-surface block mb-0.5">Download CSV:</strong>
                Gera arquivo <code className="text-primary font-bold">.csv</code> formatado em UTF-8 com BOM e separador compatível com o Microsoft Excel do Windows e LibreOffice.
              </div>
              <div className="p-2.5 bg-surface-container-high rounded-lg flex-1 min-w-[200px]">
                <strong className="text-on-surface block mb-0.5">Copiar para Área de Transferência:</strong>
                Copia os dados em formato TSV. Basta abrir o Excel ou Google Sheets e pressionar <kbd className="bg-surface px-1 rounded border">Ctrl + V</kbd>.
              </div>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'import',
      title: '6. Importação SIGMA (Excel)',
      icon: <UploadCloud size={18} />,
      content: (
        <div className="space-y-6 text-on-surface text-sm">
          <div>
            <h3 className="text-lg font-bold text-primary mb-2 flex items-center gap-2">
              <UploadCloud size={20} /> Importação de Tráfegos pelo Arquivo do SIGMA
            </h3>
            <p className="text-on-surface-variant leading-relaxed">
              Você pode carregar centenas de movimentos operacionais em segundos a partir da planilha exportada pelo sistema SIGMA, eliminando digitação manual.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-xs font-label-caps text-primary tracking-wider">PASSO A PASSO DA IMPORTAÇÃO</h4>
            <div className="space-y-2 text-xs">
              <div className="p-3 bg-surface-container rounded-xl border border-outline-variant/60 flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">1</span>
                <div>
                  <strong className="text-on-surface block font-bold mb-0.5">Exportar do SIGMA:</strong>
                  Gere a planilha de movimentos do aeródromo no SIGMA no formato Excel (<code className="text-primary font-bold">.xlsx</code> ou <code className="text-primary font-bold">.xls</code>).
                </div>
              </div>

              <div className="p-3 bg-surface-container rounded-xl border border-outline-variant/60 flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">2</span>
                <div>
                  <strong className="text-on-surface block font-bold mb-0.5">Abrir o Modal de Importação:</strong>
                  No menu lateral esquerdo ou no menu de Configurações, clique em <strong>IMPORTAR TRÁFEGOS</strong>.
                </div>
              </div>

              <div className="p-3 bg-surface-container rounded-xl border border-outline-variant/60 flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">3</span>
                <div>
                  <strong className="text-on-surface block font-bold mb-0.5">Reconhecimento Automático Inteligente:</strong>
                  O sistema varre automaticamente a planilha procurando colunas como <em>Indicativo</em>, <em>Equipamento</em>, <em>Esteira</em>, <em>ADEP</em> e <em>ADES</em> (mesmo com linhas de cabeçalho deslocadas).
                </div>
              </div>

              <div className="p-3 bg-surface-container rounded-xl border border-outline-variant/60 flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">4</span>
                <div>
                  <strong className="text-on-surface block font-bold mb-0.5">Pré-visualização e Confirmação:</strong>
                  O sistema apresenta a quantidade total de tráfegos detectados, contagem de partidas (DEP) e chegadas (ARR) com base no AD ativo. Clique em <strong>CONFIRMAR IMPORTAÇÃO</strong>.
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 bg-primary/10 rounded-xl border border-primary/20 text-xs flex gap-2.5 items-start">
            <CheckCircle2 size={16} className="text-primary shrink-0 mt-0.5" />
            <div>
              <strong className="text-primary block font-bold">Destino dos Tráfegos Importados:</strong>
              Todos os voos importados entram na coluna <strong>HOLD (Fila de Espera)</strong> com o AD e estado HIRO correntes, prontos para serem atribuídos para DEP ou ARR no momento em que a movimentação real iniciar.
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'auth',
      title: '7. Usuários e Segurança',
      icon: <Users size={18} />,
      content: (
        <div className="space-y-6 text-on-surface text-sm">
          <div>
            <h3 className="text-lg font-bold text-primary mb-2 flex items-center gap-2">
              <Users size={20} /> Gestão de Acessos e Alteração de Senha
            </h3>
            <p className="text-on-surface-variant leading-relaxed">
              O controle de acesso utiliza a infraestrutura de autenticação segura do Firebase Auth, garantindo isolamento e integridade das coletas operacionais.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
              <div className="flex items-center gap-2 text-primary font-bold text-xs font-label-caps">
                <ShieldCheck size={16} /> ADICIONAR NOVOS USUÁRIOS
              </div>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                No menu de Configurações, clique em <strong>GERENCIAR USUÁRIOS</strong>:
              </p>
              <ul className="text-xs text-on-surface-variant space-y-1.5 list-disc list-inside">
                <li>Informe o email do novo operador. Se digitar apenas o nome (ex: <code className="text-primary font-bold">operador1</code>), o sistema completa automaticamente para <code className="text-primary font-bold">operador1@cgna.decea.mil.br</code>.</li>
                <li>O sistema cria a conta no Firebase sem deslogar o administrador atual.</li>
                <li>Uma <strong>senha provisória forte</strong> é gerada na tela com botão de cópia rápida, e um link oficial de redefinição de senha é enviado para o email informado.</li>
              </ul>
            </div>

            <div className="p-4 bg-surface-container rounded-xl border border-outline-variant/60 space-y-2">
              <div className="flex items-center gap-2 text-primary font-bold text-xs font-label-caps">
                <Users size={16} /> ALTERAR SENHA PESSOAL
              </div>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                No menu de Configurações, clique em <strong>ALTERAR SENHA</strong>:
              </p>
              <ul className="text-xs text-on-surface-variant space-y-1.5 list-disc list-inside">
                <li>Informe a <strong>senha atual</strong> do operador logado para reautenticação de segurança.</li>
                <li>Digite a nova senha e confirme no campo seguinte.</li>
                <li>A alteração entra em vigor imediatamente em todos os dispositivos.</li>
              </ul>
            </div>
          </div>

          <div className="p-3.5 bg-surface-container rounded-xl border border-outline-variant/60 space-y-1 text-xs">
            <strong className="text-primary block font-bold font-label-caps">ENCERRAMENTO DE SESSÃO (LOGOUT)</strong>
            <p className="text-on-surface-variant">
              Para sair da sua conta com segurança após o término do turno operacional, utilize o botão <strong>LOGOUT</strong> localizado na base da barra lateral esquerda ou a opção <strong>ENCERRAR SESSÃO</strong> dentro do menu de Configurações.
            </p>
          </div>
        </div>
      )
    }
  ], []);

  // Filter sections by search query
  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return sections;
    const q = searchQuery.toLowerCase();
    return sections.filter(s =>
      s.title.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q)
    );
  }, [sections, searchQuery]);

  const activeSection = useMemo(() => {
    return sections.find(s => s.id === activeSectionId) || sections[0];
  }, [sections, activeSectionId]);

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4 overflow-hidden animate-in fade-in duration-200">
      <div className="bg-surface-bright border border-outline-variant rounded-2xl shadow-2xl w-full max-w-5xl h-[92vh] max-h-[900px] flex flex-col overflow-hidden my-auto">

        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant bg-surface-container-lowest flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary/10 text-primary rounded-xl">
              <BookOpen size={22} />
            </div>
            <div>
              <h2 className="font-label-caps font-bold text-primary text-base sm:text-lg tracking-wide">
                MANUAL OPERACIONAL E TUTORIAL DO SISTEMA
              </h2>
              <p className="text-xs text-on-surface-variant">
                Guia completo de utilização, regras de cronometragem e fluxo de coleta CGNA
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-on-surface-variant hover:text-primary p-2 rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
            title="Fechar Tutorial"
          >
            <X size={22} />
          </button>
        </div>

        {/* Sub-Header: Search Input */}
        <div className="px-5 py-3 border-b border-outline-variant bg-surface-container-high/40 flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar tópico (ex: INÍCIO, DEP, ARR, HIRO, SIGMA, exportar, senha, atalho)..."
              className="w-full bg-surface-container border border-outline-variant rounded-xl pl-9 pr-4 py-2 text-xs font-data-mono text-on-surface outline-none focus:border-primary transition-colors placeholder:text-on-surface-variant/50"
            />
          </div>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-xs text-on-surface-variant hover:text-primary px-2 py-1 bg-surface-container rounded-lg border border-outline-variant"
            >
              Limpar
            </button>
          )}
        </div>

        {/* Content Body: Left Navigation & Right Content */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">

          {/* Navigation Sidebar */}
          <nav className="w-full md:w-72 border-r border-outline-variant bg-surface-container-lowest/60 p-2 overflow-y-auto shrink-0 flex md:flex-col gap-1 border-b md:border-b-0 max-h-[140px] md:max-h-full">
            {filteredSections.map(section => {
              const isActive = section.id === activeSection.id;
              return (
                <button
                  key={section.id}
                  onClick={() => setActiveSectionId(section.id)}
                  className={`flex items-center justify-between w-full p-2.5 rounded-xl text-left font-bold text-xs transition-all cursor-pointer ${isActive
                      ? 'bg-primary text-on-primary shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container'
                    }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className={isActive ? 'text-on-primary' : 'text-primary'}>
                      {section.icon}
                    </span>
                    <span className="truncate">{section.title}</span>
                  </div>
                  {section.badge && (
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono ${isActive ? 'bg-white/20 text-white' : 'bg-functional-dep/20 text-functional-dep'
                      }`}>
                      {section.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Detailed Content View */}
          <main className="flex-1 p-4 sm:p-6 overflow-y-auto bg-surface-container-lowest">
            <div className="max-w-3xl mx-auto">
              {activeSection.content}
            </div>
          </main>

        </div>

        {/* Footer */}
        <div className="p-3.5 bg-surface-container border-t border-outline-variant flex justify-between items-center shrink-0">
          <div className="text-[11px] text-on-surface-variant flex items-center gap-1.5 font-data-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            CGNA &bull; Sistema de Coletas de Capacidade de Pista v3.0
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-primary text-on-primary font-bold text-xs rounded-xl hover:opacity-90 transition-all font-label-caps cursor-pointer shadow-sm"
          >
            ENTENDI / FECHAR
          </button>
        </div>

      </div>
    </div>
  );
}
