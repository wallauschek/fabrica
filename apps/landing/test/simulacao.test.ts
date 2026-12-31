import { describe, expect, it } from 'vitest';
import { Simulacao } from '@/mapa/simulacao';
import { DESTINOS } from '@/mapa/topologia';
import type { Destino } from '@/mapa/topologia';

// Gerador pseudoaleatório com semente: o mesmo número sempre dá a mesma sequência.
function semente(n: number): () => number {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function conferirInvariante(sim: Simulacao) {
  const c = sim.contagens();
  expect(c.enviados).toBe(c.entregues + c.emFila + c.emTransito);
  expect(c.emFila).toBe(Object.values(sim.filaPorDestino()).reduce((a, b) => a + b, 0));
  const ids = sim.pacotes().map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
  // Quem está fora do ar nunca recebe um pacote a caminho.
  for (const p of sim.pacotes()) {
    if (p.local === 'fila-destino') expect(sim.estaAtivo(p.destino)).toBe(true);
  }
}

function conferirEntregas(sim: Simulacao) {
  const ids = sim.registro.map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const d of DESTINOS) {
    const ordens = sim.registro.filter((e) => e.destino === d).map((e) => e.ordemFila);
    expect(ordens).toEqual([...ordens].sort((a, b) => a - b));
  }
}

