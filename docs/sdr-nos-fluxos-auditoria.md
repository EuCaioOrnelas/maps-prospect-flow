# SDR Inteligente nos fluxos

## Entrega
- Card SDR Inteligente na categoria Inteligência, com seleção de SDR ativo vinculado ao número da entrada.
- O card usa o tipo persistido ai_agent e sdr_agent_id: não exige mudança de esquema ou SQL na produção.
- Ao chegar ao card, o motor registra o nó atual e passa ao SDR o histórico do chat, dados coletados, entrada e histórico de nós, lidos no servidor.
- Somente por fluxos usa a opção existente after_flow de forma exclusiva; não inicia automaticamente por inbound, prospecção ou reativação.
- Resposta à abordagem exige contato abordado e mensagem enviada na mesma conversa; continuações não perdem o agente selecionado.
- O fluxo aguarda no SDR, sem executar os próximos cards enquanto ele atende. Quando encerra normalmente, avança; em recusa, opt-out ou transferência humana, finaliza sem chamar outro SDR.
- Selecionar um SDR em um fluxo não muda os seus gatilhos automáticos; a seleção explícita ignora apenas esses gatilhos, não elegibilidade, pausas ou horário.

## Segurança e validação
- Todas as chamadas ao motor de fluxos exigem credencial interna.
- SDR valida conta, usuário, conexão, conversa, telefone, execução, nó atual e SDR configurado antes de processar contexto.
- Contexto enviado pelo navegador não é utilizado; é recuperado da execução persistida.
- Meta e Evolution processam primeiro o fluxo; não disparam SDR automático para a mesma mensagem consumida pelo fluxo.
- Retomadas agendadas preservam agent_id/session_id e não concorrem com fluxos ativos.
- Transição condicional active → running impede que duas chamadas processem a mesma execução simultaneamente.
- Sessões em pausa, handoff e opt-out continuam bloqueadas. Não há fallback para outro SDR se o selecionado estiver indisponível.

## Testes realizados
- 31 testes de funções: envio simulado Meta/Evolution, leitura de conteúdo protegido, contexto real da execução versus contexto forjado, seleção exata, chamada antecipada e após conclusão, conta diferente, elegibilidade, opt-out, concorrência, continuidade e passagem para segundo SDR.
- 22 testes existentes: catálogo/regras comerciais e tela Testar SDR.
- Navegador autenticado: abriu editor, adicionou card, selecionou SDR, salvou, recarregou e confirmou seleção persistida.
- Cinco funções publicadas no Lovable Cloud; chamadas sem autorização retornaram 401.
- Preview sem erros de compilação nos registros verificados.

## Limites
- Envios WhatsApp e resposta de IA foram simulados nos testes de funções. Não foi realizada conversa externa real: o ambiente acessível não tinha SDR, número real e chave OpenAI de cliente disponíveis para teste autorizado.
- Prévia local do fluxo indica chegada ao SDR, sem prometer resposta real ou enviar WhatsApp.
- Garantia de funcionamento perfeito ou entrega de mensagens não é possível; horário, exclusões, pausa humana e disponibilidade dos provedores continuam valendo.
- A tentativa de migração foi rejeitada antes de executar SQL por inconsistência pré-existente do histórico Drizzle. Não alteramos esse histórico nem o esquema; foi adotado armazenamento compatível com o tipo já existente.
- Para produção Vercel/backend separado, publicar os arquivos de tela e as cinco funções no ambiente correspondente. Publicação das telas não foi feita automaticamente.

## Arquivos
Criados:
- src/components/wa-flow/nodes/WASdrNode.tsx
- supabase/tests/sdr-flow_test.ts
- docs/sdr-nos-fluxos-auditoria.md

Editados:
- src/pages/WhatsAppFlowEditor.tsx
- src/components/wa-flow/WANodeConfigDrawer.tsx
- src/components/wa-flow/WAFlowTestDialog.tsx
- src/lib/sdrConfig.ts
- src/components/sdr/SDRWizard.tsx
- supabase/functions/wa-flow-runner/index.ts
- supabase/functions/sdr-dispatch/index.ts
- supabase/functions/evolution-webhook/index.ts
- supabase/functions/meta-webhook/index.ts
- supabase/functions/sdr-followup-processor/index.ts
- supabase/tests/sdr-dispatch_test.ts
- AGENTS.md
- roadmap.md

Cada função alterada mantém apenas index.ts na sua pasta; testes ficam em supabase/tests.