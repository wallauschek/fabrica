# ADR 0003: implementação na madrugada e publicação sem modelo

Data: 2026-12-30. Status: aceita, revista no mesmo dia: o push saiu do agente.

## Contexto
O plano do Pedro é dividido com o uso pessoal dele, e o trabalho pesado fica para a madrugada. Os PRs abertos com o acesso do Pedro não podem ser aprovados por ele mesmo, então só passariam pelo bypass da regra da main.

## Decisão
- `/aprovar` coloca a issue em `implementacao`, na fila. O workflow `noturno` roda às 23h, 1h, 3h e 5h de São Paulo e pega uma demanda por vez, a mais antiga.
- `/agora` do Pedro numa issue em `implementacao` dispara o implementador na hora.
- O implementador roda em dois jobs. No `executar`, no runner próprio, o agente só faz commit: a ação do Claude Code recebe o `GITHUB_TOKEN` do job, só de leitura, e ele não tem `git push` nem `gh`. A branch sai do job como um pacote do git (`git bundle`).
- Antes de subir o pacote como artefato, que num repositório público qualquer pessoa logada baixa, o `executar` roda a mesma conferência e gera o pacote com um commit único da árvore conferida, sem o histórico do agente. É uma primeira barreira, porque esse runner é o do agente. O artefato fica guardado 1 dia e o `publicar` o apaga no fim, passe a publicação ou não. O `publicar` recusa um pacote que não seja um commit único em cima da branch publicada.
- O `publicar`, sem modelo, roda num runner do GitHub. Ele faz o checkout da main, roda `.github/scripts/publicar.cjs` da main contra o pacote e não executa nada que veio do agente. Esta é a conferência que vale.
- A conferência olha a árvore final da branch contra duas bases, `merge-base(main, topo)` e `merge-base(main, parent)`, com `git diff-tree -z`, para que caminhos com acento ou caracteres especiais saiam como são. A segunda é a base do PR: sem ela, um agente que parte de uma main velha, numa branch já publicada sobre uma main nova, faria o PR reverter arquivos protegidos. Recusa a branch se ela mexe nos caminhos que o hook protege (`.github/` e `packages/factory-mcp/`, e em qualquer pasta `.claude/`, `CLAUDE.md`, `CLAUDE.local.md`, `.mcp.json`, `.npmrc`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` e `.env`, sem diferenciar maiúsculas), se tem atalho ou submódulo, se um nome de arquivo tem cara de credencial, ou se o conteúdo inteiro de qualquer arquivo novo ou alterado, texto ou binário, tem cara de credencial.
- O que sai é um commit único, criado pela fábrica a partir dessa árvore, com o app como autor e uma mensagem fixa. Os commits do agente, com mensagens, autores e arquivos que entraram e saíram no meio do caminho, não são publicados. Na volta de um CI vermelho, o commit novo vem em cima do que a fábrica já publicou, então o push nunca precisa de force.
- Nenhum texto do agente vira output de step. Os outputs são só SHAs e contagens, conferidos antes de gravar e escritos com delimitador aleatório. O push leva o SHA do commit da fábrica. O título e o corpo do PR saem só da issue e da spec.
- A identidade do `publicar` é um GitHub App só da fábrica, instalado só no `fabrica`, com `contents: write` e `pull-requests: write`. O token sai do `actions/create-github-app-token`. Como o PR é do app, a aprovação do Pedro conta e o CI dispara. A opção "Allow GitHub Actions to create and approve pull requests" continua desligada.
- A chave do app é segredo do ambiente `fabrica-publicar`, liberado só para a main. Só o job `publicar` usa esse ambiente, então a chave nunca chega ao runner próprio nem ao job do agente.
- Na volta de um CI vermelho, o agente não tem `gh`: o job que monta a entrada põe nela o job, os passos e o fim do log da falha, como dado.
- Um hook `PreToolUse` bloqueia escrita nos mesmos caminhos protegidos, qualquer push, o `gh`, force e encadeamento de comandos. A publicação refaz a checagem de caminhos, porque um teste que o agente roda poderia contornar o hook.
- O workflow `entrega`, sem modelo, liga PR e CI à issue: PR aberto vai para `verificacao`; CI verde vai para `aguarda-entrega`; CI vermelho volta para `implementacao` até a terceira falha, que vira `bloqueado`.
- O implementador segue as travas do ADR 0002: actions fixadas por SHA, checkout sem credencial guardada, só o segredo `CLAUDE_CODE_OAUTH_TOKEN` repassado, e leitura presa ao workspace e fora de `.git` (`.claude/implementador.settings.json` com o hook `leitura.mjs`). Os dois hooks têm `onFailure: block`.
- Os comandos que o agente roda saem sem credenciais no ambiente e num `/proc` isolado (`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`), então um teste ou uma dependência não leem o token da assinatura.
- Com `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`, o Claude Code 2.1.345 roda os comandos do agente isolados com `bubblewrap`, com as regras de leitura e escrita do sandbox. Isso foi reproduzido no teste-implementador (execução 52951170523), mesmo sem `sandbox.enabled` nas settings. Três coisas mudam por causa disso:
  - Um deny `Read(...)` nas settings vira `denyRead` para esses comandos. Por isso o implementador não tem mais `Read(./.git/**)`: ele escondia o `.git` do próprio git ("not a git repository"). O hook `leitura.mjs` continua bloqueando `.git` no Read, no Glob e no Grep. Os agentes de leitura não usam Bash e ficam com a regra.
  - `~/actions-runner` fica somente leitura para os comandos. Por isso o workFolder do runner fica fora dele, em `~/fabrica-work`. Os dois workflows do implementador falham antes do agente se o workspace estiver dentro de `~/actions-runner`.
  - `blockReadsOutsideWorkingDirectories` esconde `/home` dos comandos, e o pnpm (`~/setup-pnpm`, onde o `pnpm/action-setup` instala) e o Node (`~/fabrica-work/_tool`, o cache do `setup-node`) ficam lá. O `sandbox.filesystem.allowRead` reabre só esses dois. Ele vale porque a action grava as settings no `~/.claude/settings.json` do runner, o escopo do usuário: vindo das settings do repositório, o `allowRead` não conta.
  - `sandbox.network.allowedDomains` deixa só as fontes do Google que o `next/font/google` baixa no build.
- A action separa `claude_args` como um shell. As listas `--allowedTools` e `--disallowedTools` vão sempre entre aspas duplas, senão uma regra com espaço, como `Bash(git status:*)`, chega quebrada e deixa de valer (foi o que derrubou a issue 7). O teste `claude-args` refaz a separação da action, com o mesmo `shell-quote` 1.9.0, em todos os workflows.
- O agente não pode rodar `git config`, então o job dá a ele uma identidade de commit fixa pelo ambiente. A publicação refaz o commit com a identidade do app.
- A coautoria automática do Claude Code fica desligada no implementador (`attribution` vazio em `.claude/implementador.settings.json`). Por padrão, ele pede ao agente que termine o commit com `Co-Authored-By: ... <noreply@anthropic.com>`, e a guarda bloqueia qualquer comando com `<` ou `>`. A guarda continua igual, e o commit publicado não muda, porque a fábrica o refaz.
- Quando o agente termina sem a branch, o log mostra o que foi negado, pelas regras ou pela guarda: o nome da ferramenta e o começo do comando ou o caminho, nunca o conteúdo. O workflow manual `teste-implementador` roda a mesma configuração no runner próprio e falha se algo for negado.
- O hook de comandos também bloqueia o que leria `.git` por fora do git (`--no-index`, caminhos em `.git`), `git config`, `git remote`, `git -c`, e `pnpm exec`, `dlx`, `create` e afins.
- `/agora` só vale em `implementacao`. Quando a implementação não termina, no agente ou na publicação, o `noturno` ou o orquestrador comentam na issue e contam a falha. Até a segunda, a issue continua em `implementacao` e volta na próxima janela, ou com `/agora`. Na terceira, ela vai para `bloqueado`, para não travar a fila da madrugada.
- A revisão por um Claude separado entra na entrega 4. Até lá, a revisão é só a do Pedro.

## Riscos que ficam
- O agente roda testes no runner próprio. Código malicioso, numa dependência por exemplo, pode deixar algo na home do usuário do runner para os próximos jobs. Esse runner não tem credencial de escrita nem a chave do app, e o token da assinatura sai do ambiente dos comandos. A saída completa é um runner efêmero, recriado a cada job.
- Uma dependência nova muda o `pnpm-lock.yaml`, que é protegido. Uma demanda que precise de dependência nova para na publicação; a dependência entra antes, num PR do Pedro (ver `docs/dependencias.md`, no PR da base da landing).

## Consequências
- Uma demanda aprovada de dia fica pronta para revisão na manhã seguinte.
- Quando os PRs da fábrica começarem a sair pelo app da fábrica, o bypass de admin da regra da main pode ser desligado.
