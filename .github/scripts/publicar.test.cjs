'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { lerRawZ, conferirArvore, textoDoPR, escreverOutputs, PROTEGIDOS } = require('./publicar.cjs');

const tok = (prefixo) => `${prefixo}${'a1B2'.repeat(10)}`;

test('lerRawZ lê caminhos com acento como estão', () => {
  const raw = ':000000 100644 0000000 587be6b A\0.claude/agents/ação.md\0:100644 100644 1111111 2222222 M\0apps/x.ts\0';
  assert.deepStrictEqual(lerRawZ(raw).map((e) => e.caminho), ['.claude/agents/ação.md', 'apps/x.ts']);
});

test('conferirArvore recusa caminho protegido, modo estranho e credencial no nome', () => {
  const vazio = () => Buffer.from('');
  const e = (caminho, novo = '100644') => ({ antigo: '000000', novo, shaNovo: 'b', status: 'A', caminho });
  assert.strictEqual(conferirArvore([e('apps/landing/index.html')], vazio).length, 0);
  assert.match(conferirArvore([e('.github/workflows/é.yml')], vazio)[0], /fábrica/);
  assert.match(conferirArvore([e('apps/a', '120000')], vazio)[0], /symlink/);
  assert.match(conferirArvore([e(`apps/${tok('ghp_')}.txt`)], vazio)[0], /nome de arquivo parece token do GitHub/);
  assert.match(conferirArvore([], vazio)[0], /não muda nenhum arquivo/);
});

test('texto do PR não leva texto do agente e fecha a issue', () => {
  const { titulo, corpo } = textoDoPR({ issue: { number: 7, title: 'Landing' }, spec: { titulo: 'Landing @x', criterios_de_aceite: ['a'] }, arquivos: 3 });
  assert.strictEqual(titulo, '#7: Landing @\u200bx');
  assert.match(corpo, /Arquivos alterados:\*\* 3/);
  assert.match(corpo, /Closes #7$/);
});

test('outputs só aceitam SHA ou número, com delimitador aleatório', () => {
  const t = escreverOutputs(null, { tree: 'a'.repeat(40), arquivos: 2 });
  assert.match(t, /^tree<<FIM_[0-9a-f]{32}\na{40}\nFIM_[0-9a-f]{32}\narquivos<<FIM_[0-9a-f]{32}\n2\nFIM_[0-9a-f]{32}\n$/);
  assert.throws(() => escreverOutputs(null, { ref: 'refs/fabrica/entrega~3' }), /não é SHA/);
  assert.throws(() => escreverOutputs(null, { tree: 'a'.repeat(40) + '\nref=x' }), /não é SHA/);
});

test('a publicação protege os mesmos caminhos que o hook do agente', async () => {
  const guarda = await import('../../.claude/hooks/guarda.mjs');
  assert.deepStrictEqual(PROTEGIDOS.map(String), guarda.PROTEGIDOS.map(String));
});

// De ponta a ponta com git de verdade: o agente faz commits num clone, empacota a branch,
// e a publicação confere o pacote numa cópia limpa da main, como no workflow.
const ID = { GIT_AUTHOR_NAME: 'agente', GIT_AUTHOR_EMAIL: 'agente@exemplo.invalid', GIT_COMMITTER_NAME: 'agente', GIT_COMMITTER_EMAIL: 'agente@exemplo.invalid' };
const FABRICA = { GIT_AUTHOR_NAME: 'fabrica[bot]', GIT_AUTHOR_EMAIL: 'fabrica@exemplo.invalid', GIT_COMMITTER_NAME: 'fabrica[bot]', GIT_COMMITTER_EMAIL: 'fabrica@exemplo.invalid' };

function g(cwd, args, env = ID) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
}

function escrever(dir, arquivos) {
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const p = path.join(dir, nome);
    if (conteudo === null) { fs.rmSync(p); continue; }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, conteudo);
  }
}

const SCRIPT = path.join(__dirname, 'publicar.cjs');
const node = (cwd, args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });

