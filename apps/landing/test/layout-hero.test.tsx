import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Pagina } from '@/Pagina';
import { conteudo } from '@/conteudo';
import { CELULAR_MAX, COMPUTADOR_MIN, LARGURA_TITULO_PX, limiteTitulo } from '@/pontos';
import { OPACIDADE_BIT, OPACIDADE_CONTORNO, criarCena, projetar } from '@/hero/planos';
import type { Vista } from '@/hero/planos';
import { definirAba, simularCanvas, simularMedia, simularObservador, simularQuadros } from './ambiente';

const ler = (caminho: string) => readFileSync(fileURLToPath(new URL(caminho, import.meta.url)), 'utf8');
const css = ler('../app/globals.css');

// Corpo da primeira regra do seletor, opcionalmente dentro de um @media.
// Junta o conteúdo de todos os blocos @media com a mesma consulta.
function blocoMedia(media: string): string {
  const marca = `@media ${media} {`;
  let resultado = '';
  for (let inicio = css.indexOf(marca); inicio >= 0; inicio = css.indexOf(marca, inicio + 1)) {
    const abre = css.indexOf('{', inicio);
    let fundo = 0;
    for (let i = abre; i < css.length; i++) {
      if (css[i] === '{') fundo++;
      if (css[i] === '}' && --fundo === 0) {
        resultado += css.slice(abre + 1, i);
        break;
      }
    }
  }
  if (!resultado) throw new Error(`@media ${media} ausente`);
  return resultado;
}

// Sem `media`, procura só fora dos blocos @media.
function regra(seletor: string, media?: string): string {
  const base = media ? blocoMedia(media) : css.replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^{}]*\}/g, '');
  const achado = base.match(new RegExp(`(?:^|[}\\s])${seletor.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`));
  if (!achado) throw new Error(`regra ${seletor} ausente`);
  return achado[1];
}

describe('limites de largura', () => {
  it('o CSS usa os mesmos limites de src/pontos.ts', () => {
    expect(css).toContain(`@media (max-width: ${CELULAR_MAX}px)`);
    expect(css).toContain(`@media (min-width: ${COMPUTADOR_MIN}px)`);
    expect(css).toContain(`@media (min-width: ${CELULAR_MAX + 1}px)`);
    expect(regra('.hero-titulo', `(min-width: ${COMPUTADOR_MIN}px)`)).toContain(`max-width: ${LARGURA_TITULO_PX}px`);
    expect(regra('.hero-canvas')).toContain('height: 260px');
  });

  it('o limite do título bate com o medido: 669 px em 1024 e 813 px em 1440', () => {
    expect(limiteTitulo(1024)).toBeGreaterThanOrEqual(669);
    expect(limiteTitulo(1024)).toBeLessThan(675);
    expect(limiteTitulo(1440)).toBeGreaterThanOrEqual(813);
    expect(limiteTitulo(1440)).toBeLessThan(820);
  });
});

describe('topo até 640 px', () => {
  const celular = `(max-width: ${CELULAR_MAX}px)`;

  it('tem duas linhas, letra de 15 px, links de 28 px e nenhum menu escondido', () => {
    expect(regra('.topo-interno', celular)).toMatch(/flex-direction:\s*column/);
    expect(regra('.topo-nome', celular)).toContain('font-size: 15px');
    expect(regra('.menu', celular)).toMatch(/flex-wrap:\s*nowrap/);
    expect(regra('.menu', celular)).toContain('font-size: 15px');
    expect(regra('.menu a', celular)).toMatch(/min-height:\s*28px/);
    expect(css).not.toMatch(/hamb|menu-toggle|checkbox/i);
  });

  it('cabe em 64 px: padding, duas linhas e borda somam no máximo 64', () => {
    const interno = regra('.topo-interno', celular);
    const padding = 2 * parseFloat(interno.match(/padding-top:\s*([\d.]+)rem/)![1]) * 16;
    const nome = parseFloat(regra('.topo-nome', celular).match(/line-height:\s*(\d+)px/)![1]);
    const link = parseFloat(regra('.menu a', celular).match(/min-height:\s*(\d+)px/)![1]);
    expect(padding + nome + link + 1).toBeLessThanOrEqual(64);
  });

  it('troca a disponibilidade do topo pela do hero', () => {
    expect(regra('.topo-status', celular)).toContain('display: none');
    expect(regra('.hero-status', celular)).toContain('display: block');
    expect(regra('.hero-status')).toContain('display: none');
  });

  it('a disponibilidade vem do conteúdo, nos dois lugares', () => {
    simularCanvas();
    const { container } = render(<Pagina conteudo={conteudo} />);
    const topo = container.querySelector('header .topo-status');
    const hero = container.querySelector('#inicio .hero-status');
    expect(topo?.textContent).toBe(conteudo.topo.disponibilidade);
    expect(hero?.textContent).toBe(conteudo.topo.disponibilidade);
    cleanup();
  });

  it('o topo continua com os quatro links sem a animação A', () => {
    const { container } = render(<Pagina conteudo={conteudo} semAnimacaoA />);
    expect(container.querySelectorAll('header .menu a')).toHaveLength(4);
    expect(container.querySelector('#inicio .hero-status')).toBeTruthy();
    expect(container.querySelectorAll('.acoes a')).toHaveLength(2);
    expect(container.querySelector('footer')).toBeTruthy();
    cleanup();
  });
});

