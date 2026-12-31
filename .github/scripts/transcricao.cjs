'use strict';
// Lê a transcrição do agente (o execution_file da claude-code-action: um array de mensagens do SDK)
// para dois usos:
// - negadas: quando o implementador termina sem a branch, mostrar no log o que foi negado e
//   os comandos que falharam, com um motivo de uma lista fixa e o exit code;
// - conferirTeste: o workflow teste-implementador falha se algo foi negado ou um passo não rodou.
// O log do repositório é público, então nada do que o agente escreveu sai inteiro: só o nome da
// ferramenta e, quando ajuda, as duas primeiras palavras do comando ou o caminho do arquivo.

// O que a guarda da fábrica (.claude/hooks/guarda.mjs) escreve quando bloqueia uma chamada.
const MARCA_DA_GUARDA = 'Bloqueado pela fábrica';
// Formatos de token conhecidos: nunca saem, nem dentro de uma palavra curta.
const TOKEN = /(gh[pousr]_|github_pat_|sk-ant-|xox[abprs]-|AKIA|eyJ)/i;

function mensagens(transcricao) {
  if (Array.isArray(transcricao)) return transcricao;
  try {
    const m = JSON.parse(String(transcricao || ''));
    return Array.isArray(m) ? m : [];
  } catch {
    return [];
  }
}

function conteudo(m) {
  const c = m && m.message && m.message.content;
  return Array.isArray(c) ? c : [];
}

function textoDe(c) {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('\n');
  return '';
}

// Uma palavra só aparece no log se for curta, de caracteres comuns e sem cara de token.
function palavra(p, max = 24) {
  const s = String(p || '');
  if (!s || s.length > max || !/^[A-Za-z0-9._\/:=@+-]+$/.test(s) || TOKEN.test(s)) return '…';
  return s;
}

function caminho(p, raiz) {
  let s = String(p || '').replace(/\\/g, '/');
  const r = String(raiz || '').replace(/\\/g, '/').replace(/\/$/, '');
  if (r && s.startsWith(r + '/')) s = s.slice(r.length + 1);
  if (!s || s.length > 120 || !/^[A-Za-z0-9._\/@+~-]+$/.test(s) || TOKEN.test(s)) return '…';
  return s;
}

function resumoDaChamada(nome, entrada, raiz) {
  const n = /^[A-Za-z0-9_]{1,64}$/.test(String(nome || '')) ? nome : '?';
  const e = entrada || {};
  if (n === 'Bash') {
    const palavras = String(e.command || '').trim().split(/\s+/).slice(0, 2).map((p) => palavra(p));
    return palavras.length && palavras[0] !== '…' ? `${n}: ${palavras.join(' ')}` : n;
  }
  const arquivo = e.file_path || e.notebook_path || e.path;
  if (arquivo) return `${n}: ${caminho(arquivo, raiz)}`;
  return n;
}

// As chamadas e o resultado de cada uma, na ordem da transcrição.
function chamadas(transcricao) {
  const msgs = mensagens(transcricao);
  const porId = new Map();
  const lista = [];
  for (const m of msgs) {
    for (const p of conteudo(m)) {
      if (p && p.type === 'tool_use') {
        const c = { id: p.id, nome: p.name, entrada: p.input || {}, resultado: null };
        porId.set(p.id, c);
        lista.push(c);
      } else if (p && p.type === 'tool_result' && porId.has(p.tool_use_id)) {
        porId.get(p.tool_use_id).resultado = { erro: p.is_error === true, texto: textoDe(p.content) };
      }
    }
  }
  return lista;
}

// Por que um comando falhou, numa lista fixa: o texto da saída nunca vai para o log, que é público.
const MOTIVOS = [
  { motivo: 'sandbox não iniciou', padrao: /\bbwrap:|bubblewrap|sandbox (is required|failed|unavailable|could not start|not running)/i },
  { motivo: 'não é repositório git', padrao: /not a git repository/i },
  { motivo: 'somente leitura', padrao: /read-only file system|\bEROFS\b/i },
  { motivo: 'comando não encontrado', padrao: /command not found|: not found\b|\bENOENT\b[^\n]*\bspawn\b/i },
  { motivo: 'permissão negada', padrao: /permission denied|operation not permitted|\bEACCES\b|\bEPERM\b/i },
];

