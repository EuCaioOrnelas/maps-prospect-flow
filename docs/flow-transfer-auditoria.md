# Exportação e importação de fluxos

## Uso
- Em Fluxos, **Importar fluxo** permite selecionar um `.wiize-flow.json`, conferir blocos/caminhos/canal, ajustar o nome e criar uma nova cópia em rascunho.
- No menu de cada fluxo salvo, **Exportar fluxo** prepara o arquivo e **Baixar arquivo** inicia o download diretamente; em aparelhos compatíveis, oferece o compartilhamento para salvar o arquivo.
- A exportação usa a última versão salva. Ela não inclui mudanças ainda abertas no editor.

## Conteúdo e segurança
- Preserva mensagens, configurações locais, posições, condições, esperas, handles/rótulos dos caminhos, regras de inatividade e configuração visual/mensagens do ChatWeb.
- IDs são regenerados e os caminhos e destino de inatividade apontam para os novos blocos.
- Não copia contatos, sessões, execuções, métricas ou histórico.
- Números, agentes vinculados, credenciais, equipe, contas Google, planilhas/calendários, campanhas e etapas do CRM devem ser selecionados na conta destino.
- Remove campos de senha, chave, token e cabeçalhos de autenticação, inclusive aninhados. Links assinados/privados não são transportados; mídias públicas permanecem por URL, sem incorporar os arquivos.
- Templates Meta, URLs de webhook e outros destinos externos precisam de revisão antes da ativação; não são testados nem chamados pela importação.
- ChatWeb recebe endereço único, permanece desativado e não copia avatar privado.
- Arquivos JSON versão 1, até 10 MB, 1000 blocos e 5000 caminhos. Tipos desconhecidos, IDs repetidos, JSON inválido e caminhos/destinos inexistentes são rejeitados antes de gravar.
- A leitura e gravação utilizam as permissões existentes. Por causa da política atual dos blocos, a exportação completa só é permitida ao criador do fluxo; outro membro não recebe um arquivo silenciosamente incompleto.
- As gravações usam o mecanismo existente, não uma transação única. Se uma etapa falhar, a nova cópia é removida por exclusão compensatória. Se a própria remoção falhar, a tela informa que há rascunho incompleto e que deve ser excluído. Nenhum fluxo anterior é alterado.
- Nenhuma função de envio, webhook, IA ou cobrança é executada pela transferência.

## Validação em 22/11/2026
- 24 testes aprovados: 14 de transferência, 8 de canvas e 2 de criação sem número.
- Conta temporária autenticada importou um arquivo com 5 blocos/4 caminhos, botão, espera, SDR e encerramento, Evolution, regra de inatividade e ChatWeb.
- A tela do editor leu os blocos realmente persistidos. O arquivo foi baixado pelo botão, inspecionado, reimportado e a segunda cópia foi lida pela tela.
- Consulta de conferência confirmou usuário e dono corretos, duas cópias em rascunho, números nulos, ChatWeb desativado, 900 segundos de inatividade e destinos remapeados.
- Desktop 1280×1800 e celular 390×844, sem rolagem horizontal; nenhuma exceção de página durante o fluxo.
- Não testa entrega real de WhatsApp, credenciais externas nem disponibilidade futura de mídias por URL. Eles dependem das seleções e serviços da conta destino.

## Banco e implantação
- Não foi aplicada mudança de banco nem publicada nova função.
- A tentativa inicial de transação de importação foi rejeitada antes de executar por inconsistência preexistente dos snapshots 0057/0058. Nenhum SQL dessa tentativa foi aplicado; o mecanismo final usa o salvamento existente.
- Publicar o aplicativo é necessário para disponibilizar as opções no site publicado.

## Arquivos
Criados: `src/lib/flowTransfer.ts`, `src/lib/flowTransfer.test.ts`, `src/components/wa-flow/FlowTransferDialog.tsx`, `docs/flow-transfer-auditoria.md`.

Editados: `src/pages/WhatsAppAutomations.tsx`, `src/pages/WhatsAppFlowEditor.tsx`, `AGENTS.md`, `roadmap.md`.