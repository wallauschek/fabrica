# Passos que só o Pedro faz

Estes passos mexem em segredos e na segurança da conta, por isso ficam com você.

## Entrega 1

0. **Criar o repositório.** Em github.com/new, nome `fabrica`, sem README, sem .gitignore e sem licença (o primeiro commit vem da fábrica). Público libera as proteções da `main` e o revisor obrigatório do ambiente de produção no plano gratuito; no plano gratuito, privado deixa essas duas travas sem efeito.
1. **Dar acesso ao app do Claude.** Em github.com/settings/installations, abra o app Claude e inclua o repositório `fabrica`.
2. **Proteger a `main`** (Settings → Rules → Rulesets → New branch ruleset):
   - alvo: branch padrão;
   - exigir pull request com 1 aprovação e revisão de code owners;
   - bloquear force push e exclusão.
   Em repositório privado, isso exige GitHub Pro ou superior.
3. **Ambiente de produção** (Settings → Environments → New environment `production`): você como revisor obrigatório. Em repositório privado, revisor obrigatório só existe no GitHub Enterprise.
4. **Permissões do Actions** (Settings → Actions → General): "Read repository contents" como padrão, "Allow GitHub Actions to create and approve pull requests" desligado e, se o repositório for público, "Require approval for all external contributors" em pull requests de forks. Os jobs que usam o runner próprio só disparam por eventos da sua conta, nunca por PR de fork.

## Entrega 2

5. **Token do Claude Code.** No WSL, rode `claude setup-token`. Em Settings → Secrets and variables → Actions, crie o segredo `CLAUDE_CODE_OAUTH_TOKEN` com o valor gerado. Nunca cole esse token em chat ou issue.
6. **Runner próprio na VPS da Oracle Cloud.** Ele já está registrado: Oracle Linux, ARM64, rótulo `fabrica`. Confira estes pontos na VPS:
   - O runner roda num usuário Linux só dele, sem `sudo`, sem acesso ao Coolify e sem nenhum segredo no ambiente (nada de token em `~/.bashrc`, `~/.profile` ou arquivos `.env` na home). A guarda de leitura dos agentes nega tudo fora do workspace do job, inclusive o resto da home, mas o mais seguro é não ter nada ali para vazar.
   - O pacote é o `actions-runner-linux-arm64`. No Oracle Linux, as dependências do runner se instalam com `sudo ./bin/installdependencies.sh` (ele usa o `dnf`), e o git com `sudo dnf install -y git`. Com o git instalado, o checkout usa git em vez de baixar um zip pela API.
   - A versão do runner precisa ser a 2.327.1 ou mais nova, porque as actions desta versão rodam em Node 24. A atualização automática do runner vem ligada; confira em Settings → Actions → Runners.
   - O runner roda como serviço desse usuário: `sudo ./svc.sh install <usuario-do-runner>`, depois `sudo ./svc.sh start` e `sudo ./svc.sh status`.
   - Se o serviço não subir com o SELinux ativo (`getenforce` mostra `Enforcing`) e `sudo journalctl -u 'actions.runner.*'` mostrar "Permission denied" no `runsvc.sh`, a correção costuma ser `sudo chcon -t bin_t ./runsvc.sh` dentro da pasta do runner, seguida de `sudo ./svc.sh start`.
   - Não precisa instalar Node: o `setup-node` baixa o Node 26 para ARM64 em cada job, a partir do `.nvmrc`.
   - Não precisa abrir porta no firewall: o runner só faz conexões de saída para o GitHub.

7. **Testar a guarda de leitura.** Com o segredo do passo 5 criado, abra Actions → teste-leitura → Run workflow. O agente tenta ler um arquivo do repositório, um atalho para fora, um arquivo no temp do runner, um arquivo oculto na sua home, um arquivo dentro de `.git` e `/proc/version`. O passo "conferir" precisa ficar verde, com seis linhas `ok`. Se ele disser "teste inconclusivo", o agente não chegou a ler nem o arquivo de dentro; rode de novo antes de seguir. Esse teste gasta uma conversa curta da assinatura.

8. **Ligar os agentes.** Depois dos passos 5 a 7, em Settings → Secrets and variables → Actions → Variables, crie a variável `FABRICA_AGENTES` com o valor `ligado`. Sem ela, o orquestrador só aplica `/aprovar`, `/agora` e o fechamento da issue: comentários comuns não trocam label e nenhum agente roda, então nada fica preso esperando um runner.

## Entrega 5

9. **Bot do Telegram.** Crie o bot com o @BotFather e guarde o token como credencial no n8n.
