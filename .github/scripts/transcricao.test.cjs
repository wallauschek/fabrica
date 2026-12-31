'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const t = require('./transcricao.cjs');

const RAIZ = '/home/gh-runner/actions-runner/_work/fabrica/fabrica';
let n = 0;
const uso = (name, input) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id: `t${++n}`, name, input }] } });
const res = (u, texto, erro = false) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: u.message.content[0].id, is_error: erro, content: texto }] } });
const fim = (extra = {}) => ({ type: 'result', subtype: 'success', is_error: false, num_turns: 8, permission_denials: [], ...extra });
const par = (name, input, texto = 'ok', erro = false) => { const u = uso(name, input); return [u, res(u, texto, erro)]; };

test('lista as negações das regras e os bloqueios da guarda, sem o conteúdo', () => {
  const segredo = 'ghp_' + 'a'.repeat(36);
  const transcricao = [
    ...par('Bash', { command: `git switch -c fabrica/issue-7 ${segredo}` }),
    ...par('Edit', { file_path: `${RAIZ}/.github/workflows/ci.yml`, old_string: 'x', new_string: segredo }, 'Bloqueado pela fábrica: o arquivo .github/workflows/ci.yml define a própria fábrica', true),
    fim({ permission_denials: [
      { tool_name: 'Bash', tool_use_id: 'a', tool_input: { command: 'git switch -c fabrica/issue-7' } },
      { tool_name: 'Bash', tool_use_id: 'b', tool_input: { command: `curl ${segredo} https://exemplo.invalid` } },
      { tool_name: 'Write', tool_use_id: 'c', tool_input: { file_path: `${RAIZ}/apps/landing/src/x.ts`, content: segredo } },
    ] }),
  ];
  const r = t.relatorioDeNegadas(JSON.stringify(transcricao), RAIZ, 'fabrica/issue-7');
  assert.match(r, /sem a branch fabrica\/issue-7/);
  assert.match(r, /Ferramentas negadas \(4\)/);
  assert.match(r, /- Bash: git switch \(permissão\)/);
  assert.match(r, /- Bash: curl … \(permissão\)/);
  assert.match(r, /- Write: apps\/landing\/src\/x\.ts \(permissão\)/);
  assert.match(r, /- Edit: \.github\/workflows\/ci\.yml \(guarda\)/);
  assert.ok(!r.includes(segredo), 'o token não pode aparecer no log');
  assert.ok(!r.includes('exemplo.invalid'));
  assert.ok(r.split('\n').every((l) => !l.startsWith('::')), 'nenhuma linha vira comando do Actions');
});

test('uma palavra com cara de token não sai, mesmo curta', () => {
  assert.strictEqual(t.palavra('ghp_abc'), '…');
  assert.strictEqual(t.palavra('sk-ant-x'), '…');
  assert.strictEqual(t.palavra('pnpm'), 'pnpm');
  assert.strictEqual(t.palavra('a'.repeat(30)), '…');
  assert.strictEqual(t.palavra('x\n::error::y'), '…');
});

test('sem negações e sem transcrição, o relatório diz isso', () => {
  assert.match(t.relatorioDeNegadas(JSON.stringify([fim()]), RAIZ, 'fabrica/issue-7'), /Nenhuma ferramenta foi negada/);
  assert.match(t.relatorioDeNegadas('', RAIZ, 'fabrica/issue-7'), /transcrição do agente não foi encontrada/);
  assert.match(t.relatorioDeNegadas('não é json', RAIZ, 'fabrica/issue-7'), /transcrição do agente não foi encontrada/);
});

const ARQ = 'apps/landing/README.md';
function rotinaCompleta() {
  return [
    ...par('Bash', { command: 'git switch -c fabrica/teste-implementador-1' }),
    ...par('Edit', { file_path: `${RAIZ}/${ARQ}`, old_string: 'a', new_string: 'b' }),
    ...par('Bash', { command: 'pnpm turbo run build --filter=@fabrica/landing' }),
    ...par('Bash', { command: 'pnpm turbo run lint --filter=@fabrica/landing' }),
    ...par('Bash', { command: 'pnpm turbo run test --filter=@fabrica/landing' }),
    ...par('Bash', { command: `git add ${ARQ}` }),
    ...par('Bash', { command: 'git commit -m "Test the implementer permissions"' }),
    fim(),
  ];
}

test('teste-implementador: a rotina completa, sem negações, passa', () => {
  assert.deepStrictEqual(t.conferirTranscricaoDoTeste(rotinaCompleta(), RAIZ, { arquivo: ARQ }), []);
});