describe('simulação da fila', () => {
  it('começa vazia e tudo no ar', () => {
    const sim = new Simulacao({ aleatorio: semente(1) });
    sim.avancar(0);
    expect(sim.contagens()).toEqual({ enviados: 0, entregues: 0, emFila: 0, emTransito: 0 });
    for (const d of DESTINOS) expect(sim.estaAtivo(d)).toBe(true);
    conferirInvariante(sim);
  });

  it('entrega um pacote passando pela API e pela fila', () => {
    const sim = new Simulacao({ aleatorio: semente(1), intervaloEnvio: 1e9 });
    const p = sim.emitir('portal', 'erp');
    expect(p.local).toBe('origem-api');
    sim.avancar(1000);
    expect(sim.pacotes()[0].local).toBe('api-fila');
    sim.avancar(1000);
    sim.avancar(1000);
    expect(sim.contagens()).toMatchObject({ enviados: 1, entregues: 1, emFila: 0, emTransito: 0 });
    expect(sim.registro).toEqual([{ id: p.id, destino: 'erp', ordemFila: 1 }]);
  });

  it('acumula na fila os pacotes de um sistema derrubado, sem perder nenhum', () => {
    const sim = new Simulacao({ aleatorio: semente(2), intervaloEnvio: 1e9 });
    sim.derrubar('erp');
    sim.emitir('portal', 'erp');
    sim.emitir('pagamentos', 'erp');
    sim.emitir('portal', 'crm');
    sim.avancar(5000);
    const c = sim.contagens();
    expect(sim.filaPorDestino()).toEqual({ erp: 2, crm: 0, bi: 0 });
    expect(c).toMatchObject({ enviados: 3, entregues: 1, emFila: 2, emTransito: 0 });
    expect(sim.registro.every((e) => e.destino !== 'erp')).toBe(true);
    conferirInvariante(sim);
  });

  it('entrega tudo em ordem de chegada quando o sistema volta, sem duplicar', () => {
    const sim = new Simulacao({ aleatorio: semente(3), intervaloEnvio: 1e9 });
    sim.derrubar('bi');
    const enviados = [
      sim.emitir('pagamentos', 'bi'),
      sim.emitir('whatsapp', 'bi'),
      sim.emitir('pagamentos', 'bi'),
      sim.emitir('whatsapp', 'bi'),
    ];
    sim.avancar(3000);
    expect(sim.filaPorDestino().bi).toBe(4);
    sim.restaurar('bi');
    expect(sim.estaAtivo('bi')).toBe(true);
    sim.avancar(10000);
    expect(sim.contagens()).toMatchObject({ enviados: 4, entregues: 4, emFila: 0, emTransito: 0 });
    expect(sim.registro.map((e) => e.id)).toEqual(enviados.map((p) => p.id));
    conferirEntregas(sim);
  });

  it('devolve à fila o que estava a caminho quando o destino cai', () => {
    const sim = new Simulacao({ aleatorio: semente(4), intervaloEnvio: 1e9 });
    sim.emitir('portal', 'crm');
    sim.emitir('whatsapp', 'crm');
    sim.avancar(1900); // ambos já na fila ou a caminho do CRM
    sim.derrubar('crm');
    conferirInvariante(sim);
    sim.avancar(5000);
    expect(sim.contagens().entregues).toBe(0);
    expect(sim.filaPorDestino().crm).toBe(2);
    sim.restaurar('crm');
    sim.avancar(5000);
    expect(sim.contagens()).toMatchObject({ enviados: 2, entregues: 2, emFila: 0 });
    conferirEntregas(sim);
  });

  it('aceita derrubar várias vezes e restaurar sem ter derrubado', () => {
    const sim = new Simulacao({ aleatorio: semente(5), intervaloEnvio: 1e9 });
    sim.restaurar('erp');
    sim.derrubar('erp');
    sim.derrubar('erp');
    sim.emitir('portal', 'erp');
    sim.avancar(4000);
    sim.restaurar('erp');
    sim.restaurar('erp');
    sim.avancar(4000);
    expect(sim.contagens()).toMatchObject({ enviados: 1, entregues: 1, emFila: 0, emTransito: 0 });
  });

  it('mantém os outros sistemas entregando enquanto um está fora', () => {
    const sim = new Simulacao({ aleatorio: semente(6), intervaloEnvio: 100 });
    sim.derrubar('erp');
    sim.avancar(8000);
    expect(sim.registro.some((e) => e.destino === 'crm' || e.destino === 'bi')).toBe(true);
    expect(sim.registro.every((e) => e.destino !== 'erp')).toBe(true);
    expect(sim.filaPorDestino().erp).toBeGreaterThan(0);
    conferirInvariante(sim);
  });

  it('segura o envio automático em vez de descartar quando há pacotes demais', () => {
    const sim = new Simulacao({ aleatorio: semente(7), intervaloEnvio: 10, maxVivos: 5 });
    for (const d of DESTINOS) sim.derrubar(d);
    sim.avancar(60000);
    const c = sim.contagens();
    expect(c.emFila + c.emTransito).toBeLessThanOrEqual(5);
    expect(c.enviados).toBe(c.entregues + c.emFila + c.emTransito);
    expect(c.entregues).toBe(0);
  });

  it('mantém a invariante em 200 sequências aleatórias de derrubar, restaurar e enviar', () => {
    for (let s = 1; s <= 200; s++) {
      const acaso = semente(s * 7919);
      const sim = new Simulacao({ aleatorio: acaso, intervaloEnvio: 80, duracaoTrecho: 300, intervaloLiberacao: 40 });
      for (let i = 0; i < 120; i++) {
        const r = acaso();
        const destino: Destino = DESTINOS[Math.floor(acaso() * DESTINOS.length)];
        if (r < 0.2) sim.derrubar(destino);
        else if (r < 0.35) sim.restaurar(destino);
        else if (r < 0.5) sim.alternar(destino);
        else if (r < 0.65) sim.emitir();
        else sim.avancar(acaso() * 400);
        conferirInvariante(sim);
      }
      conferirEntregas(sim);
    }
  });

  it('entrega todos os pacotes emitidos depois de restaurar tudo e parar de emitir', () => {
    for (let s = 1; s <= 50; s++) {
      const acaso = semente(s * 104729);
      const sim = new Simulacao({ aleatorio: acaso, intervaloEnvio: 1e12, duracaoTrecho: 200, intervaloLiberacao: 30 });
      for (let i = 0; i < 150; i++) {
        const r = acaso();
        const destino: Destino = DESTINOS[Math.floor(acaso() * DESTINOS.length)];
        if (r < 0.2) sim.derrubar(destino);
        else if (r < 0.4) sim.restaurar(destino);
        else if (r < 0.7) sim.emitir();
        else sim.avancar(acaso() * 300);
        conferirInvariante(sim);
      }
      for (const d of DESTINOS) sim.restaurar(d);
      sim.avancar(60000);
      const c = sim.contagens();
      expect(c.entregues).toBe(c.enviados);
      expect(c.emFila + c.emTransito).toBe(0);
      expect(sim.registro).toHaveLength(Math.min(c.enviados, 2000));
      conferirEntregas(sim);
    }
  });
});