// Monta o cenário com git de verdade e roda as duas pontas, como no workflow:
// o agente faz commits num clone; o executar empacota (via 'empacotar') ou um runner adulterado
// manda o que quiser (via 'direto': um commit único sem conferência, ou 'historico': a branch inteira);
// o publicar confere o pacote numa cópia limpa da origem e cria o commit da fábrica.
// commits: [{ arquivos: { caminho: conteúdo (string ou Buffer) ou null para apagar }, mensagem }]
// opcoes.antes({ origem, g }) prepara a origem; opcoes.partida é o commit de onde o agente parte.
function publicar(commits, { via = 'empacotar', antes, partida } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fabrica-pub-'));
  const origem = path.join(dir, 'origem');
  fs.mkdirSync(origem);
  g(origem, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(origem, 'README.md'), 'x');
  g(origem, ['add', '.']); g(origem, ['commit', '-q', '-m', 'base']);
  const ctx = { origem, g };
  if (antes) antes(ctx);
  const agente = path.join(dir, 'agente');
  g(dir, ['clone', '-q', '--no-single-branch', origem, agente]);
  g(agente, ['switch', '-q', '-c', 'fabrica/issue-7', partida ? partida(ctx) : 'origin/main']);
  for (const c of commits) {
    escrever(agente, c.arquivos);
    g(agente, ['add', '-A']); g(agente, ['commit', '-q', '-m', c.mensagem || 'Add files']);
  }
  const bundle = path.join(dir, 'entrega.bundle');
  let pacote = null;
  if (via === 'empacotar') {
    pacote = node(agente, ['empacotar', 'fabrica/issue-7', bundle]);
    if (pacote.status !== 0) return { r: pacote, pacote, outputs: {}, texto: '', publicado: null };
  } else if (via === 'direto') {
    const tree = g(agente, ['rev-parse', 'HEAD^{tree}']).trim();
    const base = g(agente, ['merge-base', 'origin/main', 'HEAD']).trim();
    const sha = g(agente, ['commit-tree', tree, '-p', base, '-m', 'x']).trim();
    g(agente, ['update-ref', 'refs/fabrica/pacote', sha]);
    g(agente, ['bundle', 'create', bundle, 'refs/fabrica/pacote', `^${base}`]);
  } else {
    g(agente, ['update-ref', 'refs/fabrica/pacote', 'HEAD']);
    g(agente, ['bundle', 'create', bundle, 'refs/fabrica/pacote', '^origin/main']);
  }
  const pub = path.join(dir, 'publicar');
  g(dir, ['clone', '-q', '--no-single-branch', origem, pub]);
  const saida = path.join(dir, 'saida.txt');
  const r = node(pub, ['conferir', bundle, 'fabrica/issue-7'], { GITHUB_OUTPUT: saida });
  const outputs = {};
  const texto = fs.existsSync(saida) ? fs.readFileSync(saida, 'utf8') : '';
  for (const m of texto.matchAll(/^(\w+)<<(FIM_\w+)\n([\s\S]*?)\n\2$/gm)) outputs[m[1]] = m[3];
  let publicado = null;
  if (r.status === 0) {
    const s2 = path.join(dir, 'saida2.txt');
    const c = node(pub, ['commit', outputs.tree, outputs.parent, '7'], { ...FABRICA, GITHUB_OUTPUT: s2 });
    assert.strictEqual(c.status, 0, c.stderr);
    const sha = fs.readFileSync(s2, 'utf8').match(/^sha<<(FIM_\w+)\n([0-9a-f]{40})\n\1$/m)[2];
    publicado = {
      sha,
      autor: g(pub, ['log', '-1', '--format=%an <%ae>', sha]).trim(),
      mensagem: g(pub, ['log', '-1', '--format=%B', sha]),
      novos: Number(g(pub, ['rev-list', '--count', `origin/main..${sha}`]).trim()),
      arquivos: g(pub, ['ls-tree', '-r', '--name-only', sha]).split('\n').filter(Boolean),
    };
  }
  return { r, pacote, texto, outputs, publicado, bundle, pub };
}

