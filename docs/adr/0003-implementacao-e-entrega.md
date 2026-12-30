# ADR 0003: implementação na madrugada e PRs com identidade própria

Data: 2026-12-30. Status: aceita, ajustada às correções da revisão do PR #2.

## Contexto
O plano do Pedro é dividido com o uso pessoal dele, e o trabalho pesado fica para a madrugada. Os PRs abertos com o acesso do Pedro não podem ser aprovados por ele mesmo, então só passariam pelo bypass da regra da main.

## Decisão
- `/aprovar` coloca a issue em `implementacao`, na fila. O workflow `noturno` roda às 23h, 1h, 3h e 5h de São Paulo e pega uma demanda por vez, a mais antiga.
- `/agora` do Pedro numa issue em `implementacao` dispara o implementador na hora.
- O implementador roda pela ação do Claude Code sem `github_token`: o token vem do app Claude por OIDC. Commits, push e PR saem com a identidade do app, então a aprovação do Pedro conta e os pushes disparam o CI.
- Um hook `PreToolUse` bloqueia escrita em `.claude/`, `.github/`, `CLAUDE.md`, `packages/factory-mcp/` e `.env`, push fora de `fabrica/issue-N`, force, encadeamento de comandos e merge ou revisão de PR.
- O workflow `entrega`, sem modelo, liga PR e CI à issue: PR aberto vai para `verificacao`; CI verde vai para `aguarda-entrega`; CI vermelho volta para `implementacao` até a terceira falha, que vira `bloqueado`.
- O implementador segue as travas do ADR 0002: actions fixadas por SHA, checkout sem credencial guardada, só o segredo `CLAUDE_CODE_OAUTH_TOKEN` repassado, e leitura presa ao workspace e fora de `.git` (`.claude/implementador.settings.json` com o hook `leitura.mjs`). Os dois hooks têm `onFailure: block`.
- Os comandos que o agente roda saem sem credenciais no ambiente e num `/proc` isolado (`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`), então um teste ou uma dependência não leem o token da assinatura.
- O hook de comandos também bloqueia o que leria `.git` por fora do git (`--no-index`, caminhos em `.git`), `git config`, `git remote`, `git -c`, e `pnpm exec`, `dlx`, `create` e afins.
- `/agora` só vale em `implementacao`. Se a implementação falha, o job `falha` do orquestrador comenta na issue, que continua em `implementacao`; `/agora` tenta de novo, ou ela volta na próxima janela.
- A revisão por um Claude separado entra na entrega 4. Até lá, a revisão é só a do Pedro.

## Risco conhecido
A ação do Claude Code grava o token do app Claude, que tem permissão de escrita, no remoto do git do workspace para o agente poder fazer push. O agente não lê esse arquivo pelas ferramentas dele, mas o implementador roda testes, e um teste ou uma dependência maliciosa conseguiriam ler o token durante a execução. O token vale por pouco tempo e só no repositório. A saída completa é tirar o push do agente: ele faz commit sem credencial, e um job sem modelo empurra a branch e abre o PR. Isso exige ligar "Allow GitHub Actions to create and approve pull requests" no repositório, ou outra identidade para abrir o PR, e fica para o Pedro decidir.

## Consequências
- Uma demanda aprovada de dia fica pronta para revisão na manhã seguinte.
- Quando os PRs da fábrica começarem a sair pelo app Claude, o bypass de admin da regra da main pode ser desligado.
