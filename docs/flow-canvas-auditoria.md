# Auditoria do editor de fluxos

Regra: as linhas devem permitir acompanhar a conversa; clicar seleciona, clique duplo edita, copiar funciona e os comandos de texto pertencem ao campo em foco.

## Locais conferidos
- `WhatsAppFlowEditor`: único editor ReactFlow registrado em App.tsx; leitura do código e navegador autenticado. Seleção, clique duplo, botão direito, cópia, colagem e desfazer conferidos. Ligações carregadas e novas usam RoutedEdge.
- Todos os 18 cards atuais (incluindo as duas apresentações de ai_agent, comercial/reutilizável): leitura e abertura no navegador em 1280×1800 e 390×844, claro/escuro; Ctrl+Z no nome não altera o canvas. Tipos: entry, message, buttons, condition, wait, action, handoff, end, ai_agent, ab_test, random_split, google_sheets, google_calendar, gmail, data_collect, rating, SDR e segunda mensagem.
- Cards Instagram legados: código lido; não registrados no editor atual. Usam eventos herdados, sem atalhos próprios.
- `WANodeConfigDrawer`: código lido; formulário compartilhado, campos e email mantêm comandos locais. Corrigida largura móvel.
- `WAFlowTestDialog`: código lido; Enter envia a resposta e demais comandos ficam no input. Editor suspende atalhos durante o teste.
- Janela de conexão e janelas de confirmação: código lido; atalhos do canvas bloqueados enquanto diálogo/menu estiver aberto.
- `NodeShell`: código lido; três pontos antes decorativos agora abrem opções. Cards com apresentação própria continuam com botão direito e barra de copiar/colar compartilhada.
- `SidebarProvider`: código lido; Ctrl+B antes interceptava inputs. Corrigido no ponto compartilhado, aplicado a Dashboard, Agentes/criação, Relatórios, Prospecção, Gestão, Chat e suas configurações, WiizePay e MetaLayout.
- Chat/ChatInput, visualizadores de foto/imagem, vídeo e tour: código lido; não interceptam Ctrl+Z/C/V do canvas. Nenhuma alteração nesses locais.
- FormBuilder: código pesquisado; sem ReactFlow ou histórico global de canvas.
- ChatWeb: configuração e entrada revisadas; não existe um segundo editor ReactFlow. Sem alteração no widget público.
- `wa-flow-runner`: código lido; execução lê origem/destino/handle, não a geometria visual. Sem alteração de execução, tarefas de fundo ou funções do banco.

## Validação e limites
8 testes de rotas/foco passaram nesta revisão; na primeira rodada também passaram os dois testes de criação de rascunho. Linha contornando card foi conferida na primeira rodada; 72 aberturas de cards foram exercitadas nesta revisão, sem erros de página.
Não foi realizado envio real de WhatsApp, nem homologação de um fluxo de cliente com centenas de cards. Não foram modificados registros de clientes, permissões ou configurações; rascunho temporário removido após conferência.