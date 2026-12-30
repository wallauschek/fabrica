# ADR 0002: agentes propõem, o orquestrador grava

Data: 2026-12-30. Status: aceita, revista no mesmo dia depois da revisão do PR #2.

## Contexto
Os agentes leem texto de issues e comentários, que pode tentar mandar neles. Um agente com permissão de escrita no GitHub seria o caminho mais curto para um estrago.

## Decisão
- O job `executar` roda o agente com permissão só de leitura (`contents: read`, `issues: read`) e ferramentas `Read`, `Glob`, `Grep` e as duas do MCP da fábrica. Bash, edição, escrita e web ficam bloqueados.
- A leitura fica presa ao workspace do job, fora de `.git`, em duas camadas: as regras do Claude Code em `.claude/agentes-leitura.settings.json` (`blockReadsOutsideWorkingDirectories` e `deny` para `.git`, `/proc`, `/sys` e os arquivos ocultos da home) e o hook `.claude/hooks/leitura.mjs`, que resolve atalhos e nega qualquer caminho de `Read`, `Glob` e `Grep` fora do workspace. O hook tem `onFailure: block`: se ele quebrar, a leitura é negada. A regra `Read(~/**)` não entra porque o workspace do runner fica dentro da home e ela negaria o próprio repositório. O workflow manual `teste-leitura` confere tudo isso no runner.
- O checkout não guarda credencial (`persist-credentials: false`) e o workflow do agente recebe só o segredo `CLAUDE_CODE_OAUTH_TOKEN`, declarado no `workflow_call`.
- Toda action de terceiros é fixada por SHA completo, com a versão em comentário.
- O MCP da fábrica não fala com o GitHub: `ler_demanda` lê um arquivo montado antes, e `devolver_saida` valida a saída contra o contrato da etapa e grava um arquivo local.
- A saída é validada de novo pelo `factory-validar` e vira artefato da execução, que serve de trilha de auditoria.
- O job `aplicar`, sem modelo, é o único que comenta e troca labels. Ele lê as labels atuais na API e grava o resultado numa chamada só (`setLabels`), para a issue nunca ficar com dois estados.
- A entrada do agente só leva comentários do dono do repositório e saídas embutidas pelo `github-actions[bot]`. Os comentários vêm em ordem, com posição e data, separados em antes e depois da última saída da etapa.
- A saída embutida só vale quando é a última linha de um comentário do bot. Texto do agente que vai em bloco de código (Gherkin, Mermaid) tem todo `<!--` quebrado por um espaço de largura zero, então nenhum campo forma um marcador, e as setas `-->` do Mermaid ficam como estão.
- Os agentes só rodam com a variável `FABRICA_AGENTES=ligado`. Desligada, comentário comum não troca label; só `/aprovar`, `/agora` e o fechamento da issue têm efeito.
- Se um agente falha, a issue fica onde um comentário tenta de novo: `triagem`, `spec` ou `aguarda-spec` (em `spec`, um comentário comum roda o especificador de novo). O job `falha` comenta na issue com o link da execução.

## Fila do concurrency
O orquestrador usa um grupo de concurrency por issue, sem cancelar o que está rodando. O GitHub guarda só um run pendente por grupo: se dois eventos chegam enquanto um roda, o mais antigo dos dois é cancelado sem rodar. Avaliamos três caminhos:
- Tirar o concurrency: dois runs decidiriam ao mesmo tempo sobre a mesma issue, que é o que deixava `spec` e `aguarda-spec` juntas.
- Concurrency por job (decisão rápida separada do agente): os comandos deixariam de esperar o agente, mas aparecem outras corridas, como um `/aprovar` decidido enquanto a spec ainda está sendo refeita.
- Manter o grupo por issue e tornar a perda visível. Foi o escolhido.

Como funciona: o estado busca as labels atuais na API, e cada comentário do Pedro que ele avalia ganha a reação 👀 do bot. A cada evento, o estado procura comentários do Pedro anteriores sem reação do bot, até o último que tem. Um comentário comum perdido não faz falta, porque o agente lê todos os comentários da issue. Um comando perdido ganha a reação 😕 e um aviso pedindo para repetir. Um `/aprovar` com qualquer comentário perdido antes dele não aprova: o aviso pede para repetir o ajuste ou o `/aprovar`, porque aprovar ali poderia ignorar um ajuste que o Pedro escreveu.

Limite conhecido: numa issue criada antes desta versão, os comentários antigos não têm reação, então o primeiro comentário do Pedro depois da atualização pode gerar um aviso falso de comando perdido, ou fazer um `/aprovar` precisar ser repetido. Isso acontece no máximo uma vez por issue, porque o aviso marca esses comentários com reação.

## Consequências
- Trocar um agente, ou o modelo dele, não muda quem tem permissão de escrita.
- A leitura da Basic Memory em modo somente leitura entra quando o acesso do MCP dela for configurado como segredo.
