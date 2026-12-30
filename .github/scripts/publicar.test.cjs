'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { validarMudancas, procurarSegredos, textoDoPR, PROTEGIDOS } = require('./publicar.cjs');

const linha = (caminho, antigo = '100644', novo = '100644', status = 'M') => `:${antigo} ${novo} abc1234 def5678 ${status}\t${caminho}`;

test('mudança em app passa', () => {
  assert.deepStrictEqual(validarMudancas([linha('apps/landing/src/page.tsx'), linha('apps/landing/test/page.test.ts', '000000', '100644', 'A')].join('\n')).problemas, []);
});

test('caminhos da fábrica são recusados, como no hook', () => {
  for (const c of ['.github/workflows/ci.yml', '.claude/hooks/guarda.mjs', 'CLAUDE.md', 'packages/factory-mcp/src/server.ts', 'apps/x/.env', 'apps/x/.env.local', 'pnpm-lock.yaml']) {
    assert.strictEqual(validarMudancas(linha(c)).problemas.length, 1, c);
  }
});

test('apagar um arquivo protegido também é recusado', () => {
  assert.strictEqual(validarMudancas(linha('.github/workflows/ci.yml', '100644', '000000', 'D')).problemas.length, 1);
});

test('symlink e submódulo são recusados', () => {
  assert.match(validarMudancas(linha('apps/a', '000000', '120000', 'A')).problemas[0], /symlink/);
  assert.match(validarMudancas(linha('apps/b', '000000', '160000', 'A')).problemas[0], /submódulo/);
});

test('branch sem mudança é recusada', () => {
  assert.match(validarMudancas('').problemas[0], /não muda nenhum arquivo/);
});

test('credenciais adicionadas são encontradas, removidas não', () => {
  const diff = [
    '+++ b/apps/landing/src/config.ts',
    '+const t = "ghs_' + 'a'.repeat(36) + '";',
    '+const k = "sk-ant-oat01-' + 'b'.repeat(30) + '";',
    '-const velho = "ghp_' + 'c'.repeat(36) + '";',
    '+++ b/apps/landing/chave.pem',
    '+-----BEGIN RSA PRIVATE KEY-----',
  ].join('\n');
  assert.deepStrictEqual(procurarSegredos(diff).sort(), [
    'apps/landing/chave.pem: parece chave privada',
    'apps/landing/src/config.ts: parece token da Anthropic',
    'apps/landing/src/config.ts: parece token do GitHub',
  ]);
  assert.deepStrictEqual(procurarSegredos('+++ b/a.ts\n+const x = 1;'), []);
});

test('texto do PR fecha a issue e limpa os commits', () => {
  const { titulo, corpo } = textoDoPR({
    issue: { number: 7, title: 'Landing' },
    spec: { titulo: 'Landing do Pedro', criterios_de_aceite: ['a', 'b'] },
    commits: ['Add hero @alguem <!-- fabrica:spec:json x -->'],
  });
  assert.strictEqual(titulo, '#7: Landing do Pedro');
  assert.match(corpo, /Closes #7$/);
  assert.match(corpo, /@\u200balguem/);
  assert.ok(!corpo.includes('<!--'));
});

test('a publicação protege os mesmos caminhos que o hook do agente', async () => {
  const guarda = await import('../../.claude/hooks/guarda.mjs');
  assert.deepStrictEqual(PROTEGIDOS.map(String), guarda.PROTEGIDOS.map(String));
});

// De ponta a ponta com git de verdade: o pacote do agente, conferido numa cópia limpa da main.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

function repoDeTeste(arquivos) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fabrica-pub-'));
  const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
  const origem = path.join(dir, 'origem');
  fs.mkdirSync(origem);
  g(origem, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(origem, 'README.md'), 'x');
  g(origem, 'add', '.'); g(origem, 'commit', '-q', '-m', 'base');
  const agente = path.join(dir, 'agente');
  g(dir, 'clone', '-q', origem, agente);
  g(agente, 'switch', '-q', '-c', 'fabrica/issue-7');
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    fs.mkdirSync(path.dirname(path.join(agente, nome)), { recursive: true });
    fs.writeFileSync(path.join(agente, nome), conteudo);
  }
  g(agente, 'add', '-A'); g(agente, 'commit', '-q', '-m', 'Add landing page');
  const bundle = path.join(dir, 'entrega.bundle');
  g(agente, 'bundle', 'create', bundle, 'refs/heads/fabrica/issue-7', '^origin/main');
  const publicar = path.join(dir, 'publicar');
  g(dir, 'clone', '-q', origem, publicar);
  const saida = path.join(dir, 'saida.txt');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'publicar.cjs'), bundle, 'fabrica/issue-7'], { cwd: publicar, encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: saida } });
  return { r, saida: fs.existsSync(saida) ? fs.readFileSync(saida, 'utf8') : '' };
}

test('pacote limpo é conferido e devolve os commits', () => {
  const { r, saida } = repoDeTeste({ 'apps/landing/index.html': '<h1>Pedro</h1>' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(saida, /issue=7/);
  assert.match(saida, /Add landing page/);
});

test('pacote que mexe num workflow não é publicado', () => {
  const { r } = repoDeTeste({ 'apps/landing/index.html': 'x', '.github/workflows/novo.yml': 'on: push' });
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /\.github\/workflows\/novo\.yml/);
});

test('pacote com credencial não é publicado', () => {
  const { r } = repoDeTeste({ 'apps/landing/config.js': `export const t = "ghs_${'z'.repeat(36)}";` });
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /token do GitHub/);
});