function motivoDaFalha(texto) {
  const t = String(texto || '');
  const achado = MOTIVOS.find((m) => m.padrao.test(t));
  return achado ? achado.motivo : 'outro';
}

// O exit code só sai se for um número; sem ele, "desconhecido".
function exitCode(texto) {
  const m = String(texto || '').match(/exit code:?\s*(\d{1,3})\b/i);
  return m ? m[1] : 'desconhecido';
}

function falhaDe(c, raiz) {
  return `${resumoDaChamada(c.nome, c.entrada, raiz)}: ${motivoDaFalha(c.resultado.texto)}, exit code ${exitCode(c.resultado.texto)}`;
}

// Comandos que terminaram com erro, sem contar os que a guarda bloqueou (esses entram em negadas).
function falhas(transcricao, raiz) {
  return chamadas(transcricao)
    .filter((c) => c.nome === 'Bash' && c.resultado && c.resultado.erro && !c.resultado.texto.includes(MARCA_DA_GUARDA))
    .map((c) => falhaDe(c, raiz));
}

function resultadoFinal(transcricao) {
  return mensagens(transcricao).filter((m) => m && m.type === 'result').pop() || null;
}

// Negações das regras de permissão (permission_denials do SDK) e bloqueios da guarda da fábrica.
function negadas(transcricao, raiz) {
  const fim = resultadoFinal(transcricao);
  const out = [];
  for (const d of (fim && Array.isArray(fim.permission_denials) ? fim.permission_denials : [])) {
    out.push({ origem: 'permissão', resumo: resumoDaChamada(d.tool_name, d.tool_input, raiz) });
  }
  for (const c of chamadas(transcricao)) {
    if (c.resultado && c.resultado.erro && c.resultado.texto.includes(MARCA_DA_GUARDA)) {
      out.push({ origem: 'guarda', resumo: resumoDaChamada(c.nome, c.entrada, raiz) });
    }
  }
  return out;
}

// Por que a execução falhou, para o comentário da issue: uma chave da lista fixa de entrega.cjs, ou ''.
// A action falha quando num_turns passa do limite, mesmo com subtype success.
function motivoDaExecucao(transcricao, maxTurnos) {
  const fim = resultadoFinal(transcricao);
  if (!fim) return '';
  const max = Number(maxTurnos);
  if (fim.subtype === 'error_max_turns' || (max > 0 && Number(fim.num_turns) > max)) return 'limite-de-turnos';
  return '';
}

function relatorioDeNegadas(transcricao, raiz, branch) {
  const msgs = mensagens(transcricao);
  const linhas = [`O agente terminou sem a branch ${branch}.`];
  if (!msgs.length) return linhas.concat('A transcrição do agente não foi encontrada.').join('\n');
  const lista = negadas(msgs, raiz);
  if (!lista.length) {
    linhas.push('Nenhuma ferramenta foi negada.');
  } else {
    linhas.push(`Ferramentas negadas (${lista.length}):`);
    for (const n of lista) linhas.push(`- ${n.resumo} (${n.origem})`);
  }
  const erros = falhas(msgs, raiz);
  if (erros.length) {
    linhas.push(`Comandos que falharam (${erros.length}):`);
    for (const e of erros) linhas.push(`- ${e}`);
  }
  const fim = resultadoFinal(msgs);
  if (fim) linhas.push(`Fim da execução: ${palavra(fim.subtype, 40)}, ${Number(fim.num_turns) || 0} turnos.`);
  return linhas.join('\n');
}

// Passos que o teste-implementador exige, cada um com o comando que o agente tem que rodar sem erro.
const PASSOS_DO_TESTE = [
  { nome: 'criar a branch', comando: /^git switch -c \S+$/ },
  { nome: 'build da landing', comando: /^pnpm turbo run build --filter=@fabrica\/landing$/ },
  { nome: 'lint da landing', comando: /^pnpm turbo run lint --filter=@fabrica\/landing$/ },
  { nome: 'testes da landing', comando: /^pnpm turbo run test --filter=@fabrica\/landing$/ },
  { nome: 'git add', comando: /^git add \S+$/ },
  { nome: 'commit', comando: /^git commit -m / },
];

