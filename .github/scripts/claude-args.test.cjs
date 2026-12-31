'use strict';
// Confere que cada regra de ferramenta dos workflows chega inteira ao Claude Code.
// A claude-code-action (v1.0.298, a fixada nos workflows) separa claude_args com o shell-quote
// 1.9.0: tira linhas de comentário, protege ()|&;<> e junta os valores de --allowedTools e
// --disallowedTools, que depois separa por vírgula. Sem aspas, "Bash(git status:*)" vira
// "Bash(git" e "status:*)", e a regra deixa de valer. Aqui o mesmo caminho é refeito.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('shell-quote');

const raiz = path.resolve(__dirname, '..', '..');
const dir = path.join(raiz, '.github', 'workflows');

// Refaz parseClaudeArgsToExtraArgs e a junção de allowedTools/disallowedTools da action
// (base-action/src/parse-sdk-options.ts).
const META = { '(': '\uE000', ')': '\uE001', '|': '\uE002', '&': '\uE003', ';': '\uE004', '<': '\uE005', '>': '\uE006' };
const VOLTA = Object.fromEntries(Object.entries(META).map(([k, v]) => [v, k]));
const ACUMULA = new Set(['allowedTools', 'allowed-tools', 'disallowedTools', 'disallowed-tools', 'mcp-config', 'add-dir']);

function ferramentasDaAction(claudeArgs) {
  const semComentario = claudeArgs.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  const args = parse(semComentario.replace(/[()|&;<>]/g, (c) => META[c]))
    .map((a) => (typeof a === 'string' ? a : a && typeof a === 'object' && 'pattern' in a ? a.pattern : undefined))
    .filter((a) => typeof a === 'string')
    .map((a) => a.replace(/[\uE000-\uE006]/g, (c) => VOLTA[c]));
  const extra = {};
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) continue;
    const flag = args[i].slice(2);
    const prox = args[i + 1];
    if (prox && !prox.startsWith('--')) {
      if (ACUMULA.has(flag)) {
        const valores = [];
        while (i + 1 < args.length && !args[i + 1].startsWith('--')) valores.push(args[++i]);
        extra[flag] = extra[flag] ? `${extra[flag]}\0${valores.join('\0')}` : valores.join('\0');
      } else {
        extra[flag] = prox;
        i++;
      }
    } else extra[flag] = null;
  }
  const lista = (...chaves) => chaves.map((k) => extra[k]).filter(Boolean).join('\0').split('\0').flatMap((v) => v.split(',')).map((t) => t.trim()).filter(Boolean);
  // A action tira repetidas só de allowedTools.
  return { allowed: [...new Set(lista('allowedTools', 'allowed-tools'))], disallowed: lista('disallowedTools', 'disallowed-tools') };
}

// O bloco "claude_args: |" de cada step, pelo recuo.
function blocosClaudeArgs(texto) {
  const linhas = texto.split('\n');
  const blocos = [];
  linhas.forEach((l, i) => {
    if (!/^\s*claude_args:\s*\|\s*$/.test(l)) return;
    const base = l.length - l.trimStart().length;
    const corpo = [];
    for (let j = i + 1; j < linhas.length; j++) {
      const x = linhas[j];
      if (x.trim() && x.length - x.trimStart().length <= base) break;
      corpo.push(x.trim());
    }
    blocos.push({ linha: i + 1, texto: corpo.join('\n') });
  });
  return blocos;
}

// O que está escrito entre as aspas de cada lista, separado por vírgula: o que tem que chegar.
function escritas(texto, flag) {
  return texto.split('\n').filter((l) => l.startsWith(`--${flag} `)).flatMap((l) => {
    const m = l.match(new RegExp(`^--${flag} "([^"]+)"$`));
    return m ? m[1].split(',').map((t) => t.trim()) : [null];
  });
}

const REGRA = /^[A-Za-z][A-Za-z0-9_]*(\([^()]+\))?$/;
const workflows = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))
  .flatMap((f) => blocosClaudeArgs(fs.readFileSync(path.join(dir, f), 'utf8')).map((b) => ({ nome: `${f}:${b.linha}`, arquivo: f, ...b })));

test('os workflows que chamam o agente têm claude_args', () => {
  const arquivos = new Set(workflows.map((w) => w.arquivo));
  for (const f of ['agente.yml', 'implementador.yml', 'teste-leitura.yml', 'teste-implementador.yml']) assert.ok(arquivos.has(f), `${f} sem claude_args`);
});

test('cada lista de ferramentas vai entre aspas duplas, numa linha só', () => {
  for (const w of workflows) {
    for (const flag of ['allowedTools', 'disallowedTools']) {
      const lidas = escritas(w.texto, flag);
      assert.ok(lidas.length, `${w.nome}: sem --${flag}`);
      assert.ok(!lidas.includes(null), `${w.nome}: --${flag} sem aspas duplas`);
    }
  }
});

