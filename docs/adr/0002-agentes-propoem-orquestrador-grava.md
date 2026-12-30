# ADR 0002: agentes propõem, o orquestrador grava

Data: 2026-12-30. Status: aceita.

## Contexto
Os agentes leem texto de issues e comentários, que pode tentar mandar neles. Um agente com permissão de escrita no GitHub seria o caminho mais curto para um estrago.

## Decisão
- O job `executar` roda o agente com permissão só de leitura (`contents: read`, `issues: read`) e ferramentas `Read`, `Glob`, `Grep` e as duas do MCP da fábrica. Bash, edição, escrita e web ficam bloqueados.
- O MCP da fábrica não fala com o GitHub: `ler_demanda` lê um arquivo montado antes, e `devolver_saida` valida a saída contra o contrato da etapa e grava um arquivo local.
- A saída é validada de novo pelo `factory-validar` e vira artefato da execução, que serve de trilha de auditoria.
- O job `aplicar`, sem modelo, é o único que comenta e troca labels.
- A entrada do agente só leva comentários do dono do repositório e saídas embutidas pelo `github-actions[bot]`.
- Os agentes só rodam com a variável `FABRICA_AGENTES=ligado`.

## Consequências
- Trocar um agente, ou o modelo dele, não muda quem tem permissão de escrita.
- A leitura da Basic Memory em modo somente leitura entra quando o acesso do MCP dela for configurado como segredo.
