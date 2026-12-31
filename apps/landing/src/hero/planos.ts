// Lógica do hero animado (animação A): três planos de bits em perspectiva e pacotes que os
// atravessam. Módulo puro, sem DOM: o desenho no canvas fica no componente.
export const NUM_PLANOS = 3;

export type Dim = { colunas: number; linhas: number };

export type Plano = {
  bits: Uint8Array; // 0 ou 1, por célula
  brilho: Float32Array; // 0 a 1: quanto a célula está acesa por um pacote
};

// Um pacote desce pelos planos. u é a posição: o plano k é cruzado quando u == k.
export type Pacote = { coluna: number; u: number };

export type Cena = { planos: Plano[]; pacotes: Pacote[]; espera: number };

export type Vista = {
  largura: number;
  altura: number;
  rolagem: number; // 0 (topo) a 1 (hero fora da tela)
  mouseX: number; // -1 a 1
  mouseY: number; // -1 a 1
  estreito: boolean; // faixa própria (abaixo de 1024 px): planos na largura toda
  limiteEsquerdo: number; // px: borda direita do título; no computador nada fica à esquerda dela
};

export const VELOCIDADE_U = 1 / 1100; // planos por ms
const INTERVALO_PACOTE = 1300; // ms
const RAIO_ACENDER = 5; // em células
const MEIA_VIDA_BRILHO = 900; // ms: o rastro ciano dura mais

// Opacidade dos bits apagados e dos contornos, igual no computador e na faixa do celular.
export const OPACIDADE_BIT = 0.45;
export const OPACIDADE_CONTORNO = 0.4;

const MARGEM_PLANOS = 24; // px
const FOLGA_MOUSE = 18; // px: máximo de v.mouseX * (k + 1) * 6, com k até 2
const U_INICIAL = -0.45;
const U_FINAL = 2.6;

export function criarCena(dim: Dim, aleatorio: () => number): Cena {
  const total = dim.colunas * dim.linhas;
  const planos: Plano[] = [];
  for (let k = 0; k < NUM_PLANOS; k++) {
    const bits = new Uint8Array(total);
    for (let i = 0; i < total; i++) bits[i] = aleatorio() < 0.5 ? 0 : 1;
    planos.push({ bits, brilho: new Float32Array(total) });
  }
  // O primeiro pacote sai logo, sem esperar o intervalo inteiro.
  return { planos, pacotes: [], espera: INTERVALO_PACOTE };
}

function acender(plano: Plano, dim: Dim, coluna: number, intensidade: number) {
  const c0 = coluna * (dim.colunas - 1);
  const l0 = (dim.linhas - 1) / 2;
  for (let l = 0; l < dim.linhas; l++) {
    for (let c = 0; c < dim.colunas; c++) {
      const d = Math.hypot(c - c0, l - l0);
      if (d > RAIO_ACENDER) continue;
      const valor = intensidade * (1 - d / (RAIO_ACENDER + 1));
      const i = l * dim.colunas + c;
      if (valor > plano.brilho[i]) plano.brilho[i] = valor;
    }
  }
}

export function avancarCena(cena: Cena, dim: Dim, dt: number, aleatorio: () => number, maxPacotes: number) {
  cena.espera += dt;
  if (cena.espera >= INTERVALO_PACOTE && cena.pacotes.length < maxPacotes) {
    cena.espera = 0;
    cena.pacotes.push({ coluna: 0.1 + aleatorio() * 0.8, u: U_INICIAL });
  }
  const fator = Math.exp(-dt / MEIA_VIDA_BRILHO);
  for (const plano of cena.planos) {
    for (let i = 0; i < plano.brilho.length; i++) plano.brilho[i] *= fator;
  }
  for (const p of cena.pacotes) {
    p.u += dt * VELOCIDADE_U;
    for (let k = 0; k < NUM_PLANOS; k++) {
      const perto = 1 - Math.abs(p.u - k) / 0.18;
      if (perto > 0) acender(cena.planos[k], dim, p.coluna, perto);
    }
  }
  cena.pacotes = cena.pacotes.filter((p) => p.u < U_FINAL);
}

// Projeta o ponto (coluna c, linha r, ambos de 0 a 1) do plano k na tela.
export function projetar(k: number, c: number, r: number, v: Vista): { x: number; y: number } {
  // Faixa própria: os planos usam a largura toda. No computador, só o espaço à direita do título.
  const esquerda = (v.estreito ? 0 : v.limiteEsquerdo) + MARGEM_PLANOS;
  const direita = v.largura - MARGEM_PLANOS;
  // Reserva o deslocamento máximo do mouse, para nenhum canto passar do limite.
  const larguraPlano = Math.max(0, direita - esquerda - 2 * FOLGA_MOUSE);
  const alturaPlano = v.altura * 0.17;
  const centroX = (esquerda + direita) / 2;
  // Os planos se afastam com a rolagem: o do meio fica, o de cima sobe e o de baixo desce.
  const distancia = v.altura * (0.2 + 0.2 * v.rolagem);
  const centroY = v.altura * 0.5 + (k - 1) * distancia - v.rolagem * v.altura * 0.12;
  const escala = 0.7 + 0.3 * r;
  const mouseX = Math.max(-1, Math.min(1, v.mouseX));
  const mouseY = Math.max(-1, Math.min(1, v.mouseY));
  return {
    x: centroX + (c - 0.5) * larguraPlano * escala + mouseX * (k + 1) * 6,
    y: centroY + (r - 0.5) * alturaPlano + mouseY * (k + 1) * 4,
  };
}

export function pontoDoPacote(p: Pacote, v: Vista): { x: number; y: number } {
  const k = Math.max(0, Math.min(NUM_PLANOS - 1, Math.floor(p.u)));
  const a = projetar(k, p.coluna, 0.5, v);
  const b = projetar(Math.min(k + 1, NUM_PLANOS - 1), p.coluna, 0.5, v);
  const passo = v.altura * 0.2;
  if (p.u < 0) return { x: a.x, y: a.y + p.u * passo };
  if (p.u >= NUM_PLANOS - 1) return { x: a.x, y: a.y + (p.u - (NUM_PLANOS - 1)) * passo };
  const f = p.u - k;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

// Quadro fixo para reduzir movimento: pacotes parados em pontos que mostram a travessia.
export function cenaEstatica(dim: Dim, aleatorio: () => number): Cena {
  const cena = criarCena(dim, aleatorio);
  cena.pacotes = [
    { coluna: 0.25, u: 0 },
    { coluna: 0.55, u: 1 },
    { coluna: 0.8, u: 2 },
  ];
  for (const p of cena.pacotes) {
    for (let k = 0; k < NUM_PLANOS; k++) {
      const perto = 1 - Math.abs(p.u - k) / 0.18;
      if (perto > 0) acender(cena.planos[k], dim, p.coluna, perto);
    }
  }
  return cena;
}
