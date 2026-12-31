import { useSyncExternalStore } from 'react';
import { CONSULTA_CELULAR, CONSULTA_FAIXA } from './pontos';

export type Loop = { parar: () => void };

// Laço de desenho que só roda enquanto o elemento está visível na tela e a aba está aberta.
// Fora disso cancela o quadro agendado, então não acumula trabalho.
export function criarLoop(
  alvo: Element,
  quadro: (agora: number, dt: number) => void,
  opcoes: { fps?: number } = {},
): Loop {
  const intervaloMinimo = 1000 / (opcoes.fps ?? 60) - 1;
  let naTela = true;
  let abaAberta = document.visibilityState !== 'hidden';
  let agendado: number | null = null;
  let ultimo: number | null = null;
  let encerrado = false;

  const deveRodar = () => naTela && abaAberta && !encerrado;

  const passo = (agora: number) => {
    agendado = null;
    if (!deveRodar()) return;
    if (ultimo === null) ultimo = agora;
    const dt = agora - ultimo;
    if (dt >= intervaloMinimo) {
      ultimo = agora;
      quadro(agora, Math.min(dt, 100));
    }
    agendado = requestAnimationFrame(passo);
  };

  const sincronizar = () => {
    if (deveRodar()) {
      if (agendado === null) {
        ultimo = null;
        agendado = requestAnimationFrame(passo);
      }
    } else if (agendado !== null) {
      cancelAnimationFrame(agendado);
      agendado = null;
    }
  };

  const aoMudarAba = () => {
    abaAberta = document.visibilityState !== 'hidden';
    sincronizar();
  };
  document.addEventListener('visibilitychange', aoMudarAba);

  let observador: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === 'function') {
    observador = new IntersectionObserver((entradas) => {
      const ultima = entradas[entradas.length - 1];
      if (ultima) {
        naTela = ultima.isIntersecting;
        sincronizar();
      }
    });
    observador.observe(alvo);
  }

  sincronizar();

  return {
    parar() {
      encerrado = true;
      sincronizar();
      observador?.disconnect();
      document.removeEventListener('visibilitychange', aoMudarAba);
    },
  };
}

function assinarMedia(consulta: string) {
  return (aviso: () => void) => {
    if (typeof window.matchMedia !== 'function') return () => {};
    const lista = window.matchMedia(consulta);
    lista.addEventListener('change', aviso);
    return () => lista.removeEventListener('change', aviso);
  };
}

function useMedia(consulta: string): boolean {
  return useSyncExternalStore(
    assinarMedia(consulta),
    () => typeof window.matchMedia === 'function' && window.matchMedia(consulta).matches,
    () => false,
  );
}

export const useReduzirMovimento = () => useMedia('(prefers-reduced-motion: reduce)');
export const useTelaPequena = () => useMedia(CONSULTA_CELULAR);
export const useFaixaPropria = () => useMedia(CONSULTA_FAIXA);
