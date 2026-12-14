# Auditoria do motor de follow-up
- [x] Auditar fila, agendamento, concorrência, envio e retomada; IDs determinísticos evitam duplicidade entre ticks e falha antes de qualquer entrega pode ser tentada de novo sem repetir mensagens parciais.
- [x] Validar Evolution e Meta, resposta do contato, prazo, fila, rede e concorrência: 48 regressões aprovadas, função publicada e agendador ativo a cada minuto; nenhum disparo real foi feito e nenhuma migration é necessária.

# Fila contínua de follow-up
- [x] Remover o teto de 500 conversas na busca, excluir em lote quem já entrou no fluxo e manter até 100 disparos por minuto.
- [x] Testar continuação depois dos primeiros 500 e filtros que não travam a fila; 3 testes novos e 16 regressões aprovados. Motor publicado; nenhum disparo real foi feito.

# Controle manual de acesso no usuário
# Adicionais do cadastro com teste
- [x] Remover multiplicador repetido dos cards, preservando capacidade e total escolhidos; tela conferida em computador e celular.
- [x] Conferir preços e quantidades na assinatura e proteger retomada após recarregar o cadastro; 18 testes aprovados, seleção mantida na tela após reload e função publicada. Nenhuma cobrança real realizada.
# Acabamento visual do canvas
- [x] Corrigir desvios enormes na abertura e curvas rígidas: 12 testes aprovados e reprodução isolada no navegador confirmou curvas próximas e verticais sem desvio para card distante; fluxo do cliente não foi alterado nem validado com sua sessão.
- [x] Trocar a grade por pontos, suavizar curvas e adicionar continuidade nas linhas sem alterar conectores.
- [x] Oito regressões do traçado aprovadas; conta temporária confirmou curvas, continuidade, arraste e redução de movimento no editor real em computador. Dados de teste removidos. Conferência completa no escuro/celular ficou limitada pelo bloqueio de assinatura da conta temporária.
# Exportação e importação de fluxos
- [x] Adicionar arquivo versionado, validação e revisão antes de criar uma cópia desativada na própria conta.
- [x] Preservar blocos, caminhos e regras, separando vínculos exclusivos da conta e sem copiar históricos ou credenciais.
- [x] Testar download e reimportação real com conta temporária: 5 blocos/4 caminhos, duas cópias em rascunho e ChatWeb desativado; 24 testes passaram, inclusive falha de salvamento/limpeza. Desktop/celular sem erro. Arquivos listados em docs/flow-transfer-auditoria.md.
# Organização do canvas de fluxos
- [x] Revisar todos os cards e atalhos compartilhados; 18 cards abertos nos dois temas em computador/celular, com Ctrl+Z nativo e sem erros. Corrigidos menu de opções, largura móvel, zoom mínimo e foco do atalho compartilhado da barra lateral.
- [x] Melhorar caminhos das linhas, seleção e cópia, foco dos atalhos e contraste da grade; 10 testes passaram e sessão temporária confirmou clique simples/duplo, botão direito, copiar/colar, desfazer e Ctrl+Z nativo no campo. Linha contornando card conferida no computador; renderização também conferida no celular.
# Agentes Comercial e Suporte
- [x] Adicionar escolha do tipo e adaptar criação com objetivo livre e FAQ opcional no suporte.
- [x] Adaptar o raciocínio e a conclusão do suporte sem alterar o agente comercial existente.
- [x] Testar criação e payload salvo por formulário automatizado, raciocínio com IA simulada e regressões; funções publicadas.
- [x] Conferir escolha Comercial/Suporte, objetivo e avanço autenticados em computador/celular e temas claro/escuro, sem erros ou rolagem horizontal.
- [ ] Validar salvamento real e conversa WhatsApp: conta temporária habilitada, mas sem número autorizado para teste de atendimento externo.

- [x] Adicionar edição, extensão de teste, ativação paga, prazo e renovação na ficha do usuário.
- [x] Garantir gravação atômica, auditoria administrativa e preservação de cobranças externas.
- [x] Validar regras, permissões, vencimento e fluxo pela tela.

# Receita e churn do Admin
- [x] Alinhar cancelamentos pagos manuais e agendados; atraso não é cancelamento confirmado.
- [x] Mostrar churn acumulado de clientes que pagaram e cancelaram, preservando o corte histórico.
- [x] Testar cálculos e conferir a auditoria e as telas com sessão administrativa; o banco acessível tem 2 perfis, não os 606 da produção informada.

# Motivo obrigatório no cancelamento
- [x] Bloquear avanço e cancelamento se o motivo não for salvo; validado na tela por testes e na função autenticada sem cancelar assinatura real.
- [x] Enriquecer o churn com feedback salvo independentemente do filtro de pagamento; histórico antigo sem resposta não é inventado, e o caso INNFOMASTER não está no banco acessível.

# Churn involuntário
- [x] Incluir falta de pagamento para renovações em atraso de clientes já pagos; 12 testes passaram e a tela mostrou 2 inadimplentes, 9 churns de 50 pagantes (18%).

# Organização do SDR
- [x] Reunir criptografia e regras de sessão no index do sdr-dispatch, removendo arquivos auxiliares e mantendo testes fora da pasta da função.
- [x] Executar testes de regressão e publicar somente sdr-dispatch: 11 testes aprovados, envio simulado e interrupção por pausa conferidos; função publicada rejeitou chamada não autorizada (401), sem envio real de WhatsApp.

# SDR nos fluxos
- [x] Adicionar card e seleção de SDR na categoria Inteligência; salvo e reaberto com usuário temporário autenticado.
- [x] Transferir contexto no nó atingido, preservar chamadas por abordagem e restringir modo exclusivo a fluxos.
- [x] Auditar isolamento, concorrência e continuidade; 31 testes de funções e 22 regressões de telas aprovados; cinco funções publicadas, sem envio real.
- [ ] Confirmar conversa real com IA e WhatsApp: ambiente acessível não tem SDR/conexão/chave de IA de cliente; requer número de teste autorizado.

# Criação de fluxos sem número
- [x] Liberar rascunhos manuais e com IA sem conexão; dois testes do formulário passaram e exigências existentes de ativação foram preservadas. Salvamento real não foi conferido nesta rodada.

# Reconexão da API Oficial da Meta
- [x] Substituir as chamadas diretas do navegador à Meta por validação no servidor, com erro compreensível.
- [x] Reutilizar a conexão existente quando o número for recadastrado com novo Phone Number ID na mesma WABA.
- [x] Validar com 3 testes da tela, checagem da função e teste autenticado real com token inválido: Meta código 190 exibido sem salvar; função publicada. Uma conexão válida exige as credenciais do cliente e não foi executada.
