'use strict';
// Publicação da branch do implementador, sem modelo, num runner do GitHub.
// O commit vem de um job onde um agente rodou: é tratado como não confiável.
// Nada daqui executa código do commit: só lê o que o git mostra sobre ele.
const { execFileSync } = require('node:child_process');

// Os mesmos caminhos que o hook .claude/hooks/guarda.mjs protege (um teste confere que são iguais).
const PROTEGIDOS = [/^\.claude\//, /^\.github\//, /^CLAUDE\.md$/, /^packages\/factory-mcp\//, /(^|\/)\.env(\.|$)/, /(^|\/)pnpm-lock\.yaml$/];

// Formatos de credenciais que nunca podem sair num PR público.
const SEGREDOS = [
  { nome: 'token do GitHub', re: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { nome: 'token da Anthropic', re: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { nome: 'chave privada', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { nome: 'chave da AWS', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { nome: 'token do Slack', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
];

const BRANCH = /^fabrica\/issue-(\d+)$/;

// raw: saída de `git diff --raw --no-renames base...topo`.
// Cada linha: ":<modo antigo> <modo novo> <sha> <sha> <status>\t<caminho>".
function validarMudancas(raw) {
  const problemas = [];
  const caminhos = [];
  for (const linha of String(raw || '').split('\n')) {
    if (!linha.trim()) continue;
    const m = linha.match(/^:(\d{6}) (\d{6}) \S+ \S+ ([A-Z])\d*\t(.+)$/);
    if (!m) { problemas.push(`linha do diff que não entendi: ${linha.slice(0, 80)}`); continue; }
    const [, antigo, novo, , caminho] = m;
    caminhos.push(caminho);
    if (PROTEGIDOS.some((r) => r.test(caminho))) problemas.push(`${caminho}: arquivo da própria fábrica, só o Pedro altera`);
    if ([antigo, novo].includes('120000')) problemas.push(`${caminho}: atalho (symlink) não é aceito`);
    if ([antigo, novo].includes('160000')) problemas.push(`${caminho}: submódulo não é aceito`);
  }
  if (!caminhos.length && !problemas.length) problemas.push('a branch não muda nenhum arquivo');
  return { caminhos, problemas };
}

// diff: saída de `git diff base...topo`. Só as linhas adicionadas contam.
function procurarSegredos(diff) {
  const achados = [];
  let arquivo = '';
  for (const linha of String(diff || '').split('\n')) {
    if (linha.startsWith('+++ ')) { arquivo = linha.slice(4).replace(/^b\//, ''); continue; }
    if (!linha.startsWith('+')) continue;
    for (const s of SEGREDOS) if (s.re.test(linha)) achados.push(`${arquivo}: parece ${s.nome}`);
  }
  return [...new Set(achados)];
}

function seguro(texto) {
  return String(texto ?? '').replace(/@/g, '@\u200b').replace(/<!--/g, '&lt;!--').replace(/-->/g, '--&gt;');
}

// Título e corpo do PR montados sem texto livre do agente, a não ser os assuntos dos commits, limpos.
function textoDoPR({ issue, spec, commits }) {
  const titulo = `#${issue.number}: ${String((spec && spec.titulo) || issue.title).replace(/[\r\n]+/g, ' ').slice(0, 200)}`;
  const criterios = (spec && spec.criterios_de_aceite) || [];
  const corpo = [
    `Antes: a issue #${issue.number} tinha uma spec aprovada e nenhum código.`,
    '',
    'Depois: a implementação dessa spec, feita pelo implementador da fábrica e publicada sem modelo, depois de conferir os caminhos alterados e procurar credenciais no diff.',
    '',
    `**Critérios de aceite da spec:** ${criterios.length}. O texto completo está na issue.`,
    '',
    '**Commits**',
    ...(commits.length ? commits.map((c) => `- ${seguro(c).slice(0, 200)}`) : ['- nenhum']),
    '',
    `Closes #${issue.number}`,
  ].join('\n');
  return { titulo, corpo };
}

function git(args, opcoes = {}) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opcoes });
}

// Uso: node publicar.cjs <bundle> <branch>
// Lê o pacote numa ref local, confere e escreve o resultado em $GITHUB_OUTPUT. Não faz push.
function principal() {
  const [bundle, branch] = process.argv.slice(2);
  const m = BRANCH.exec(String(branch || ''));
  if (!m) throw new Error(`branch inválida: ${branch}`);
  git(['bundle', 'verify', bundle], { stdio: ['ignore', 'pipe', 'pipe'] });
  const ref = 'refs/fabrica/entrega';
  git(['fetch', '--no-tags', '--no-recurse-submodules', bundle, `+refs/heads/${branch}:${ref}`]);
  const base = git(['merge-base', 'origin/main', ref]).trim();
  const { problemas } = validarMudancas(git(['diff', '--raw', '--no-renames', `${base}...${ref}`]));
  problemas.push(...procurarSegredos(git(['diff', '--no-ext-diff', '--no-textconv', `${base}...${ref}`])));
  if (problemas.length) {
    console.error('A branch não foi publicada:');
    for (const p of problemas) console.error(`- ${p}`);
    process.exit(1);
  }
  const commits = git(['log', '--format=%s', `${base}..${ref}`]).split('\n').filter(Boolean).reverse();
  const saida = process.env.GITHUB_OUTPUT;
  if (saida) {
    require('node:fs').appendFileSync(saida, `ref=${ref}\nissue=${m[1]}\ncommits<<FIM_COMMITS\n${commits.join('\n')}\nFIM_COMMITS\n`);
  }
  console.log(`branch ${branch} conferida: ${commits.length} commit(s), nenhum caminho protegido, nenhuma credencial.`);
}

module.exports = { PROTEGIDOS, SEGREDOS, validarMudancas, procurarSegredos, textoDoPR };

if (require.main === module) principal();