describe('deslocamento das âncoras', () => {
  const rem = (v: string) => parseFloat(v) * 16;

  it('o scroll-padding-top é no mínimo a altura do topo em todos os tamanhos', () => {
    expect(regra('html')).toMatch(/scroll-padding-top:\s*calc\(var\(--altura-topo\)\s*\+\s*[\d.]+rem\)/);
    const alturas = [
      regra(':root').match(/--altura-topo:\s*([\d.]+)rem/)![1],
      regra(':root', '(min-width: 641px)').match(/--altura-topo:\s*([\d.]+)rem/)![1],
      regra(':root', `(min-width: ${COMPUTADOR_MIN}px)`).match(/--altura-topo:\s*([\d.]+)rem/)![1],
    ];
    // Celular: topo de até 64 px. Faixa intermediária: topo que pode quebrar em mais linhas.
    expect(rem(alturas[0])).toBeGreaterThanOrEqual(64);
    expect(rem(alturas[1])).toBeGreaterThanOrEqual(64);
    expect(rem(alturas[2])).toBeGreaterThanOrEqual(64);
  });

  it('cada link do menu leva a uma seção existente, coberta pelo deslocamento', () => {
    const { container } = render(<Pagina conteudo={conteudo} />);
    const links = Array.from(container.querySelectorAll('header .menu a'));
    expect(links).toHaveLength(conteudo.topo.menu.length);
    for (const a of links) {
      const alvo = container.querySelector(`[id="${(a.getAttribute('href') ?? '').slice(1)}"]`);
      expect(alvo?.tagName, a.textContent ?? '').toBe('SECTION');
    }
    // Nenhuma seção anula o scroll-padding com scroll-margin-top negativo.
    expect(css).not.toMatch(/scroll-margin-top:\s*-/);
    cleanup();
  });
});

describe('planos à direita do título', () => {
  const cantosDe = (v: Vista) => {
    const pontos: Array<{ x: number; y: number }> = [];
    for (let k = 0; k < 3; k++) {
      for (const [c, r] of [[0, 0], [1, 0], [1, 1], [0, 1]]) pontos.push(projetar(k, c, r, v));
    }
    return pontos;
  };

  for (const largura of [1024, 1280, 1440]) {
    it(`nenhum canto fica à esquerda do título em ${largura} px, com rolagem e mouse nos extremos`, () => {
      const limite = limiteTitulo(largura);
      for (const rolagem of [0, 0.5, 1]) {
        for (const mouseX of [-1, 0, 1]) {
          for (const mouseY of [-1, 1]) {
            const v: Vista = { largura, altura: 700, rolagem, mouseX, mouseY, estreito: false, limiteEsquerdo: limite };
            for (const p of cantosDe(v)) {
              expect(p.x).toBeGreaterThanOrEqual(limite);
              expect(p.x).toBeLessThanOrEqual(largura);
            }
          }
        }
      }
    });
  }

  it('mesmo com o mouse fora do intervalo, o plano não passa do limite', () => {
    const limite = limiteTitulo(1024);
    const v: Vista = { largura: 1024, altura: 700, rolagem: 0, mouseX: -5, mouseY: 0, estreito: false, limiteEsquerdo: limite };
    for (const p of cantosDe(v)) expect(p.x).toBeGreaterThanOrEqual(limite);
  });

  it('na faixa própria os planos usam a largura toda', () => {
    const v: Vista = { largura: 360, altura: 260, rolagem: 0, mouseX: 0, mouseY: 0, estreito: true, limiteEsquerdo: 0 };
    const xs = cantosDe(v).map((p) => p.x);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(360);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(250);
    // Verticalmente os três planos cabem na faixa.
    for (const p of cantosDe(v)) {
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(260);
    }
  });
});

