// Apoio dos testes: o jsdom não tem matchMedia, IntersectionObserver nem Canvas de verdade.
import { vi } from 'vitest';

// pequena: até 640 px (versão leve). faixa: abaixo de 1024 px (padrão: igual a pequena).
export function simularMedia(opcoes: { reduzir?: boolean; pequena?: boolean; faixa?: boolean } = {}) {
  const faixa = opcoes.faixa ?? !!opcoes.pequena;
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consulta.includes('prefers-reduced-motion')
      ? !!opcoes.reduzir
      : consulta.includes('max-width: 640px')
        ? !!opcoes.pequena
        : consulta.includes('max-width: 1023px')
          ? faixa
          : false,
    media: consulta,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

export type ContextoFalso = Record<string, ReturnType<typeof vi.fn>> & { chamadas: string[] };

export function simularCanvas(): ContextoFalso {
  const chamadas: string[] = [];
  const base: Record<string, unknown> = { chamadas };
  const ctx = new Proxy(base, {
    get(alvo, nome: string) {
      if (nome in alvo) return alvo[nome];
      return (..._args: unknown[]) => {
        chamadas.push(nome);
      };
    },
    set(alvo, nome: string, valor) {
      alvo[nome] = valor;
      return true;
    },
  }) as unknown as ContextoFalso;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() => ctx) as unknown as HTMLCanvasElement['getContext'],
  );
  return ctx;
}

export class ObservadorFalso {
  static instancias: ObservadorFalso[] = [];
  desconectado = false;
  constructor(private aviso: (entradas: Array<{ isIntersecting: boolean }>) => void) {
    ObservadorFalso.instancias.push(this);
  }
  observe() {}
  unobserve() {}
  disconnect() {
    this.desconectado = true;
  }
  emitir(isIntersecting: boolean) {
    this.aviso([{ isIntersecting }]);
  }
}

export function simularObservador() {
  ObservadorFalso.instancias = [];
  vi.stubGlobal('IntersectionObserver', ObservadorFalso);
  return ObservadorFalso;
}

// requestAnimationFrame controlado: nada roda até chamar quadro().
export function simularQuadros() {
  let proximo = 1;
  const pendentes = new Map<number, FrameRequestCallback>();
  const pedir = vi.fn((cb: FrameRequestCallback) => {
    const id = proximo++;
    pendentes.set(id, cb);
    return id;
  });
  const cancelar = vi.fn((id: number) => {
    pendentes.delete(id);
  });
  vi.stubGlobal('requestAnimationFrame', pedir);
  vi.stubGlobal('cancelAnimationFrame', cancelar);
  return {
    pedir,
    cancelar,
    pendentes: () => pendentes.size,
    quadro(tempo: number) {
      const cbs = [...pendentes.values()];
      pendentes.clear();
      for (const cb of cbs) cb(tempo);
    },
  };
}

export function definirAba(estado: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: estado, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}
