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
6. **Runner próprio na VPS da Oracle Cloud.** Em Settings → Actions → Runners → New self-hosted runner, siga os comandos num usuário Linux só para isso, sem acesso ao Coolify nem a outros segredos. Use o rótulo `fabrica`.

7. **Ligar os agentes.** Depois dos passos 5 e 6, em Settings → Secrets and variables → Actions → Variables, crie a variável `FABRICA_AGENTES` com o valor `ligado`. Sem ela, o orquestrador só move labels e nenhum agente roda, então nada fica preso esperando um runner que ainda não existe.

## Entrega 5

8. **Bot do Telegram.** Crie o bot com o @BotFather e guarde o token como credencial no n8n.
