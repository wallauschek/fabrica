'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { criarLoop, useReduzirMovimento, useTelaPequena } from '@/animacao';
import { preencher } from '@/conteudo';
import type { Integracoes } from '@/conteudo';
import { QuadroMapa } from './QuadroMapa';
import { Simulacao } from './simulacao';
import type { Pacote } from './simulacao';
import { NOS, entradaEm, saidaDe } from './topologia';
import type { Destino, Ponto } from './topologia';

const CIANO = '#35D6E8';
const MAX_NA_FILA_DESENHADOS = 18;
// Em reduzir movimento não há laço: cada clique avança a simulação de uma vez.
const SALTO_AO_DERRUBAR = 4000;
const SALTO_AO_RESTAURAR = 8000;

type Visao = {
  ativo: Record<Destino, boolean>;
  fila: Record<Destino, number>;
  enviados: number;
  entregues: number;
  emFila: number;
};

function ler(sim: Simulacao): Visao {
  const c = sim.contagens();
  return {
    ativo: { erp: sim.estaAtivo('erp'), crm: sim.estaAtivo('crm'), bi: sim.estaAtivo('bi') },
    fila: sim.filaPorDestino(),
    enviados: c.enviados,
    entregues: c.entregues,
    emFila: c.emFila,
  };
}

const chave = (v: Visao) => JSON.stringify(v);

function entre(a: Ponto, b: Ponto, t: number): Ponto {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function posicaoDoPacote(p: Pacote, indiceNaFila: number): Ponto {
  if (p.local === 'origem-api') return entre(saidaDe(p.origem), entradaEm('api'), p.progresso);
  if (p.local === 'api-fila') return entre(saidaDe('api'), entradaEm('fila'), p.progresso);
  if (p.local === 'fila-destino') return entre(saidaDe('fila'), entradaEm(p.destino), p.progresso);
  const coluna = indiceNaFila % 6;
  const linha = Math.floor(indiceNaFila / 6);
  return { x: NOS.fila.x + 2 + coluna * 2.1, y: NOS.fila.y + 12 + linha * 3.2 };
}

export function desenharPacotes(
  ctx: CanvasRenderingContext2D,
  largura: number,
  altura: number,
  pacotes: readonly Pacote[],
  leve: boolean,
) {
  ctx.clearRect(0, 0, largura, altura);
  ctx.fillStyle = CIANO;
  const lado = leve ? 4 : 5;
  const naFila: Record<Destino, number> = { erp: 0, crm: 0, bi: 0 };
  let desenhadosNaFila = 0;
  for (const p of pacotes) {
    let indice = 0;
    if (p.local === 'fila') {
      indice = desenhadosNaFila++;
      naFila[p.destino] += 1;
      if (indice >= MAX_NA_FILA_DESENHADOS) continue;
    }
    const ponto = posicaoDoPacote(p, indice);
    ctx.fillRect((ponto.x / 100) * largura - lado / 2, (ponto.y / 100) * altura - lado / 2, lado, lado);
  }
}

type Props = { textos: Integracoes; descricaoId?: string };

export function MapaIntegracoes({ textos, descricaoId = 'mapa-instrucao' }: Props) {
  const [sim] = useState(() => new Simulacao());
  const reduzir = useReduzirMovimento();
  const leve = useTelaPequena();
  const [visao, setVisao] = useState<Visao>(() => ler(sim));
  const [mensagem, setMensagem] = useState('');
  const quadroRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ultimaChave = useRef(chave(visao));
  const aguardandoEsvaziar = useRef(false);

  const sincronizar = useCallback(() => {
    const nova = ler(sim);
    const k = chave(nova);
    if (k !== ultimaChave.current) {
      ultimaChave.current = k;
      setVisao(nova);
    }
    if (aguardandoEsvaziar.current && nova.emFila === 0) {
      aguardandoEsvaziar.current = false;
      setMensagem(textos.mensagens.filaVazia);
    }
  }, [sim, textos.mensagens.filaVazia]);

  const desenhar = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const largura = canvas.clientWidth;
    const altura = canvas.clientHeight;
    const escala = Math.min(window.devicePixelRatio || 1, leve ? 1 : 2);
    if (canvas.width !== Math.round(largura * escala) || canvas.height !== Math.round(altura * escala)) {
      canvas.width = Math.round(largura * escala);
      canvas.height = Math.round(altura * escala);
    }
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    desenharPacotes(ctx, largura, altura, sim.pacotes(), leve);
  }, [sim, leve]);

  // Quadro fixo e laço de animação. Com reduzir movimento só desenha um quadro, sem laço.
  useEffect(() => {
    if (reduzir) {
      if (sim.contagens().enviados === 0) {
        sim.emitir('portal', 'erp');
        sim.emitir('pagamentos', 'bi');
        sim.avancar(500);
        sim.emitir('whatsapp', 'crm');
        sim.avancar(400);
      }
      sincronizar();
      desenhar();
      return;
    }
    desenhar();
    const quadro = quadroRef.current;
    if (!quadro) return;
    let ultimaLeitura = 0;
    const laco = criarLoop(
      quadro,
      (agora, dt) => {
        sim.avancar(dt);
        desenhar();
        if (agora - ultimaLeitura > 250) {
          ultimaLeitura = agora;
          sincronizar();
        }
      },
      { fps: leve ? 30 : 60 },
    );
    return () => laco.parar();
  }, [reduzir, leve, sim, sincronizar, desenhar]);

  const alternar = useCallback(
    (destino: Destino) => {
      const estavaAtivo = sim.estaAtivo(destino);
      const naFilaAntes = sim.filaPorDestino()[destino];
      const sistema = textos.sistemas[destino];
      sim.alternar(destino);
      if (estavaAtivo) {
        aguardandoEsvaziar.current = false;
        setMensagem(preencher(textos.mensagens.foraDoAr, { sistema }));
      } else {
        aguardandoEsvaziar.current = naFilaAntes > 0;
        setMensagem(preencher(textos.mensagens.restaurado, { sistema, n: naFilaAntes }));
      }
      if (reduzir) {
        sim.avancar(estavaAtivo ? SALTO_AO_DERRUBAR : SALTO_AO_RESTAURAR);
        desenhar();
      }
      sincronizar();
    },
    [sim, reduzir, textos, sincronizar, desenhar],
  );

  const estadoGeral = useMemo(
    () => [
      [textos.rotulos.enviados, visao.enviados, ''],
      [textos.rotulos.naFila, visao.emFila, ''],
      [textos.rotulos.entregues, visao.entregues, 'entregues'],
    ] as const,
    [textos.rotulos, visao.enviados, visao.emFila, visao.entregues],
  );

  return (
    <div>
      <p className="texto-corrido" id={descricaoId}>
        {textos.instrucao}
      </p>
      <div ref={quadroRef}>
        <QuadroMapa
          textos={textos}
          ativo={visao.ativo}
          fila={visao.fila}
          filaTotal={visao.emFila}
          aoAlternar={alternar}
          descricaoId={descricaoId}
        >
          <canvas ref={canvasRef} className="mapa-canvas" aria-hidden="true" />
        </QuadroMapa>
      </div>
      <div className="mapa-estado" role="group" aria-label={textos.rotulos.status}>
        {estadoGeral.map(([rotulo, valor, classe]) => (
          <span key={rotulo} className={classe}>
            <strong>{valor}</strong> {rotulo}
          </span>
        ))}
      </div>
      <p className="mapa-mensagem" role="status" aria-live="polite" aria-atomic="true">
        {mensagem}
      </p>
    </div>
  );
}