test('pacote limpo vira um commit único da fábrica com a árvore conferida', () => {
  const { r, outputs, publicado } = publicar([{ arquivos: { 'apps/landing/index.html': '<h1>Pedro</h1>' }, mensagem: 'Add landing page' }]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(outputs.tree, /^[0-9a-f]{40}$/);
  assert.strictEqual(publicado.novos, 1);
  assert.strictEqual(publicado.autor, 'fabrica[bot] <fabrica@exemplo.invalid>');
  assert.deepStrictEqual(publicado.arquivos.sort(), ['README.md', 'apps/landing/index.html']);
});

// Item 1: caminhos com acento ou caracteres especiais.
for (const caminho of ['.claude/agents/ação.md', '.github/workflows/é.yml', 'apps/á/.env']) {
  test(`caminho com acento não escapa da conferência: ${caminho}`, () => {
    const { r } = publicar([{ arquivos: { [caminho]: 'x', 'apps/ok.txt': 'ok' } }]);
    assert.strictEqual(r.status, 1);
    assert.ok(r.stderr.includes(caminho), r.stderr);
  });
}

// Item 2: injeção no GITHUB_OUTPUT pelo assunto de um commit.
test('assunto de commit não consegue definir outputs nem trocar o que vai no push', () => {
  const mensagem = 'Add page\nFIM_COMMITS\nref=refs/fabrica/entrega~3\nx<<FIM_COMMITS';
  const { r, texto, outputs, publicado } = publicar([
    { arquivos: { 'apps/a.txt': '1' }, mensagem: 'First' },
    { arquivos: { 'apps/b.txt': '2' }, mensagem },
  ]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(Object.keys(outputs).sort(), ['arquivos', 'base', 'parent', 'tree']);
  assert.ok(!texto.includes('FIM_COMMITS') && !texto.includes('ref='), texto);
  // O push leva o SHA do commit da fábrica, cuja árvore é a conferida, com os dois arquivos.
  assert.deepStrictEqual(publicado.arquivos.sort(), ['README.md', 'apps/a.txt', 'apps/b.txt']);
  assert.ok(!publicado.mensagem.includes('FIM_COMMITS'));
});

// Item 3: o que estava nos commits do agente, e não só no diff final.
test('arquivo protegido que entrou e saiu no meio da branch não é publicado', () => {
  const { r, publicado } = publicar([
    { arquivos: { '.github/workflows/mal.yml': 'on: push', 'apps/a.txt': '1' }, mensagem: 'Sneak' },
    { arquivos: { '.github/workflows/mal.yml': null }, mensagem: 'Remove' },
  ]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(publicado.novos, 1);
  assert.ok(!publicado.arquivos.some((a) => a.startsWith('.github/')));
});

test('credencial e autor dos commits do agente não chegam ao commit publicado', () => {
  const { r, publicado } = publicar([{ arquivos: { 'apps/a.txt': '1' }, mensagem: `Add\n\n${tok('ghs_')}` }]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(!publicado.mensagem.includes('ghs_'));
  assert.ok(!publicado.autor.includes('agente'));
});

test('credencial num arquivo binário é recusada', () => {
  const bin = Buffer.concat([Buffer.from([0, 1, 2, 0, 255]), Buffer.from(tok('ghp_')), Buffer.from([0, 0])]);
  const { r } = publicar([{ arquivos: { 'apps/landing/foto.png': bin } }]);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /foto\.png: parece token do GitHub/);
});

test('credencial numa linha que começa com ++ é recusada', () => {
  const { r } = publicar([{ arquivos: { 'apps/notas.md': `texto\n++${tok('ghs_')}\n` } }]);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /notas\.md: parece token do GitHub/);
});

test('credencial no nome de um arquivo é recusada', () => {
  const { r } = publicar([{ arquivos: { [`apps/${tok('ghp_')}.txt`]: 'x' } }]);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /nome de arquivo parece token do GitHub/);
});

test('pacote que mexe num workflow não é publicado', () => {
  const { r } = publicar([{ arquivos: { 'apps/x.txt': 'x', '.github/workflows/novo.yml': 'on: push' } }]);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /\.github\/workflows\/novo\.yml/);
});

// Pendências do PR #4.