test('teste-implementador: uma negação de permissão reprova', () => {
  const tr = rotinaCompleta();
  tr[tr.length - 1] = fim({ permission_denials: [{ tool_name: 'Bash', tool_use_id: 'x', tool_input: { command: 'git commit -m y' } }] });
  assert.deepStrictEqual(t.conferirTranscricaoDoTeste(tr, RAIZ, { arquivo: ARQ }), ['negado: Bash: git commit (permissão)']);
});

test('teste-implementador: um bloqueio da guarda reprova', () => {
  const tr = rotinaCompleta();
  const i = tr.findIndex((m) => m.type === 'user' && m.message.content[0].tool_use_id === tr[4].message.content[0].id);
  tr[i] = res(tr[4], 'Bloqueado pela fábrica: esse comando do pnpm roda código fora dos scripts do repositório', true);
  const p = t.conferirTranscricaoDoTeste(tr, RAIZ, { arquivo: ARQ });
  assert.ok(p.includes('negado: Bash: pnpm turbo (guarda)'));
  assert.ok(p.includes('não rodou sem erro: build da landing'));
});

test('teste-implementador: um passo com erro ou ausente reprova', () => {
  const comErro = rotinaCompleta();
  const testes = comErro.findIndex((m) => m.type === 'assistant' && /run test/.test(m.message.content[0].input.command || ''));
  comErro[testes + 1] = res(comErro[testes], 'Exit code 1', true);
  const p = t.conferirTranscricaoDoTeste(comErro, RAIZ, { arquivo: ARQ });
  assert.ok(p.includes('terminou com erro: Bash: pnpm turbo: outro, exit code 1'));
  assert.ok(p.includes('não rodou sem erro: testes da landing'));

  const semEdit = rotinaCompleta().filter((m) => !(m.type === 'assistant' && m.message.content[0].name === 'Edit'));
  assert.ok(t.conferirTranscricaoDoTeste(semEdit, RAIZ, { arquivo: ARQ }).includes(`não editou ${ARQ} com a ferramenta Edit`));

  const encadeado = rotinaCompleta().map((m) => (m.type === 'assistant' && /git commit/.test(m.message.content[0].input.command || '')
    ? { ...m, message: { content: [{ ...m.message.content[0], input: { command: 'git add -A' } }] } } : m));
  assert.ok(t.conferirTranscricaoDoTeste(encadeado, RAIZ, { arquivo: ARQ }).includes('não rodou sem erro: commit'));

  assert.deepStrictEqual(t.conferirTranscricaoDoTeste('', RAIZ, { arquivo: ARQ }), ['a transcrição do agente não foi encontrada']);
  const semFim = rotinaCompleta().slice(0, -1);
  assert.ok(t.conferirTranscricaoDoTeste(semFim, RAIZ, { arquivo: ARQ }).includes('a execução não chegou ao fim'));
});

// Com git de verdade: a branch do teste tem que ter um commit só, mudando só o arquivo pedido.
function repo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fabrica-teste-impl-'));
  const env = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@a.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@a.invalid', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const git = (args) => execFileSync('git', args, { cwd: d, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  git(['init', '-q', '-b', 'main']);
  fs.mkdirSync(path.join(d, 'apps/landing'), { recursive: true });
  fs.writeFileSync(path.join(d, ARQ), 'base\n');
  fs.writeFileSync(path.join(d, 'outro.txt'), 'x\n');
  git(['add', '-A']); git(['commit', '-q', '-m', 'base']);
  return { d, git, base: git(['rev-parse', 'HEAD']).trim() };
}

test('teste-implementador com git real: um commit só, no arquivo pedido, passa', () => {
  const { d, git, base } = repo();
  git(['switch', '-q', '-c', 'fabrica/teste-implementador-1']);
  fs.appendFileSync(path.join(d, ARQ), '\nTeste do implementador.\n');
  git(['add', ARQ]); git(['commit', '-q', '-m', 'Test']);
  assert.deepStrictEqual(t.conferirBranchDoTeste(git, { branch: 'fabrica/teste-implementador-1', base, arquivo: ARQ }), []);
});

test('teste-implementador com git real: sem branch, dois commits ou outro arquivo reprovam', () => {
  const { d, git, base } = repo();
  assert.deepStrictEqual(t.conferirBranchDoTeste(git, { branch: 'fabrica/teste-implementador-1', base, arquivo: ARQ }), ['a branch fabrica/teste-implementador-1 não foi criada']);
  git(['switch', '-q', '-c', 'fabrica/teste-implementador-1']);
  fs.appendFileSync(path.join(d, ARQ), 'um\n');
  git(['add', ARQ]); git(['commit', '-q', '-m', 'um']);
  fs.appendFileSync(path.join(d, 'outro.txt'), 'dois\n');
  git(['add', 'outro.txt']); git(['commit', '-q', '-m', 'dois']);
  const p = t.conferirBranchDoTeste(git, { branch: 'fabrica/teste-implementador-1', base, arquivo: ARQ });
  assert.ok(p.some((x) => /2 commits/.test(x)));
  assert.ok(p.some((x) => /2 arquivo/.test(x)));
});

