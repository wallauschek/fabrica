import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Pagina } from '@/Pagina';
import { conteudo } from '@/conteudo';
import { avancarCena, cenaEstatica, criarCena, pontoDoPacote, projetar } from '@/hero/planos';
import type { Vista } from '@/hero/planos';
import { definirAba, simularCanvas, simularMedia, simularObservador, simularQuadros } from './ambiente';
import type { ContextoFalso } from './ambiente';

const dim = { colunas: 22, linhas: 6 };
const vista: Vista = { largura: 1000, altura: 600, rolagem: 0, mouseX: 0, mouseY: 0, estreito: false, limiteEsquerdo: 400 };
const sequencia = () => {
  let n = 0;
  return () => ((n = (n * 9301 + 49297) % 233280) + 1) / 233281;
};

describe('lógica dos planos', () => {
  it('forma três planos só com 0 e 1', () => {
    const cena = criarCena(dim, sequencia());
    expect(cena.planos).toHaveLength(3);
    for (const plano of cena.planos) {
      expect(plano.bits).toHaveLength(dim.colunas * dim.linhas);
      expect(Array.from(plano.bits).every((b) => b === 0 || b === 1)).toBe(true);
    }
  });

  it('acende os bits por onde o pacote passa e apaga depois', () => {
    const cena = criarCena(dim, sequencia());
    cena.pacotes = [{ coluna: 0.5, u: 0.95 }];
    avancarCena(cena, dim, 50, sequencia(), 4);
    const acesos = (k: number) => Array.from(cena.planos[k].brilho).filter((b) => b > 0.1).length;
    expect(acesos(1)).toBeGreaterThan(0);
    expect(acesos(0)).toBe(0);
    for (let i = 0; i < 80; i++) avancarCena(cena, dim, 50, sequencia(), 0);
    expect(acesos(1)).toBe(0);
  });

  it('remove pacotes que terminaram e respeita o máximo', () => {
    const cena = criarCena(dim, sequencia());
    for (let i = 0; i < 400; i++) avancarCena(cena, dim, 50, sequencia(), 2);
    expect(cena.pacotes.length).toBeLessThanOrEqual(2);
    for (const p of cena.pacotes) expect(p.u).toBeLessThan(3);
  });

  it('afasta os planos com a rolagem', () => {
    const entre = (v: Vista) => projetar(1, 0.5, 0.5, v).y - projetar(0, 0.5, 0.5, v).y;
    expect(entre({ ...vista, rolagem: 1 })).toBeGreaterThan(entre(vista));
  });

  it('reage de leve ao mouse', () => {
    const base = projetar(2, 0.5, 0.5, vista);
    const movido = projetar(2, 0.5, 0.5, { ...vista, mouseX: 1, mouseY: 1 });
    expect(Math.abs(movido.x - base.x)).toBeGreaterThan(0);
    expect(Math.abs(movido.x - base.x)).toBeLessThan(25);
    expect(Math.abs(movido.y - base.y)).toBeLessThan(25);
  });

  it('o pacote atravessa os planos de cima para baixo', () => {
    const ys = [0, 1, 2].map((u) => pontoDoPacote({ coluna: 0.5, u }, vista).y);
    expect(ys[0]).toBeLessThan(ys[1]);
    expect(ys[1]).toBeLessThan(ys[2]);
  });

  it('o quadro estático já tem pacotes e bits acesos', () => {
    const cena = cenaEstatica(dim, sequencia());
    expect(cena.pacotes.length).toBeGreaterThan(0);
    expect(cena.planos.some((p) => Array.from(p.brilho).some((b) => b > 0.1))).toBe(true);
  });
});

describe('hero animado', () => {
  let ctx: ContextoFalso;
  beforeEach(() => {
    definirAba('visible');
    ctx = simularCanvas();
    simularObservador();
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', { configurable: true, get: () => 500 });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const canvasDoHero = (c: HTMLElement) => c.querySelector('.hero-canvas') as HTMLCanvasElement;

  it('desenha os rótulos SYS, API e DATA e pacotes, sem cobrir o texto', () => {
    const quadros = simularQuadros();
    const { container } = render(<Pagina conteudo={conteudo} />);
    const canvas = canvasDoHero(container);
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
    expect(canvas.closest('#inicio')).toBeTruthy();
    expect(ctx.chamadas).toContain('fillText');
    act(() => {
      for (let t = 20; t <= 200; t += 20) quadros.quadro(t);
    });
    expect(ctx.chamadas).toContain('fillRect');
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Vamos conversar' })).toBeTruthy();
  });

  it('anima, reage à rolagem e ao mouse e cancela ao sair', () => {
    const quadros = simularQuadros();
    const { container, unmount } = render(<Pagina conteudo={conteudo} />);
    expect(quadros.pendentes()).toBeGreaterThanOrEqual(1);
    const secao = container.querySelector('#inicio') as HTMLElement;
    ctx.chamadas.length = 0;
    fireEvent.pointerMove(secao, { clientX: 300, clientY: 100 });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 200 });
    fireEvent.scroll(window);
    act(() => {
      for (let t = 20; t <= 400; t += 20) quadros.quadro(t);
    });
    expect(ctx.chamadas.filter((c) => c === 'fillText').length).toBeGreaterThan(100);
    unmount();
    expect(quadros.pendentes()).toBe(0);
  });

  it('pausa fora da tela e com a aba oculta', () => {
    const quadros = simularQuadros();
    const Observador = simularObservador();
    render(<Pagina conteudo={conteudo} />);
    const observadores = Observador.instancias;
    for (const o of observadores) o.emitir(false);
    expect(quadros.pendentes()).toBe(0);
    for (const o of observadores) o.emitir(true);
    expect(quadros.pendentes()).toBeGreaterThan(0);
    definirAba('hidden');
    expect(quadros.pendentes()).toBe(0);
  });

  it('com reduzir movimento desenha um quadro fixo, sem laço, rolagem nem mouse', () => {
    simularMedia({ reduzir: true });
    const quadros = simularQuadros();
    const aoOuvir = vi.spyOn(window, 'addEventListener');
    const { container } = render(<Pagina conteudo={conteudo} />);
    expect(canvasDoHero(container)).toBeTruthy();
    expect(ctx.chamadas).toContain('fillText');
    expect(quadros.pedir).not.toHaveBeenCalled();
    expect(aoOuvir.mock.calls.some(([tipo]) => tipo === 'scroll')).toBe(false);
  });

  it('a página continua completa sem a animação A, sem apagar código', () => {
    simularQuadros();
    const { container } = render(<Pagina conteudo={conteudo} semAnimacaoA />);
    expect(canvasDoHero(container)).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(conteudo.hero.titulo);
    expect(screen.getByText(conteudo.hero.apoio)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver projetos' })).toBeTruthy();
  });

  it('a página também fecha sem A e sem C', () => {
    simularQuadros();
    const { container } = render(<Pagina conteudo={conteudo} semAnimacaoA semAnimacaoC />);
    expect(container.querySelector('canvas')).toBeNull();
    const ids = Array.from(container.querySelectorAll('main > section')).map((s) => s.id);
    expect(ids).toEqual(['inicio', 'entrego', 'servicos', 'integracoes', 'projetos', 'sobre', 'contato']);
  });
});
