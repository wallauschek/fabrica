import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliar as avaliarCom } from './guarda.mjs';

const env = { FABRICA_ETAPA: 'implementacao' };
const avaliar = (e, r) => avaliarCom(e, r, env);

const raiz = '/w/fabrica';
const edit = (p) => ({ tool_name: 'Edit', tool_input: { file_path: p } });
const bash = (c) => ({ tool_name: 'Bash', tool_input: { command: c } });

test('código de app pode ser editado', () => assert.equal(avaliar(edit('/w/fabrica/apps/landing/src/page.tsx'), raiz), null));
test('workflows são protegidos', () => assert.match(avaliar(edit('/w/fabrica/.github/workflows/ci.yml'), raiz), /Pedro/));
test('agentes e hooks são protegidos', () => assert.match(avaliar(edit('.claude/hooks/guarda.mjs'), raiz), /Pedro/));
test('CLAUDE.md e MCP da fábrica são protegidos', () => {
  assert.ok(avaliar(edit('/w/fabrica/CLAUDE.md'), raiz));
  assert.ok(avaliar(edit('/w/fabrica/packages/factory-mcp/src/server.ts'), raiz));
});
test('.env é protegido em qualquer pasta', () => assert.ok(avaliar(edit('/w/fabrica/apps/x/.env.local'), raiz)));
test('fora do repositório é bloqueado', () => assert.ok(avaliar(edit('/etc/passwd'), raiz)));
test('push nenhum: nem para a branch da demanda', () => assert.ok(avaliar(bash('git push -u origin fabrica/issue-7'), raiz)));
test('push para a main é bloqueado', () => assert.ok(avaliar(bash('git push origin main'), raiz)));
test('force push é bloqueado', () => assert.ok(avaliar(bash('git push --force origin fabrica/issue-7'), raiz)));
test('encadeamento é bloqueado', () => assert.ok(avaliar(bash('pnpm test && echo x > .github/a'), raiz)));
test('gh é bloqueado', () => {
  assert.ok(avaliar(bash('gh pr merge 3'), raiz));
  assert.ok(avaliar(bash('gh pr create'), raiz));
});
test('comandos de teste passam', () => assert.equal(avaliar(bash('pnpm turbo run test'), raiz), null));

test('fora de um agente da fábrica o hook não interfere', () => {
  assert.equal(avaliarCom(edit('/w/fabrica/.github/workflows/ci.yml'), raiz, {}), null);
});

// Endurecimento depois da revisão do PR #2: .git guarda o token do push.
test('git diff --no-index em .git é bloqueado', () => assert.ok(avaliar(bash('git diff --no-index .git/config README.md'), raiz)));
test('git log não pode apontar para .git', () => assert.ok(avaliar(bash('git log -- .git/config'), raiz)));
test('git config e remote são bloqueados', () => {
  assert.ok(avaliar(bash('git config --get remote.origin.url'), raiz));
  assert.ok(avaliar(bash('git remote -v'), raiz));
  assert.ok(avaliar(bash('git -c core.pager=cat log'), raiz));
});
test('pnpm exec e dlx são bloqueados', () => {
  assert.ok(avaliar(bash('pnpm exec node -e 1'), raiz));
  assert.ok(avaliar(bash('pnpm dlx cowsay'), raiz));
});
test('git status e diff comuns passam', () => {
  assert.equal(avaliar(bash('git status'), raiz), null);
  assert.equal(avaliar(bash('git diff apps/landing/src/page.tsx'), raiz), null);
  assert.equal(avaliar(bash('git add apps/landing'), raiz), null);
});

// O commit do implementador: uma linha, um -m só. A assinatura padrão do Claude Code tem < e >.
test('commit simples passa', () => {
  assert.equal(avaliar(bash('git commit -m "Test the implementer permissions"'), raiz), null);
});
test('commit com Co-Authored-By é bloqueado, em heredoc e em um segundo -m', () => {
  const assunto = 'Test the implementer permissions';
  const assinatura = 'Co-Authored-By: Claude <noreply@anthropic.com>';
  const heredoc = `git commit -m "$(cat <<'EOF'\n${assunto}\n\n${assinatura}\nEOF\n)"`;
  const segundoM = `git commit -m "${assunto}" -m "${assinatura}"`;
  for (const c of [heredoc, segundoM]) assert.match(avaliar(bash(c), raiz), /não são permitidos/, c);
});

// Pendência 3 do PR #4: configuração do Claude Code e do pnpm, em qualquer pasta.
test('configuração do Claude Code e do pnpm é protegida em qualquer pasta', () => {
  for (const p of ['.mcp.json', 'apps/landing/.mcp.json', '.npmrc', 'apps/landing/.npmrc', 'pnpm-workspace.yaml', 'apps/landing/CLAUDE.md', 'CLAUDE.local.md', 'apps/landing/CLAUDE.local.md', 'apps/landing/.claude/settings.json', 'apps/landing/.CLAUDE/agents/a.md']) {
    assert.match(avaliar(edit(`/w/fabrica/${p}`), raiz), /Pedro/, p);
  }
});
test('nomes parecidos continuam liberados', () => {
  for (const p of ['apps/landing/claude-notes.md', 'apps/landing/src/npmrc.ts', 'docs/CLAUDE-guia.md']) {
    assert.equal(avaliar(edit(`/w/fabrica/${p}`), raiz), null, p);
  }
});
