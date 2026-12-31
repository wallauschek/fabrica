import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarLoop } from '@/animacao';
import { definirAba, simularObservador, simularQuadros } from './ambiente';

describe('laço de animação', () => {
  beforeEach(() => {
    definirAba('visible');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('desenha enquanto o elemento está visível', () => {
    const quadros = simularQuadros();
    simularObservador();
    const quadro = vi.fn();
    const laco = criarLoop(document.createElement('div'), quadro);
    quadros.quadro(0);
    quadros.quadro(20);
    quadros.quadro(40);
    expect(quadro).toHaveBeenCalledTimes(2);
    expect(quadros.pendentes()).toBe(1);
    laco.parar();
  });

  it('para ao sair da tela e retoma ao voltar, sem acumular quadros agendados', () => {
    const quadros = simularQuadros();
    const Observador = simularObservador();
    const quadro = vi.fn();
    const laco = criarLoop(document.createElement('div'), quadro);
    quadros.quadro(0);
    quadros.quadro(20);
    const antes = quadro.mock.calls.length;

    Observador.instancias[0].emitir(false);
    expect(quadros.pendentes()).toBe(0);
    quadros.quadro(40);
    quadros.quadro(60);
    expect(quadro.mock.calls.length).toBe(antes);

    Observador.instancias[0].emitir(true);
    Observador.instancias[0].emitir(true);
    expect(quadros.pendentes()).toBe(1);
    quadros.quadro(80);
    quadros.quadro(100);
    expect(quadro.mock.calls.length).toBeGreaterThan(antes);
    laco.parar();
  });

  it('para com a aba oculta e retoma quando ela volta', () => {
    const quadros = simularQuadros();
    simularObservador();
    const quadro = vi.fn();
    const laco = criarLoop(document.createElement('div'), quadro);
    expect(quadros.pendentes()).toBe(1);
    definirAba('hidden');
    expect(quadros.pendentes()).toBe(0);
    definirAba('visible');
    expect(quadros.pendentes()).toBe(1);
    laco.parar();
  });

  it('limita os quadros por segundo', () => {
    const quadros = simularQuadros();
    simularObservador();
    const quadro = vi.fn();
    const laco = criarLoop(document.createElement('div'), quadro, { fps: 30 });
    for (let t = 0; t <= 100; t += 10) quadros.quadro(t);
    expect(quadro.mock.calls.length).toBeLessThanOrEqual(3);
    laco.parar();
  });

  it('encerra de vez ao parar', () => {
    const quadros = simularQuadros();
    const Observador = simularObservador();
    const laco = criarLoop(document.createElement('div'), vi.fn());
    laco.parar();
    expect(quadros.pendentes()).toBe(0);
    expect(Observador.instancias[0].desconectado).toBe(true);
  });
});