test('cada regra chega inteira ao Claude Code, como a action separa claude_args', () => {
  for (const w of workflows) {
    const { allowed, disallowed } = ferramentasDaAction(w.texto);
    assert.deepStrictEqual(allowed, escritas(w.texto, 'allowedTools'), `${w.nome}: allowedTools chega diferente do escrito`);
    assert.deepStrictEqual(disallowed, escritas(w.texto, 'disallowedTools'), `${w.nome}: disallowedTools chega diferente do escrito`);
    for (const r of allowed.concat(disallowed)) assert.match(r, REGRA, `${w.nome}: regra quebrada: ${r}`);
  }
});

test('o implementador recebe as regras de git com espaço e nega push e gh', () => {
  const w = workflows.find((x) => x.arquivo === 'implementador.yml');
  const { allowed, disallowed } = ferramentasDaAction(w.texto);
  for (const r of ['Bash(git status:*)', 'Bash(git switch:*)', 'Bash(git add:*)', 'Bash(git commit:*)', 'Bash(pnpm:*)']) assert.ok(allowed.includes(r), `falta ${r}`);
  for (const r of ['Bash(git push:*)', 'Bash(gh:*)', 'WebFetch', 'WebSearch']) assert.ok(disallowed.includes(r), `falta negar ${r}`);
});

test('o implementador tem 200 turnos, o mesmo limite do passo que explica a falha, e 45 minutos', () => {
  const w = workflows.find((x) => x.arquivo === 'implementador.yml');
  assert.deepStrictEqual(w.texto.match(/^--max-turns .*$/gm), ['--max-turns 200']);
  const texto = fs.readFileSync(path.join(dir, 'implementador.yml'), 'utf8');
  assert.match(texto, /MAX_TURNOS: "200"/);
  assert.match(texto, /executar:\n\s+runs-on: \[self-hosted, fabrica\]\n\s+timeout-minutes: 45\n/);
});

test('o teste-implementador usa as mesmas listas do implementador', () => {
  const impl = ferramentasDaAction(workflows.find((x) => x.arquivo === 'implementador.yml').texto);
  const teste = ferramentasDaAction(workflows.find((x) => x.arquivo === 'teste-implementador.yml').texto);
  assert.deepStrictEqual(teste, impl);
});

test('o teste-implementador roda com as mesmas settings e o mesmo ambiente do agente', () => {
  const ler = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const passoDoAgente = (texto) => texto.slice(texto.indexOf('anthropics/claude-code-action@'), texto.indexOf('claude_args:'));
  const impl = passoDoAgente(ler('implementador.yml'));
  const teste = passoDoAgente(ler('teste-implementador.yml'));
  const chaves = (t) => t.split('\n').map((l) => l.trim()).filter((l) => /^(CLAUDE_CODE_SUBPROCESS_ENV_SCRUB|GIT_[A-Z_]+|NEXT_TELEMETRY_DISABLED|TURBO_TELEMETRY_DISABLED|settings):/.test(l)).sort();
  assert.ok(chaves(impl).length >= 8);
  assert.deepStrictEqual(chaves(teste), chaves(impl));
  const tudo = ler('teste-implementador.yml');
  assert.match(tudo, /runs-on: \[self-hosted, fabrica\]/);
  assert.match(tudo, /FABRICA_ETAPA: implementacao/);
  assert.match(tudo, /permissions:\s*\n\s+contents: read\s*\n\s*\n/, 'só leitura do repositório, sem issues');
  assert.doesNotMatch(tudo, /^\s*(issues|pull-requests|actions):|upload-artifact|FABRICA_APP|^\s+git (-c \S+ )?push\b/m);
});

test('sem aspas, a action quebra as regras com espaço (o erro da issue 7)', () => {
  const { allowed, disallowed } = ferramentasDaAction('--allowedTools Read,Bash(git status:*),Bash(git commit:*)\n--disallowedTools Bash(git push:*),Bash(gh:*)');
  assert.deepStrictEqual(allowed, ['Read', 'Bash(git', 'status:*)', 'commit:*)']);
  assert.deepStrictEqual(disallowed, ['Bash(git', 'push:*)', 'Bash(gh:*)']);
});

test('reproduz as listas que o log da execução 52947771118 mostrou na issue 7', () => {
  const antigo = [
    '--mcp-config fabrica-mcp.json',
    '--allowedTools Read,Edit,Write,Glob,Grep,mcp__fabrica__ler_demanda,Bash(pnpm:*),Bash(git status:*),Bash(git diff:*),Bash(git log:*),Bash(git switch:*),Bash(git add:*),Bash(git commit:*)',
    '--disallowedTools WebFetch,WebSearch,Bash(git push:*),Bash(gh:*)',
    '--max-turns 80',
  ].join('\n');
  const { allowed, disallowed } = ferramentasDaAction(antigo);
  assert.deepStrictEqual(allowed, ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'mcp__fabrica__ler_demanda', 'Bash(pnpm:*)', 'Bash(git', 'status:*)', 'diff:*)', 'log:*)', 'switch:*)', 'add:*)', 'commit:*)']);
  assert.deepStrictEqual(disallowed, ['WebFetch', 'WebSearch', 'Bash(git', 'push:*)', 'Bash(gh:*)']);
});

test('linhas de comentário dentro de claude_args são ignoradas, como na action', () => {
  const { allowed } = ferramentasDaAction('# --allowedTools "Bash"\n--allowedTools "Read"');
  assert.deepStrictEqual(allowed, ['Read']);
});
