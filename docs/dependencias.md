# Como entra uma dependência nova

O `pnpm-lock.yaml` é um dos arquivos que só o Pedro altera. A partir da entrega 3, o hook bloqueia o implementador de mexer nele, e a publicação recusa qualquer branch da fábrica que o mude. Uma dependência nova é código de terceiros que vai rodar no runner e no site, então ela passa pela revisão do Pedro antes de qualquer demanda usar.

## Quando a demanda precisa de uma

1. **Na spec.** Se a demanda precisa de um pacote que o repositório ainda não tem, o especificador põe isso em `riscos`, com o nome do pacote e o motivo. Você decide antes de aprovar: aceitar a dependência, trocar por algo que já está no repositório ou mudar a spec.
2. **No PR da dependência.** Quem adiciona é você, ou uma sessão trabalhando com você, num PR à parte, antes do `/aprovar`:
   - no WSL, com o Node do `.nvmrc`, rode `pnpm --filter <app-ou-pacote> add <pacote>@<versão>` (ou `add -D` para ferramenta de desenvolvimento);
   - o PR leva o `package.json` e o `pnpm-lock.yaml` juntos, e nada mais;
   - no diff do lockfile, confira os pacotes que entraram junto, a licença, e se algum roda script na instalação.
3. **Depois do merge**, aprove a spec. O implementador já encontra a dependência no lockfile e só usa.

## Quando a implementação descobre que falta

O implementador não consegue instalar nada, porque mudaria o lockfile. Se ele mexer no `package.json` mesmo assim, o CI falha no `pnpm install --frozen-lockfile`. Se ele mudar o lockfile, a publicação recusa a branch. Nos dois casos a falha conta como uma das três antes do `bloqueado`. A saída é a mesma do passo 2: abrir o PR da dependência, fazer o merge e comentar `/agora` na issue.

## O que vale para escolher

- Prefira o que o repositório já usa.
- Pacote mantido, com licença compatível com uso comercial (MIT, Apache 2.0, BSD, ISC).
- Sem script de instalação, a não ser que ele seja o motivo do pacote, como um binário nativo.
- Versão com `^` no `package.json`; o lockfile fixa a versão exata.

O PR que criou a base da landing do piloto (`apps/landing`) segue este caminho: ele traz as dependências do app e o lockfile para revisão, antes da primeira demanda.
