'use client';

import { useEffect, useRef } from 'react';
import { criarLoop, useFaixaPropria, useReduzirMovimento, useTelaPequena } from '@/animacao';
import { limiteTitulo } from '@/pontos';
import {
  NUM_PLANOS,
  OPACIDADE_BIT,
  OPACIDADE_CONTORNO,
  avancarCena,
  cenaEstatica,
  criarCena,
  pontoDoPacote,
  projetar,
} from './planos';
import type { Cena, Dim, Vista } from './planos';

const CIANO = [53, 214, 232];
const SECUNDARIO = [147, 163, 179];

const dimensao = (leve: boolean): Dim => (leve ? { colunas: 12, linhas: 4 } : { colunas: 22, linhas: 6 });

function desenharCena(ctx: CanvasRenderingContext2D, cena: Cena, dim: Dim, v: Vista, rotulos: readonly string[], leve: boolean) {
  ctx.clearRect(0, 0, v.largura, v.altura);
  const tamanho = leve ? 10 : 12;
  ctx.font = `${tamanho}px 'JetBrains Mono', ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let k = 0; k < NUM_PLANOS; k++) {
    const plano = cena.planos[k];
    // Contorno fino do plano.
    const cantos = [projetar(k, 0, 0, v), projetar(k, 1, 0, v), projetar(k, 1, 1, v), projetar(k, 0, 1, v)];
    ctx.strokeStyle = `rgba(${SECUNDARIO.join(',')},${OPACIDADE_CONTORNO})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cantos[0].x, cantos[0].y);
    for (const c of cantos.slice(1)) ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.stroke();
    // Bits.
    for (let l = 0; l < dim.linhas; l++) {
      for (let c = 0; c < dim.colunas; c++) {
        const i = l * dim.colunas + c;
        const brilho = plano.brilho[i];
        const ponto = projetar(k, (c + 0.5) / dim.colunas, (l + 0.5) / dim.linhas, v);
        ctx.fillStyle =
          brilho > 0.04
            ? `rgba(${CIANO.join(',')},${(OPACIDADE_BIT + (1 - OPACIDADE_BIT) * Math.min(1, brilho)).toFixed(2)})`
            : `rgba(${SECUNDARIO.join(',')},${OPACIDADE_BIT})`;
        ctx.fillText(plano.bits[i] ? '1' : '0', ponto.x, ponto.y);
      }
    }
    // Rótulo do plano.
    const inicio = projetar(k, 0, 0, v);
    ctx.textAlign = 'left';
    ctx.fillStyle = `rgba(${SECUNDARIO.join(',')},0.8)`;
    ctx.fillText(rotulos[k] ?? '', Math.max(8, inicio.x - 4), inicio.y - tamanho);
    ctx.textAlign = 'center';
  }
  // Pacotes.
  ctx.fillStyle = `rgb(${CIANO.join(',')})`;
  const lado = leve ? 4 : 6;
  for (const p of cena.pacotes) {
    const ponto = pontoDoPacote(p, v);
    ctx.fillRect(ponto.x - lado / 2, ponto.y - lado / 2, lado, lado);
  }
}

// Planos SYS, API e DATA do hero: à direita do título no computador e em faixa própria abaixo
// dos botões em telas menores. É decorativo: o texto não depende dele.
export function HeroCanvas({ rotulos }: { rotulos: readonly string[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduzir = useReduzirMovimento();
  const leve = useTelaPequena();
  const faixa = useFaixaPropria();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dim = dimensao(leve);
    const vista: Vista = { largura: 0, altura: 0, rolagem: 0, mouseX: 0, mouseY: 0, estreito: faixa, limiteEsquerdo: 0 };
    const alvo = { x: 0, y: 0 };

    const medir = () => {
      const largura = canvas.clientWidth;
      const altura = canvas.clientHeight;
      const escala = Math.min(window.devicePixelRatio || 1, leve ? 1 : 2);
      if (canvas.width !== Math.round(largura * escala) || canvas.height !== Math.round(altura * escala)) {
        canvas.width = Math.round(largura * escala);
        canvas.height = Math.round(altura * escala);
      }
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
      vista.largura = largura;
      vista.altura = altura;
      vista.limiteEsquerdo = limiteTitulo(largura);
    };

    if (reduzir) {
      // Quadro fixo: sem laço, sem rolagem e sem mouse.
      const cena = cenaEstatica(dim, () => 0.37);
      const redesenhar = () => {
        medir();
        desenharCena(ctx, cena, dim, vista, rotulos, leve);
      };
      redesenhar();
      window.addEventListener('resize', redesenhar);
      return () => window.removeEventListener('resize', redesenhar);
    }

    const cena = criarCena(dim, Math.random);
    const secao = canvas.parentElement ?? canvas;
    const aoRolar = () => {
      const altura = secao.getBoundingClientRect().height || 1;
      vista.rolagem = Math.max(0, Math.min(1, window.scrollY / altura));
    };
    const aoMover = (e: PointerEvent) => {
      const caixa = secao.getBoundingClientRect();
      alvo.x = ((e.clientX - caixa.left) / (caixa.width || 1)) * 2 - 1;
      alvo.y = ((e.clientY - caixa.top) / (caixa.height || 1)) * 2 - 1;
    };
    aoRolar();
    window.addEventListener('scroll', aoRolar, { passive: true });
    if (!leve) secao.addEventListener('pointermove', aoMover as EventListener, { passive: true });

    medir();
    desenharCena(ctx, cena, dim, vista, rotulos, leve);
    const laco = criarLoop(
      canvas,
      (_agora, dt) => {
        medir();
        // O mouse segue o alvo aos poucos, para a reação ser leve.
        vista.mouseX += (alvo.x - vista.mouseX) * Math.min(1, dt / 200);
        vista.mouseY += (alvo.y - vista.mouseY) * Math.min(1, dt / 200);
        avancarCena(cena, dim, dt, Math.random, leve ? 2 : 4);
        desenharCena(ctx, cena, dim, vista, rotulos, leve);
      },
      { fps: leve ? 30 : 60 },
    );
    return () => {
      laco.parar();
      window.removeEventListener('scroll', aoRolar);
      secao.removeEventListener('pointermove', aoMover as EventListener);
    };
  }, [reduzir, leve, faixa, rotulos]);

  return <canvas ref={canvasRef} className="hero-canvas" aria-hidden="true" />;
}
