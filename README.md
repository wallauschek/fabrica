# Fábrica

Fábrica de software com agentes de IA. O Pedro decide a estratégia (direção, aprovação da spec, aprovação da entrega e exceções) e os agentes executam o resto do fluxo.

Primeira linha de produto: landing pages rápidas e entregáveis. O piloto é a landing page pessoal e profissional do Pedro.

## Como uma demanda anda

`triagem` → `spec` → `aguarda-spec` → `implementacao` → `revisao` → `verificacao` → `aguarda-entrega` → `concluida`

Qualquer etapa pode ir para `bloqueado`. As etapas `aguarda-*` só avançam com uma aprovação vinda da conta do Pedro.

## Comandos do Pedro (em comentário na issue)

- `/aprovar`: aprova a spec e libera a implementação.
- `/agora`: numa issue em `implementacao`, tira a demanda da fila da madrugada e roda na hora.
- Qualquer outro comentário seu numa issue em `triagem` responde às perguntas do triador; em `aguarda-spec`, pede um ajuste na spec; em `spec`, tenta de novo uma spec que não terminou.
- Comentários comuns só têm efeito com a variável `FABRICA_AGENTES=ligado`. O bot reage com 👀 a cada comentário seu que avaliou; 😕 marca um comando que se perdeu na fila e precisa ser repetido.

## Estrutura

```
apps/        apps; o primeiro é apps/landing, a landing do piloto
packages/    kit de landing page, MCP da fábrica e utilitários
.claude/     agentes, skills e hooks (entregas 2 em diante)
.github/     orquestrador, labels e templates
docs/adr/    decisões de arquitetura
docs/setup/  passos que só o Pedro pode fazer
```

## Entregas

1. Esqueleto: labels, templates, orquestrador da máquina de estados e proteções. (concluída)
2. Triador e especificador, com o MCP da fábrica nas duas primeiras ferramentas. (concluída, com as correções da revisão do PR #2)
3. Implementador, verificador e portões do CI. **(esta)**
4. Revisor, Danger.js e preview por PR no Coolify.
5. Cockpit: Telegram no n8n e relatório de segunda.
6. Fábrica completa: MCP inteiro, hooks, harness de avaliação e operador.

Decisões: [docs/adr/0001-arquitetura-da-fabrica.md](docs/adr/0001-arquitetura-da-fabrica.md). Dependências novas: [docs/dependencias.md](docs/dependencias.md).
