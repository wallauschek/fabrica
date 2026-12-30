'use strict';
// Publicação da branch do implementador, sem modelo, num runner do GitHub.
// O pacote vem de um job onde um agente rodou: é tratado como não confiável.
// Nada daqui executa código dele. Só a árvore final é conferida e publicada, num commit
// novo da fábrica: os commits do agente, as mensagens e os autores deles não saem daqui.
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');

// Os mesmos caminhos que o hook .claude/hooks/guarda.mjs protege (um teste confere que são iguais).
const PROTEGIDOS = [/^\.claude\//, /^\.github\//, /^CLAUDE\.md$/, /^packages\/factory-mcp\//, /(^|\/)\.env(\.|$)/, /(^|\/)pnpm-lock\.yaml$/];

// Formatos de credenciais que nunca podem sair num PR público.
const SEGREDOS = [
  { nome: 'token do GitHub', re: /(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/ },
  { nome: 'token da Anthropic', re: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { nome: 'chave privada', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { nome: 'chave da AWS', re: /AKIA[0-9A-Z]{16}/ },
  { nome: 'token do Slack', re: /xox[abprs]-[A-Za-z0-9-]{10,}/ },
];

const BRANCH = /^fabrica\/issue-(\d+)$/;
const SHA = /^[0-9a-f]{40}$/;
const MAX_BLOB = 20 * 1024 * 1024;

// raw: saída de `git diff-tree -r -z --no-renames base topo`, como Buffer ou texto.
// Com -z, cada mudança vira ":<modo> <modo> <sha> <sha> <status>" NUL "<caminho>" NUL,
// e o caminho sai como está, sem aspas nem escapes, com acento ou não.
function lerRawZ(raw) {
  const partes = Buffer.isBuffer(raw) ? raw.toString('utf8').split('\0') : String(raw || '').split('\0');
  const entradas = [];
  for (let i = 0; i + 1 < partes.length; i += 2) {
    const meta = partes[i].replace(/^\n+/, '');
    if (!meta) break;
    const m = meta.match(/^:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([A-Z])\d*$/);
    if (!m) throw new Error(`linha do diff que não entendi: ${meta.slice(0, 80)}`);
    entradas.push({ antigo: m[1], novo: m[2], shaNovo: m[4], status: m[5], caminho: partes[i + 1] });
  }
  return entradas;
}

function segredosEm(texto) {
  return SEGREDOS.filter((s) => s.re.test(texto)).map((s) => s.nome);
}

// entradas: lerRawZ(). lerBlob(sha) devolve o conteúdo do arquivo, inteiro, como Buffer.
function conferirArvore(entradas, lerBlob) {
  const problemas = [];
  for (const e of entradas) {
    const c = e.caminho;
    if (PROTEGIDOS.some((r) => r.test(c))) problemas.push(`${c}: arquivo da própria fábrica, só o Pedro altera`);
    if ([e.antigo, e.novo].includes('120000')) problemas.push(`${c}: atalho (symlink) não é aceito`);
    if ([e.antigo, e.novo].includes('160000')) problemas.push(`${c}: submódulo não é aceito`);
    for (const s of segredosEm(c)) problemas.push(`nome de arquivo parece ${s}`);
    if (e.status === 'D' || e.novo === '160000') continue;
    // O conteúdo inteiro, texto ou binário, lido byte a byte: nenhum prefixo de diff a contornar.
    const blob = lerBlob(e.shaNovo);
    if (blob.length > MAX_BLOB) { problemas.push(`${c}: arquivo maior que 20 MB`); continue; }
    for (const s of segredosEm(blob.toString('latin1'))) problemas.push(`${c}: parece ${s}`);
  }
  if (!entradas.length) problemas.push('a branch não muda nenhum arquivo');
  return [...new Set(problemas)];
}

function seguro(texto) {
  return String(texto ?? '').replace(/@/g, '@\u200b').replace(/<!--/g, '&lt;!--').replace(/-->/g, '--&gt;');
}

// Título e corpo do PR montados só com a issue e a spec: nenhum texto do agente.
function textoDoPR({ issue, spec, arquivos }) {
  const titulo = `#${issue.number}: ${String((spec && spec.titulo) || issue.title).replace(/[\r\n]+/g, ' ').slice(0, 200)}`;
  const criterios = (spec && spec.criterios_de_aceite) || [];
  const corpo = [
    `Antes: a issue #${issue.number} tinha uma spec aprovada e nenhum código.`,
    '',
    'Depois: a implementação dessa spec, feita pelo implementador da fábrica e publicada sem modelo num commit da fábrica, depois de conferir caminhos, modos e credenciais da árvore final.',
    '',
    `**Critérios de aceite da spec:** ${criterios.length}. O texto completo está na issue.`,
    `**Arquivos alterados:** ${Number(arquivos) || 0}.`,
    '',
    `Closes #${issue.number}`,
  ].join('\n');
  return { titulo: seguro(titulo), corpo };
}

function mensagemDoCommit(issue) {
  return `Implement issue #${Number(issue)}\n\nPublished by the factory from the checked tree of the implementer's branch.\n`;
}

// Só valores que a fábrica calculou e conferiu, com delimitador aleatório.
function escreverOutputs(arquivo, valores) {
  let texto = '';
  for (const [nome, valor] of Object.entries(valores)) {
    if (!/^[a-z]+$/.test(nome)) throw new Error(`nome de output inválido: ${nome}`);
    const v = String(valor);
    if (!SHA.test(v) && !/^\d+$/.test(v)) throw new Error(`output ${nome} com valor que não é SHA nem número`);
    const fim = `FIM_${crypto.randomBytes(16).toString('hex')}`;
    texto += `${nome}<<${fim}\n${v}\n${fim}\n`;
  }
  if (arquivo) fs.appendFileSync(arquivo, texto);
  return texto;
}

function git(args, opcoes = {}) {
  return execFileSync('git', args, { maxBuffer: 256 * 1024 * 1024, ...opcoes });
}
const gitTexto = (args) => git(args, { encoding: 'utf8' }).trim();

// node publicar.cjs conferir <bundle> <branch>
// Lê o pacote numa ref local, confere a árvore final contra a main e escreve tree, base e parent.
function conferir(bundle, branch) {
  if (!BRANCH.test(String(branch || ''))) throw new Error(`branch inválida: ${branch}`);
  git(['bundle', 'verify', bundle], { stdio: ['ignore', 'pipe', 'pipe'] });
  const ref = 'refs/fabrica/entrega';
  git(['fetch', '--no-tags', '--no-recurse-submodules', bundle, `+refs/heads/${branch}:${ref}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  const topo = gitTexto(['rev-parse', '--verify', `${ref}^{commit}`]);
  const base = gitTexto(['merge-base', 'origin/main', topo]);
  const tree = gitTexto(['rev-parse', '--verify', `${topo}^{tree}`]);
  const entradas = lerRawZ(git(['diff-tree', '-r', '-z', '--no-renames', '--no-ext-diff', base, topo]));
  const problemas = conferirArvore(entradas, (sha) => git(['cat-file', 'blob', sha]));
  if (problemas.length) {
    console.error('A branch não foi publicada:');
    for (const p of problemas) console.error(`- ${p}`);
    process.exit(1);
  }
  // Na volta de um CI vermelho, o commit novo vem em cima do que a fábrica já publicou.
  let parent = base;
  try { parent = gitTexto(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}^{commit}`]); } catch { parent = base; }
  escreverOutputs(process.env.GITHUB_OUTPUT, { tree, base, parent, arquivos: entradas.length });
  console.log(`branch ${branch} conferida: ${entradas.length} arquivo(s), nenhum caminho protegido, nenhuma credencial.`);
}

// node publicar.cjs commit <tree> <parent> <issue>
// Cria o commit único da fábrica. Autor e committer vêm do ambiente (o app da fábrica).
function commit(tree, parent, issue) {
  if (!SHA.test(tree) || !SHA.test(parent) || !/^\d+$/.test(String(issue))) throw new Error('commit: argumentos inválidos');
  const sha = git(['commit-tree', tree, '-p', parent, '-F', '-'], { input: mensagemDoCommit(issue), encoding: 'utf8' }).trim();
  escreverOutputs(process.env.GITHUB_OUTPUT, { sha });
  console.log(`commit da fábrica: ${sha}`);
}

module.exports = { PROTEGIDOS, SEGREDOS, lerRawZ, conferirArvore, textoDoPR, mensagemDoCommit, escreverOutputs };

if (require.main === module) {
  const [modo, ...args] = process.argv.slice(2);
  if (modo === 'conferir') conferir(...args);
  else if (modo === 'commit') commit(...args);
  else { console.error('uso: publicar.cjs conferir <bundle> <branch> | commit <tree> <parent> <issue>'); process.exit(2); }
}
