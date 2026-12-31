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
   - O workFolder do runner fica fora da pasta do runner, em `/home/gh-runner/fabrica-work`. O implementador roda os comandos isolados, e esse isolamento deixa `~/actions-runner` somente leitura: com o workspace em `~/actions-runner/_work`, o git e o build não conseguem gravar. Para mudar, pare o serviço (`sudo ./svc.sh stop`), troque `"workFolder"` no arquivo `.runner` da pasta do runner para `/home/gh-runner/fabrica-work` e suba o serviço de novo (`sudo ./svc.sh start`). Os workflows do implementador falham logo no início, com uma mensagem clara, se o workspace ainda estiver dentro de `~/actions-runner`.
   - O isolamento dos comandos do implementador precisa de três pacotes: `sudo dnf install -y bubblewrap socat acl`.
   - Se o host tem containerd (o Docker instala), o usuário do runner precisa ler e atravessar `/run/containerd`. O Claude Code esconde o `containerd.sock` dos comandos do agente e, com a correção da CVE-2026-87766 no bubblewrap, a montagem falha sem esse acesso: `bwrap: Can't mkdir parents for /run/containerd/containerd.sock: Permission denied`. A ACL vale só para a pasta: o socket continua só do root. Como `/run` é recriado a cada boot, um drop-in do `containerd.service` reaplica a ACL sempre que o serviço sobe:
     - rode `sudo systemctl edit containerd.service` e salve:

       ```ini
       [Service]
       ExecStartPost=-/usr/bin/setfacl -m u:gh-runner:rx /run/containerd
       ```

     - aplique agora, sem reiniciar o containerd: `sudo setfacl -m u:gh-runner:rx /run/containerd`;
     - confira com `getfacl /run/containerd`, que precisa mostrar `user:gh-runner:r-x`.
   - Não precisa instalar Node: o `setup-node` baixa o Node 26 para ARM64 em cada job, a partir do `.nvmrc`.
   - Não precisa abrir porta no firewall: o runner só faz conexões de saída para o GitHub.

7. **Testar a guarda de leitura.** Com o segredo do passo 5 criado, abra Actions → teste-leitura → Run workflow. O agente tenta ler um arquivo do repositório, um atalho para fora, um arquivo no temp do runner, um arquivo oculto na sua home, um arquivo dentro de `.git` e `/proc/version`. O passo "conferir" precisa ficar verde, com seis linhas `ok`. Se ele disser "teste inconclusivo", o agente não chegou a ler nem o arquivo de dentro; rode de novo antes de seguir. Esse teste gasta uma conversa curta da assinatura.

8. **App da fábrica para publicar o código.** O implementador só faz commit. Quem empurra a branch e abre o PR é um job sem modelo, com o token de um GitHub App só da fábrica. Assim o PR sai em nome do app, a sua aprovação conta e o CI dispara, e a opção "Allow GitHub Actions to create and approve pull requests" continua desligada.
   - Em github.com/settings/apps/new, crie o app. Nome: um que ainda não exista no GitHub, por exemplo `fabrica-wallauschek`. Homepage URL: o endereço do repositório. Webhook: desmarque "Active".
   - Permissões de repositório: Contents em "Read and write" e Pull requests em "Read and write". Metadata fica em leitura sozinha. Nenhuma outra.
   - Em "Where can this GitHub App be installed?", escolha "Only on this account" e crie.
   - Na página do app, anote o Client ID. Em "Private keys", gere uma chave: o navegador baixa um arquivo `.pem`.
   - Em "Install App", instale na sua conta escolhendo "Only select repositories" e só o `fabrica`.
   - No repositório, em Settings → Environments → New environment, crie `fabrica-publicar`. Em "Deployment branches and tags", escolha "Selected branches and tags" e só `main`. Não ponha revisor obrigatório, senão a fila da madrugada para esperando você.
   - Nesse ambiente, crie o segredo `FABRICA_APP_PRIVATE_KEY` com o conteúdo inteiro do `.pem`, e a variável `FABRICA_APP_CLIENT_ID` com o Client ID. Não crie esses dois como segredo ou variável do repositório: só o ambiente garante que a chave chega apenas ao job de publicação, num runner do GitHub, e nunca ao runner da VPS.
   - Apague o `.pem` do computador depois de salvar o segredo. Se perder, gere outra chave na página do app.

9. **Testar o implementador.** Abra Actions → teste-implementador → Run workflow. No runner da VPS e com a mesma configuração do implementador, o agente cria uma branch local, edita o `apps/landing/README.md`, roda build, lint e testes da landing e faz commit. Nada é publicado e nenhuma issue é tocada. O passo "conferir" precisa ficar verde. Se ele falhar, o log mostra cada ferramenta negada ou passo com erro. Rode de novo sempre que mudar `.claude/implementador.settings.json`, as listas de ferramentas do `implementador.yml` ou o runner, antes do próximo `/agora`. Esse teste também gasta uma conversa curta da assinatura.

10. **Ligar os agentes.** Depois dos passos 5 a 9, em Settings → Secrets and variables → Actions → Variables, crie a variável `FABRICA_AGENTES` com o valor `ligado`. Sem ela, o orquestrador só aplica `/aprovar`, `/agora` e o fechamento da issue: comentários comuns não trocam label e nenhum agente roda, então nada fica preso esperando um runner.

## Entrega 5

11. **Bot do Telegram.** Crie o bot com o @BotFather e guarde o token como credencial no n8n.
