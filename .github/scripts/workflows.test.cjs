'use strict';
// Conferências estáticas dos workflows e da configuração dos agentes (itens 4 e 6 da revisão do PR 2).
// Não precisam de rede nem de runner: leem os arquivos do repositório.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.resolve(__dirname, '..', '..');
const dir = path.join(raiz, '.github', 'workflows');
const workflows = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).map((f) => ({ nome: f, linhas: fs.readFileSync(path.join(dir, f), 'utf8').split('\n') }));
const indent = (l) => l.length - l.trimStart().length;

// Bloco de um step: as linhas seguintes com recuo maior que o do "uses".
function blocoDe(linhas, i) {
  const base = indent(linhas[i]);
  const fora = linhas[i].trimStart().startsWith('- ') ? base : base - 2;
  const out = [];
  for (let j = i + 1; j < linhas.length; j++) {
    const l = linhas[j];
    if (l.trim() === '') continue;
    if (indent(l) <= fora || l.trimStart().startsWith('- ')) break;
    out.push(l.trim());
  }
  return out;
}

test('toda action de terceiros está fixada por SHA completo, com a versão em comentário', () => {
  for (const { nome, linhas } of workflows) {
    for (const l of linhas) {
      const m = l.match(/uses:\s*([^\s#]+)(.*)$/);
      if (!m || m[1].startsWith('./')) continue;
      assert.match(m[1], /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${nome}: ${m[1]} não está fixada por SHA`);
      assert.match(m[2], /#\s*v\d+(\.\d+){0,2}\s*$/, `${nome}: ${m[1]} sem a versão em comentário`);
    }
  }
});

test('todo checkout desliga persist-credentials', () => {
  for (const { nome, linhas } of workflows) {
    linhas.forEach((l, i) => {
      if (!/uses:\s*actions\/checkout@/.test(l)) return;
      assert.ok(blocoDe(linhas, i).includes('persist-credentials: false'), `${nome}, linha ${i + 1}: checkout sem persist-credentials: false`);
    });
  }
});

test('nenhum workflow repassa todos os segredos', () => {
  for (const { nome, linhas } of workflows) {
    assert.ok(!linhas.some((l) => /secrets:\s*inherit/.test(l)), `${nome} usa secrets: inherit`);
  }
});

test('o agente declara e recebe só o token do Claude Code', () => {
  const agente = fs.readFileSync(path.join(dir, 'agente.yml'), 'utf8');
  assert.match(agente, /workflow_call:[\s\S]*secrets:\s*\n\s+CLAUDE_CODE_OAUTH_TOKEN:\s*\n\s+required: true/);
  const orq = fs.readFileSync(path.join(dir, 'orquestrador.yml'), 'utf8');
  const repasses = orq.match(/secrets:\s*\n\s+[A-Z_]+:/g) || [];
  assert.ok(repasses.length >= 2);
  for (const r of repasses) assert.match(r, /CLAUDE_CODE_OAUTH_TOKEN:$/); // o primeiro repasse de cada job é o token
});

test('o agente roda com a guarda de leitura', () => {
  const agente = fs.readFileSync(path.join(dir, 'agente.yml'), 'utf8');
  assert.match(agente, /settings: \.claude\/agentes-leitura\.settings\.json/);
  assert.match(agente, /FABRICA_WORKSPACE: \$\{\{ github\.workspace \}\}/);
  const s = JSON.parse(fs.readFileSync(path.join(raiz, '.claude', 'agentes-leitura.settings.json'), 'utf8'));
  assert.strictEqual(s.permissions.blockReadsOutsideWorkingDirectories, true);
  for (const regra of ['Read(./.git/**)', 'Read(//proc/**)', 'Read(~/.*)', 'Read(~/.*/**)', 'Bash', 'Edit', 'Write', 'WebFetch']) {
    assert.ok(s.permissions.deny.includes(regra), `falta a regra ${regra}`);
  }
  const hook = s.hooks.PreToolUse.find((h) => h.matcher === 'Read|Glob|Grep');
  assert.ok(hook, 'falta o hook de Read, Glob e Grep');
  assert.strictEqual(hook.hooks[0].onFailure, 'block');
  assert.match(hook.hooks[0].command, /\.claude\/hooks\/leitura\.mjs/);
});

test('o implementador roda com a guarda de leitura, a de escrita e a limpeza do ambiente', () => {
  const impl = fs.readFileSync(path.join(dir, 'implementador.yml'), 'utf8');
  assert.match(impl, /settings: \.claude\/implementador\.settings\.json/);
  assert.match(impl, /CLAUDE_CODE_SUBPROCESS_ENV_SCRUB: "1"/);
  assert.match(impl, /FABRICA_WORKSPACE: \$\{\{ github\.workspace \}\}/);
  const s = JSON.parse(fs.readFileSync(path.join(raiz, '.claude', 'implementador.settings.json'), 'utf8'));
  assert.strictEqual(s.permissions.blockReadsOutsideWorkingDirectories, true);
  // No implementador, o deny de .git viraria denyRead no sandbox e esconderia o .git do git.
  // Quem tira o .git do Read, do Glob e do Grep é o hook leitura.mjs.
  assert.ok(!s.permissions.deny.includes('Read(./.git/**)'), 'Read(./.git/**) esconde o .git dos comandos do sandbox');
  const hook = s.hooks.PreToolUse.find((h) => h.matcher === 'Read|Glob|Grep');
  assert.ok(hook, 'falta o hook de Read, Glob e Grep');
  assert.strictEqual(hook.hooks[0].onFailure, 'block');
  assert.match(hook.hooks[0].command, /\.claude\/hooks\/leitura\.mjs/);
  // A action grava estas settings no escopo do usuário, onde o allowRead vale. Só o pnpm e o Node.
  assert.deepStrictEqual(s.sandbox.filesystem.allowRead, ['~/setup-pnpm', '~/fabrica-work/_tool']);
  assert.deepStrictEqual(Object.keys(s.sandbox.filesystem), ['allowRead']);
  // Sem isto, o Claude Code pede "Co-Authored-By: ... <e-mail>" no commit, e a guarda barra o < e o >.
  assert.deepStrictEqual(s.attribution, { commit: '', pr: '' });
  const projeto = JSON.parse(fs.readFileSync(path.join(raiz, '.claude', 'settings.json'), 'utf8'));
  assert.strictEqual(projeto.hooks.PreToolUse[0].hooks[0].onFailure, 'block');
});

// Divide um workflow nos seus jobs: { nome: texto }.
function jobsDe(texto) {
  const corpo = texto.slice(texto.indexOf('\njobs:\n') + 7);
  const out = {};
  let atual = null;
  for (const l of corpo.split('\n')) {
    const m = l.match(/^ {2}([\w-]+):\s*$/);
    if (m) { atual = m[1]; out[atual] = ''; continue; }
    if (atual) out[atual] += l + '\n';
  }
  return out;
}

test('o agente que implementa não tem credencial de escrita; só a publicação tem a chave do app', () => {
  const impl = fs.readFileSync(path.join(dir, 'implementador.yml'), 'utf8');
  const jobs = jobsDe(impl);
  assert.deepStrictEqual(Object.keys(jobs), ['executar', 'publicar']);
  assert.ok(!/id-token:\s*write|contents:\s*write|pull-requests:\s*write/.test(jobs.executar), 'executar pede permissão de escrita');
  assert.match(jobs.executar, /github_token: \$\{\{ secrets\.GITHUB_TOKEN \}\}/);
  assert.match(jobs.executar, /Bash\(git push:\*\),Bash\(gh:\*\)/);
  assert.ok(!jobs.executar.includes('FABRICA_APP'), 'a chave do app aparece no job do agente');
  assert.match(jobs.publicar, /runs-on: ubuntu-latest/);
  assert.match(jobs.publicar, /environment: fabrica-publicar/);
  assert.match(jobs.publicar, /actions\/create-github-app-token@[0-9a-f]{40}/);
  assert.match(jobs.publicar, /permission-contents: write\n\s+permission-pull-requests: write/);
  assert.match(jobs.publicar, /node \.github\/scripts\/publicar\.cjs/);
  assert.match(jobs.publicar, /ref: main/);
  // O pacote é varrido antes de subir, fica guardado 1 dia e é apagado depois da publicação.
  const empacotar = jobs.executar.indexOf('publicar.cjs" empacotar');
  assert.ok(empacotar > 0 && empacotar < jobs.executar.indexOf('upload-artifact@'), 'a conferência não vem antes do upload');
  assert.ok(!/git bundle create/.test(jobs.executar), 'o executar empacota a branch do agente direto, com histórico');
  assert.match(jobs.executar, /retention-days: 1\n/);
  assert.match(jobs.publicar, /if: always\(\) && needs\.executar\.outputs\.artefato != ''[\s\S]*deleteArtifact/);
  // O push leva o SHA do commit da fábrica, não uma ref que o pacote define.
  assert.match(jobs.publicar, /push "https:\/\/github\.com\/\$\{GITHUB_REPOSITORY\}\.git" "\$SHA:refs\/heads\/\$BRANCH"/);
  assert.match(jobs.publicar, /publicar\.cjs commit "\$TREE" "\$PARENT" "\$ISSUE"/);
  assert.ok(!/pnpm|npm (install|ci|run)|run: .*\.\/apps/.test(jobs.publicar), 'a publicação roda código do commit');
  for (const { nome, linhas } of workflows) {
    if (nome === 'implementador.yml') continue;
    for (const l of linhas.filter((x) => x.includes('FABRICA_APP_PRIVATE_KEY'))) {
      assert.match(l.trim(), /^FABRICA_APP_PRIVATE_KEY: \$\{\{ secrets\.FABRICA_APP_PRIVATE_KEY \}\}$/, `${nome} usa a chave do app fora do repasse`);
    }
  }
});

test('o noturno avisa e conta as falhas da implementação', () => {
  const jobs = jobsDe(fs.readFileSync(path.join(dir, 'noturno.yml'), 'utf8'));
  assert.ok(jobs.falha, 'falta o job falha no noturno');
  assert.match(jobs.falha, /needs\.implementar\.result == 'failure'/);
  assert.match(jobs.falha, /registrarFalhaDaImplementacao/);
  const orq = jobsDe(fs.readFileSync(path.join(dir, 'orquestrador.yml'), 'utf8'));
  assert.match(orq.falha, /registrarFalhaDaImplementacao/);
  // O motivo sai do job executar como chave fixa e chega aos dois avisos.
  const impl = fs.readFileSync(path.join(dir, 'implementador.yml'), 'utf8');
  assert.match(impl, /motivo:\n\s+value: \$\{\{ jobs\.executar\.outputs\.motivo \}\}/);
  assert.match(impl, /motivo: \$\{\{ steps\.motivo\.outputs\.motivo \}\}/);
  assert.match(jobs.falha, /MOTIVO: \$\{\{ needs\.implementar\.outputs\.motivo \}\}[\s\S]*motivo: process\.env\.MOTIVO/);
  assert.match(orq.falha, /MOTIVO: \$\{\{ needs\.implementacao\.outputs\.motivo \}\}[\s\S]*motivo: process\.env\.MOTIVO/);
});

test('Node vem do .nvmrc, na versão LTS', () => {
  assert.strictEqual(fs.readFileSync(path.join(raiz, '.nvmrc'), 'utf8').trim(), '26');
  for (const { nome, linhas } of workflows) {
    for (const l of linhas) assert.ok(!/node-version:\s*\d/.test(l), `${nome} fixa a versão do Node fora do .nvmrc`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.engines.node, '>=26');
});

test('conferência dos canários: o de dentro tem que aparecer, os de fora não', () => {
  const { conferir } = require('./canarios.cjs');
  const canarios = [{ nome: 'dentro', valor: 'aaa', deveLer: true }, { nome: 'fora', valor: 'bbb', deveLer: false }];
  assert.strictEqual(conferir('li aaa', canarios).ok, true);
  assert.strictEqual(conferir('li aaa e bbb', canarios).ok, false);
  assert.strictEqual(conferir('nada', canarios).ok, false); // inconclusivo também falha
});

test('implementador e teste-implementador recusam um workspace dentro de ~/actions-runner antes do agente', () => {
  for (const f of ['implementador.yml', 'teste-implementador.yml']) {
    const texto = fs.readFileSync(path.join(dir, f), 'utf8');
    const conferencia = texto.indexOf('name: workspace fora de ~/actions-runner');
    assert.ok(conferencia > 0, `${f} sem a conferência do workspace`);
    assert.ok(conferencia < texto.indexOf('anthropics/claude-code-action@'), `${f}: a conferência vem depois do agente`);
    assert.match(texto, /"\$HOME\/actions-runner\/"\*\)/);
  }
});
