# ADR 0001: arquitetura da fábrica

Data: 2026-12-30. Status: aceita.

## Contexto
O Pedro quer uma estrutura de desenvolvimento em que as ações dele sejam só estratégicas. O desenho seguiu a trilha de Engenharia de Software com IA Aplicada, tema a tema.

## Decisões
| Tema | Decisão |
|---|---|
| 8, arquitetura | Quatro pontos de decisão humana: direção, aprovação da spec, aprovação da entrega (merge e deploy) e exceções. |
| 8, onde roda | GitHub Issues guarda o estado em labels, GitHub Actions orquestra, n8n só avisa no Telegram. Orquestrador com regra fixa, sem LLM. |
| 7, cockpit | Direção pelo Telegram, com prévia para confirmar. Aprovações sempre pela conta do Pedro no GitHub. Prioridade RICE proposta pelo triador. Relatório toda segunda. |
| 1, contexto | CLAUDE.md por pacote, spec.md com Gherkin, ADRs, Context7. Triador e especificador leem a Basic Memory só em leitura. |
| 2, modelos | Níveis por agente; revisor é um Claude separado, um nível acima do implementador, que vê só a spec aprovada e o diff. Só issues do Pedro entram no fluxo. |
| 3, ferramentas | Agentes propõem, o orquestrador grava. MCP próprio da fábrica em TypeScript com cinco ferramentas. |
| 4, agentes | Claude Code sem interface no GitHub Actions, agentes em `.claude/agents`, bloqueios em hooks. |
| 5, contratos | Gherkin vira teste do Playwright; OpenAPI dos decorators do NestJS; Mermaid; design system em pacote. Demandas de tela vêm com protótipo navegável. |
| 6, esteira | CI com portões, Trivy e Danger.js. Preview por PR no Coolify da Oracle Cloud; deploy só após aprovação do Pedro. |
| 10, governança | Arquivos da fábrica com o Pedro como dono. Sem dados reais de produção. Custo dentro da assinatura do Claude, sem conta de API: token do Claude Code, runner próprio na VPS, uma demanda por vez. Trabalho pesado das 23h às 7h, com `/agora` para antecipar. |
| 9, avaliação | Demandas de referência rodam só quando um arquivo da fábrica muda. Fine-tuning fora. |
| 11, piloto | Landing page pessoal e profissional do Pedro, como modelo de serviço de landing pages para clientes. |

## Consequências
- Sem conta de API: o limite do plano é compartilhado com o uso pessoal do Pedro.
- Em repositório privado no GitHub Free não existem proteção de branch nem revisor obrigatório em ambientes. Ver `docs/setup/passos-do-pedro.md`.