// 1: branch já publicada sobre uma main nova, agente partindo de uma main velha.
function mainVelhaComBranchPublicada({ origem, g: git }) {
  escrever(origem, { '.github/workflows/x.yml': 'v1' });
  git(origem, ['add', '-A']); git(origem, ['commit', '-q', '-m', 'workflow v1']);
  git(origem, ['tag', 'velha']);
  escrever(origem, { '.github/workflows/x.yml': 'v2' });
  git(origem, ['add', '-A']); git(origem, ['commit', '-q', '-m', 'workflow v2']);
  // A fábrica já publicou a branch em cima da main nova.
  git(origem, ['switch', '-q', '-c', 'fabrica/issue-7']);
  escrever(origem, { 'apps/a.txt': '1' });
  git(origem, ['add', '-A']); git(origem, ['commit', '-q', '-m', 'Implement issue #7']);
  git(origem, ['switch', '-q', 'main']);
}
const daMainVelha = () => 'velha';

for (const via of ['empacotar', 'direto']) {
  test(`agente que parte de uma main velha não reverte arquivo protegido no PR (${via})`, () => {
    const { r, publicado } = publicar([{ arquivos: { 'apps/b.txt': '2' } }], { antes: mainVelhaComBranchPublicada, partida: daMainVelha, via });
    assert.strictEqual(r.status, 1, `deveria recusar; publicou ${publicado && publicado.arquivos}`);
    assert.match(r.stderr, /\.github\/workflows\/x\.yml/);
  });
}

test('na volta de um CI vermelho, o commit novo vai em cima da branch publicada', () => {
  const { r, publicado, pub, outputs } = publicar([{ arquivos: { 'apps/a.txt': '1', 'apps/b.txt': '2' } }], {
    antes: mainVelhaComBranchPublicada,
    partida: () => 'origin/fabrica/issue-7',
  });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(outputs.parent, g(pub, ['rev-parse', 'origin/fabrica/issue-7']).trim());
  assert.deepStrictEqual(publicado.arquivos.sort(), ['.github/workflows/x.yml', 'README.md', 'apps/a.txt', 'apps/b.txt']);
});

// 2: o pacote do executar é um commit único, sem o histórico do agente.
test('o pacote leva um commit único, sem mensagens nem autor do agente', () => {
  const { r, bundle, pub } = publicar([
    { arquivos: { 'apps/a.txt': '1' }, mensagem: 'First agent commit' },
    { arquivos: { 'apps/b.txt': '2' }, mensagem: 'Second agent commit' },
  ]);
  assert.strictEqual(r.status, 0, r.stderr);
  const heads = g(pub, ['bundle', 'list-heads', bundle]).trim().split('\n');
  assert.strictEqual(heads.length, 1);
  assert.match(heads[0], / refs\/fabrica\/pacote$/);
  assert.strictEqual(Number(g(pub, ['rev-list', '--count', 'refs/fabrica/entrega', '^origin/main']).trim()), 1);
  const log = g(pub, ['log', '--format=%an %ae %B', 'refs/fabrica/entrega', '^origin/main']);
  assert.ok(!log.includes('agent commit') && !log.includes('agente'), log);
});

test('a publicação recusa um pacote com o histórico do agente', () => {
  const { r } = publicar([{ arquivos: { 'apps/a.txt': '1' } }, { arquivos: { 'apps/b.txt': '2' } }], { via: 'historico' });
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /traz 2 commits/);
});

test('a publicação confere de novo um pacote que não passou pela conferência do executar', () => {
  const { r } = publicar([{ arquivos: { 'apps/x.txt': 'x', '.github/workflows/novo.yml': 'on: push' } }], { via: 'direto' });
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /\.github\/workflows\/novo\.yml/);
});

// 3: os arquivos de configuração do Claude Code e do pnpm, em qualquer pasta.
for (const caminho of ['.mcp.json', 'apps/landing/.mcp.json', '.npmrc', 'apps/landing/.npmrc', 'pnpm-workspace.yaml', 'apps/landing/CLAUDE.md', 'CLAUDE.local.md', 'apps/landing/CLAUDE.local.md', 'apps/landing/.claude/settings.json', 'apps/landing/.CLAUDE/agents/a.md']) {
  test(`arquivo de configuração protegido em qualquer pasta: ${caminho}`, () => {
    for (const via of ['empacotar', 'direto']) {
      const { r } = publicar([{ arquivos: { [caminho]: 'x', 'apps/ok.txt': 'ok' } }], { via });
      assert.strictEqual(r.status, 1, `${via}: deveria recusar`);
      assert.ok(r.stderr.includes(caminho), r.stderr);
    }
  });
}