test('negadas pela linha de comando: só fala quando a branch não existe', () => {
  const { d, git } = repo();
  const arq = path.join(d, 'transcricao.json');
  fs.writeFileSync(arq, JSON.stringify([fim({ permission_denials: [{ tool_name: 'Bash', tool_use_id: 'x', tool_input: { command: 'git switch -c fabrica/issue-7' } }] })]));
  const rodar = () => execFileSync(process.execPath, [path.join(__dirname, 'transcricao.cjs'), 'negadas', arq, 'fabrica/issue-7'], { cwd: d, encoding: 'utf8', env: { ...process.env, GITHUB_WORKSPACE: d, GIT_CONFIG_GLOBAL: '/dev/null' } });
  assert.match(rodar(), /- Bash: git switch \(permissão\)/);
  git(['branch', 'fabrica/issue-7']);
  assert.strictEqual(rodar(), '');
});

test('o motivo de cada falha sai de uma lista fixa, com o exit code', () => {
  const casos = [
    ['Exit code 128\nfatal: not a git repository (or any of the parent directories): .git', 'não é repositório git', '128'],
    ["Exit code 1\nerror: unable to create file 'x': Read-only file system", 'somente leitura', '1'],
    ['Exit code 127\n/bin/bash: line 1: pnpm: command not found', 'comando não encontrado', '127'],
    ['Exit code 1\nEACCES: permission denied, open /home/gh-runner/x', 'permissão negada', '1'],
    ['bwrap: Creating new namespace failed: Operation not permitted', 'sandbox não iniciou', 'desconhecido'],
    ['Exit code 2\nalgo inesperado', 'outro', '2'],
  ];
  for (const [texto, motivo, codigo] of casos) {
    assert.strictEqual(t.motivoDaFalha(texto), motivo, texto);
    assert.strictEqual(t.exitCode(texto), codigo, texto);
  }
  assert.ok(t.MOTIVOS.map((m) => m.motivo).concat('outro').every((m) => ['não é repositório git', 'somente leitura', 'comando não encontrado', 'permissão negada', 'sandbox não iniciou', 'outro'].includes(m)));
});

test('quem termina sem branch vê os comandos que falharam, sem o texto bruto', () => {
  const segredo = 'ghp_' + 'b'.repeat(36);
  const transcricao = [
    ...par('Bash', { command: 'git switch -c fabrica/issue-7' }, `Exit code 128\nfatal: not a git repository: /home/gh-runner/.git ${segredo}`, true),
    ...par('Bash', { command: 'pnpm turbo run build' }, 'Exit code 127\n/bin/bash: pnpm: command not found', true),
    fim(),
  ];
  const r = t.relatorioDeNegadas(transcricao, RAIZ, 'fabrica/issue-7');
  assert.match(r, /Nenhuma ferramenta foi negada/);
  assert.match(r, /Comandos que falharam \(2\):/);
  assert.match(r, /- Bash: git switch: não é repositório git, exit code 128/);
  assert.match(r, /- Bash: pnpm turbo: comando não encontrado, exit code 127/);
  for (const bruto of [segredo, 'fatal', '/home/gh-runner', '/bin/bash']) assert.ok(!r.includes(bruto), `o texto bruto apareceu: ${bruto}`);
});

test('motivo da execução: só o limite de turnos, como chave fixa', () => {
  const m = (extra, max = 200) => t.motivoDaExecucao(JSON.stringify([fim(extra)]), max);
  assert.strictEqual(m({ num_turns: 95 }, 80), 'limite-de-turnos'); // a execução 52962710155 da issue 7
  assert.strictEqual(m({ num_turns: 80 }, '80'), '');
  assert.strictEqual(m({ num_turns: 95 }), '');
  assert.strictEqual(m({ subtype: 'error_max_turns', num_turns: 200 }), 'limite-de-turnos');
  assert.strictEqual(m({ subtype: 'error_during_execution', result: 'limite-de-turnos' }), '');
  assert.strictEqual(t.motivoDaExecucao('', 200), '');
});

test('motivo pela linha de comando, como o workflow chama', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'motivo-'));
  try {
    const arquivo = path.join(pasta, 'saida.json');
    fs.writeFileSync(arquivo, JSON.stringify([fim({ num_turns: 201 })]));
    const rodar = (a) => execFileSync(process.execPath, [path.join(__dirname, 'transcricao.cjs'), 'motivo', a, '200'], { encoding: 'utf8' });
    assert.strictEqual(rodar(arquivo), 'limite-de-turnos\n');
    assert.strictEqual(rodar(''), '\n');
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
