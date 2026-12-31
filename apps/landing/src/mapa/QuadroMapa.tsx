import type { CSSProperties, ReactNode } from 'react';
import { DESTINOS, NOS, ORIGENS, ROTAS, entradaEm, saidaDe } from './topologia';
import type { Destino, NoId } from './topologia';
import type { Integracoes } from '@/conteudo';

type Props = {
  textos: Integracoes;
  ativo?: Partial<Record<Destino, boolean>>;
  fila?: Partial<Record<Destino, number>>;
  filaTotal?: number;
  // Sem esta função os destinos são só desenho (quadro fixo); com ela viram botões reais.
  aoAlternar?: (destino: Destino) => void;
  descricaoId?: string;
  // Camada decorativa por cima das linhas (o canvas dos pacotes).
  children?: ReactNode;
};

function estilo(id: NoId): CSSProperties {
  const caixa = NOS[id];
  return { left: `${caixa.x}%`, top: `${caixa.y}%`, width: `${caixa.l}%` };
}

function Linha({ de, para }: { de: { x: number; y: number }; para: { x: number; y: number } }) {
  return <line x1={de.x} y1={de.y} x2={para.x} y2={para.y} vectorEffect="non-scaling-stroke" />;
}

export function QuadroMapa({ textos, ativo, fila, filaTotal = 0, aoAlternar, descricaoId, children }: Props) {
  const nome = textos.sistemas;
  return (
    <div className="mapa" role="group" aria-label={textos.rotulos.mapa}>
      <div className="mapa-quadro">
        <svg className="mapa-linhas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {ORIGENS.map((o) => (
            <Linha key={o} de={saidaDe(o)} para={entradaEm('api')} />
          ))}
          <Linha de={saidaDe('api')} para={entradaEm('fila')} />
          {DESTINOS.map((d) => (
            <Linha key={d} de={saidaDe('fila')} para={entradaEm(d)} />
          ))}
        </svg>
        {children}
        {ORIGENS.map((o) => (
          <div key={o} className="no no-origem" style={estilo(o)} data-rotas={ROTAS[o].join(' ')}>
            {nome[o]}
          </div>
        ))}
        <div className="no no-meio" style={estilo('api')}>
          {nome.api}
        </div>
        <div className="no no-meio no-fila" style={estilo('fila')}>
          <span>{nome.fila}</span>
          <span className="no-detalhe">
            <span data-fila-total>{filaTotal}</span> {textos.rotulos.naFila}
          </span>
        </div>
        {DESTINOS.map((d) => {
          const noAr = ativo?.[d] ?? true;
          const estado = noAr ? textos.estados.ativo : textos.estados.foraDoAr;
          const conteudo = (
            <>
              <span>{nome[d]}</span>
              <span className="no-detalhe" data-estado={noAr ? 'ativo' : 'fora'}>
                {estado} · <span data-fila-destino={d}>{fila?.[d] ?? 0}</span> {textos.rotulos.naFila}
              </span>
            </>
          );
          const classe = `no no-destino ${noAr ? 'no-ativo' : 'no-fora'}`;
          return aoAlternar ? (
            <button
              key={d}
              type="button"
              className={classe}
              style={estilo(d)}
              aria-pressed={!noAr}
              aria-describedby={descricaoId}
              onClick={() => aoAlternar(d)}
            >
              {conteudo}
            </button>
          ) : (
            <div key={d} className={classe} style={estilo(d)}>
              {conteudo}
            </div>
          );
        })}
      </div>
    </div>
  );
}
