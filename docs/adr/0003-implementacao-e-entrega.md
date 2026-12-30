# ADR 0003: implementação na madrugada e publicação sem modelo

Data: 2026-12-30. Status: aceita, revista no mesmo dia: o push saiu do agente.

## Contexto
O plano do Pedro é dividido com o uso pessoal dele, e o trabalho pesado fica para a madrugada. Os PRs abertos com o acesso do Pedro não podem ser aprovados por ele mesmo, então só passariam pelo bypass da regra da main.

## Decisão
- `/aprovar` coloca a issue em `implementacao`, na fila. O workflow `noturno` roda às 23h, 1h, 3h e 5h de São Paulo e pega uma demanda por vez, a mais antiga.
- `/agora` do Pedro numa issue em `implementacao` dispara o implementador na hora.
- O implementador roda em dois jobs. No `executar`, no runner próprio, o agente só faz commit: a ação do Claude Code recebe o `GITHUB_TOKEN` do job, só de leitura, e ele não tem `git push` nem `gh`. A branch sai do job como um pacote do git (`git bundle`).
- O `publicar`, sem modelo, roda num runner do GitHub. Ele faz o checkout da main, roda `.github/scripts/publicar.cjs` da main contra o pacote e não executa nada que veio do commit. A conferência recusa a branch se ela mexe nos mesmos caminhos que o hook protege (`.github/`, `.claude/`, `CLAUDE.md`, `packages/factory-mcp/`, `.env`, `pnpm-lock.yaml`), se tem atalho ou submódulo, ou se o diff traz algo com cara de credencial. Só então ele faz o push, sem force, e abre o PR, com título e corpo montados da spec e dos assuntos dos commits.
- A identidade do `publicar` é um GitHub App só da fábrica, instalado só no `fabrica`, com `contents: write` e `pull-requests: write`. O token sai do `actions/create-github-app-token`. Como o PR é do app, a aprovação do Pedro conta e o CI dispara. A opção "Allow GitHub Actions to create and approve pull requests" continua desligada.
- A chave do app é segredo do ambiente `fabrica-publicar`, liberado só para a main. Só o job `publicar` usa esse ambiente, então a chave nunca chega ao runner próprio nem ao job do agente.
- Na volta de um CI vermelho, o agente não tem `gh`: o job que monta a entrada põe nela o job, os passos e o fim do log da falha, como dado.
- Um hook `PreToolUse` bloqueia escrita em `.claude/`, `.github/`, `CLAUDE.md`, `packages/factory-mcp/`, `.env` e `pnpm-lock.yaml`, qualquer push, o `gh`, force e encadeamento de comandos. A publicação refaz a checagem de caminhos, porque um teste que o agente roda poderia contornar o hook.
- O workflow `entrega`, sem modelo, liga PR e CI à issue: PR aberto vai para `verificacao`; CI verde vai para `aguarda-entrega`; CI vermelho volta para `implementacao` até a terceira falha, que vira `bloqueado`.
- O implementador segue as travas do ADR 0002: actions fixadas por SHA, checkout sem credencial guardada, só o segredo `CLAUDE_CODE_OAUTH_TOKEN` repassado, e leitura presa ao workspace e fora de `.git` (`.claude/implementador.settings.json` com o hook `leitura.mjs`). Os dois hooks têm `onFailure: block`.
- Os comandos que o agente roda saem sem credenciais no ambiente e num `/proc` isolado (`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`), então um teste ou uma dependência não leem o token da assinatura.
- O hook de comandos também bloqueia o que leria `.git` por fora do git (`--no-index`, caminhos em `.git`), `git config`, `git remote`, `git -c`, e `pnpm exec`, `dlx`, `create` e afins.
- `/agora` só vale em `implementacao`. Se a implementação falha, o job `falha` do orquestrador comenta na issue, que continua em `implementacao`; `/agora` tenta de novo, ou ela volta na próxima janela.
- A revisão por um Claude separado entra na entrega 4. Até lá, a revisão é só a do Pedro.

## Riscos que ficam
- O agente roda testes no runner próprio. Código malicioso, numa dependência por exemplo, pode deixar algo na home do usuário do runner para os próximos jobs. Esse runner não tem credencial de escrita nem a chave do app, e o token da assinatura sai do ambiente dos comandos. A saída completa é um runner efêmero, recriado a cada job.
- Uma dependência nova muda o `pnpm-lock.yaml`, que é protegido. Uma demanda que precise de dependência nova para na publicação e volta para o Pedro.

## Consequências
- Uma demanda aprovada de dia fica pronta para revisão na manhã seguinte.
- Quando os PRs da fábrica começarem a sair pelo app da fábrica, o bypass de admin da regra da main pode ser desligado.