describe('visibilidade e versão leve', () => {
  let ctx: ReturnType<typeof simularCanvas>;
  const estilos: string[] = [];
  const fills: string[] = [];
  beforeEach(() => {
    definirAba('visible');
    ctx = simularCanvas();
    simularObservador();
    estilos.length = 0;
    fills.length = 0;
    // Registra os estilos atribuídos ao desenhar.
    const original = ctx as unknown as Record<string, unknown>;
    let stroke = '';
    let fill = '';
    Object.defineProperty(original, 'strokeStyle', {
      configurable: true,
      get: () => stroke,
      set: (v: string) => {
        stroke = v;
        estilos.push(v);
      },
    });
    Object.defineProperty(original, 'fillStyle', {
      configurable: true,
      get: () => fill,
      set: (v: string) => {
        fill = v;
        fills.push(v);
      },
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', { configurable: true, get: () => 260 });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('bits apagados em 0.45 e contornos em 0.4, também na faixa do celular', () => {
    expect(OPACIDADE_BIT).toBeCloseTo(0.45, 2);
    expect(OPACIDADE_CONTORNO).toBeCloseTo(0.4, 2);
    simularMedia({ pequena: true });
    simularQuadros();
    render(<Pagina conteudo={conteudo} />);
    expect(estilos.some((s) => s.endsWith(',0.4)'))).toBe(true);
    expect(fills.some((s) => s.endsWith(',0.45)'))).toBe(true);
    expect(fills.some((s) => /,0\.(16|26)\)$/.test(s))).toBe(false);
  });

  it('o brilho dura mais: bits ainda acesos 1 s depois do pacote passar', () => {
    const cena = criarCena({ colunas: 22, linhas: 6 }, () => 0.5);
    cena.pacotes = [{ coluna: 0.5, u: 1 }];
    // Importa avancarCena aqui para manter o teste curto.
    return import('@/hero/planos').then(({ avancarCena }) => {
      avancarCena(cena, { colunas: 22, linhas: 6 }, 16, () => 0.5, 0);
      cena.pacotes = [];
      for (let i = 0; i < 62; i++) avancarCena(cena, { colunas: 22, linhas: 6 }, 16, () => 0.5, 0);
      const acesos = Array.from(cena.planos[1].brilho).filter((b) => b > 0.1).length;
      expect(acesos).toBeGreaterThan(10);
    });
  });

  it('a versão leve vale só até 640 px: 768 px usa 60 quadros por segundo e a cena cheia', () => {
    simularMedia({ pequena: false, faixa: true });
    const quadros = simularQuadros();
    render(<Pagina conteudo={conteudo} />);
    ctx.chamadas.length = 0;
    act(() => {
      quadros.quadro(0);
      quadros.quadro(10);
      quadros.quadro(20);
    });
    // Com 60 fps (16 ms), o quadro de 20 ms já desenha, com a cena cheia de 22 x 6 bits por plano.
    expect(ctx.chamadas.filter((c) => c === 'clearRect').length).toBeGreaterThanOrEqual(1);
    expect(ctx.chamadas.filter((c) => c === 'fillText').length).toBeGreaterThan(22 * 6 * 3);
  });

  it('em 360 px usa a versão leve: 30 quadros por segundo e menos bits', () => {
    simularMedia({ pequena: true });
    const quadros = simularQuadros();
    render(<Pagina conteudo={conteudo} />);
    ctx.chamadas.length = 0;
    act(() => {
      quadros.quadro(0);
      quadros.quadro(10);
      quadros.quadro(20);
    });
    // 20 ms é menos que o intervalo de 30 quadros por segundo (33 ms): nenhum quadro desenha.
    expect(ctx.chamadas.filter((c) => c === 'clearRect')).toHaveLength(0);
    // O quadro inicial (desenhado ao montar) já usa 12 x 4 bits por plano, mais os 3 rótulos.
    ctx.chamadas.length = 0;
    act(() => {
      quadros.quadro(60);
    });
    expect(ctx.chamadas.filter((c) => c === 'fillText')).toHaveLength(12 * 4 * 3 + 3);
  });

  it('reduzir movimento mostra a cena estática também na faixa', () => {
    simularMedia({ reduzir: true, pequena: true });
    const quadros = simularQuadros();
    render(<Pagina conteudo={conteudo} />);
    expect(ctx.chamadas).toContain('fillText');
    expect(quadros.pedir).not.toHaveBeenCalled();
  });
});

describe('favicon', () => {
  const svg = ler('../app/icon.svg');

  it('é um SVG com as iniciais PW em ciano sobre grafite, nas cores do tema', () => {
    expect(svg).toMatch(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toMatch(/>PW<\/text>/);
    const token = (nome: string) => css.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6})`))![1].toLowerCase();
    expect(svg).toMatch(new RegExp(`<rect[^>]*fill="${token('fundo')}"`, 'i'));
    expect(svg).toMatch(new RegExp(`<text[^>]*fill="${token('ciano')}"`, 'i'));
  });
});