function conferirTranscricaoDoTeste(transcricao, raiz, { arquivo }) {
  const msgs = mensagens(transcricao);
  const problemas = [];
  if (!msgs.length) return ['a transcrição do agente não foi encontrada'];
  for (const n of negadas(msgs, raiz)) problemas.push(`negado: ${n.resumo} (${n.origem})`);
  const lista = chamadas(msgs);
  for (const c of lista) {
    if (c.resultado && c.resultado.erro && !c.resultado.texto.includes(MARCA_DA_GUARDA)) {
      problemas.push(`terminou com erro: ${c.nome === 'Bash' ? falhaDe(c, raiz) : resumoDaChamada(c.nome, c.entrada, raiz)}`);
    }
  }
  for (const passo of PASSOS_DO_TESTE) {
    const ok = lista.some((c) => c.nome === 'Bash' && passo.comando.test(String(c.entrada.command || '').trim()) && c.resultado && !c.resultado.erro);
    if (!ok) problemas.push(`não rodou sem erro: ${passo.nome}`);
  }
  const editou = lista.some((c) => c.nome === 'Edit' && caminho(c.entrada.file_path, raiz) === arquivo && c.resultado && !c.resultado.erro);
  if (!editou) problemas.push(`não editou ${arquivo} com a ferramenta Edit`);
  const fim = resultadoFinal(msgs);
  if (!fim) problemas.push('a execução não chegou ao fim');
  else if (fim.is_error) problemas.push(`a execução terminou com erro (${palavra(fim.subtype, 40)})`);
  return problemas;
}

// Confere no git que a branch tem um commit só, em cima da base, mudando só o arquivo do teste.
// git: (args) => saída do git, como o execFileSync.
function conferirBranchDoTeste(git, { branch, base, arquivo }) {
  const problemas = [];
  let topo;
  try {
    topo = git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}^{commit}`]).trim();
  } catch {
    return [`a branch ${branch} não foi criada`];
  }
  const commits = git(['rev-list', `${base}..${topo}`]).trim().split('\n').filter(Boolean);
  if (commits.length !== 1) problemas.push(`a branch tem ${commits.length} commits em cima da base, e o teste pede 1`);
  const mudados = git(['diff', '--name-only', '-z', base, topo]).split('\0').filter(Boolean);
  if (mudados.length !== 1 || mudados[0] !== arquivo) problemas.push(`o commit muda ${mudados.length} arquivo(s), e o teste pede só ${arquivo}`);
  return problemas;
}

module.exports = { MARCA_DA_GUARDA, PASSOS_DO_TESTE, MOTIVOS, palavra, chamadas, negadas, falhas, motivoDaFalha, exitCode, motivoDaExecucao, relatorioDeNegadas, conferirTranscricaoDoTeste, conferirBranchDoTeste };

if (require.main === module) {
  const fs = require('node:fs');
  const { execFileSync } = require('node:child_process');
  const [modo, arquivoDaTranscricao, ...resto] = process.argv.slice(2);
  const raiz = process.env.GITHUB_WORKSPACE || process.cwd();
  const transcricao = arquivoDaTranscricao && fs.existsSync(arquivoDaTranscricao) ? fs.readFileSync(arquivoDaTranscricao, 'utf8') : '';
  const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  if (modo === 'negadas') {
    const [branch] = resto;
    let existe = true;
    try { git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}^{commit}`]); } catch { existe = false; }
    if (!existe) console.log(relatorioDeNegadas(transcricao, raiz, branch));
  } else if (modo === 'motivo') {
    console.log(motivoDaExecucao(transcricao, resto[0]));
  } else if (modo === 'teste') {
    const [branch, base, arquivo] = resto;
    const problemas = conferirTranscricaoDoTeste(transcricao, raiz, { arquivo }).concat(conferirBranchDoTeste(git, { branch, base, arquivo }));
    for (const p of problemas) console.log(`ERRO ${p}`);
    if (problemas.length) process.exit(1);
    console.log('ok: branch criada, arquivo editado, build, lint e testes rodaram e o commit foi feito, sem nenhuma negação');
  } else {
    console.error('uso: transcricao.cjs negadas <transcrição> <branch> | motivo <transcrição> <máximo de turnos> | teste <transcrição> <branch> <base> <arquivo>');
    process.exit(2);
  }
}
