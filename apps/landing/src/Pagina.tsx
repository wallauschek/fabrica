import type { Conteudo } from './conteudo';
import { HeroCanvas } from './hero/HeroCanvas';
import { MapaIntegracoes } from './mapa/MapaIntegracoes';
import { QuadroMapa } from './mapa/QuadroMapa';

type Props = {
  conteudo: Conteudo;
  // As animações são opcionais e independentes. Sem A o hero fica só com o texto; sem C o
  // mapa de integrações aparece em quadro fixo.
  semAnimacaoA?: boolean;
  semAnimacaoC?: boolean;
};

export function Pagina({ conteudo, semAnimacaoA = false, semAnimacaoC = false }: Props) {
  const { topo, hero, entrego, servicos, integracoes, projetos, sobre, contato, rodape } = conteudo;
  const [destaqueForte, ...outrosDestaques] = entrego.destaques;

  return (
    <>
      <header className="topo">
        <div className="contorno topo-interno">
          <p className="topo-nome">{conteudo.nome}</p>
          <nav aria-label={topo.rotuloMenu}>
            <ul className="menu">
              {topo.menu.map((item) => (
                <li key={item.href}>
                  <a href={item.href}>{item.rotulo}</a>
                </li>
              ))}
            </ul>
          </nav>
          {/* Até 640 px o CSS esconde este e mostra o do hero: só um fica exposto por viewport. */}
          <p className="etiqueta topo-status">{topo.disponibilidade}</p>
        </div>
      </header>

      <main>
        <section id={hero.id} className="hero" aria-labelledby="hero-titulo">
          <div className="contorno hero-interno">
            <p className="etiqueta hero-status">{topo.disponibilidade}</p>
            <h1 id="hero-titulo" className="hero-titulo">
              {hero.titulo}
            </h1>
            <p className="hero-apoio">{hero.apoio}</p>
            <div className="acoes">
              <a className="botao botao-principal" href={hero.principal.href}>
                {hero.principal.rotulo}
              </a>
              <a className="botao botao-secundario" href={hero.secundario.href}>
                {hero.secundario.rotulo}
              </a>
            </div>
          </div>
          {semAnimacaoA ? null : <HeroCanvas rotulos={hero.planos} />}
        </section>

        <section id={entrego.id} className="secao" aria-labelledby="entrego-titulo">
          <div className="contorno">
            <p className="etiqueta" id="entrego-titulo">
              {entrego.rotulo}
            </p>
            <p className="destaque-texto">{entrego.texto}</p>
            <div className="destaques">
              <div className="destaque-forte">
                <span className="destaque-numero">{destaqueForte.valor}</span>
                <span className="destaque-legenda">{destaqueForte.descricao}</span>
              </div>
              <ul className="destaques-lista">
                {outrosDestaques.map((d) => (
                  <li key={d.valor}>
                    <strong>{d.valor}</strong>
                    <span>{d.descricao}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id={servicos.id} className="secao" aria-labelledby="servicos-titulo">
          <div className="contorno">
            <p className="etiqueta">{servicos.rotulo}</p>
            <h2 id="servicos-titulo" className="titulo-secao">
              {servicos.titulo}
            </h2>
            <ul className="cartoes">
              {servicos.itens.map((s) => (
                <li key={s.nome} className="cartao">
                  <h3>{s.nome}</h3>
                  <p>{s.descricao}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id={integracoes.id} className="secao" aria-labelledby="integracoes-titulo">
          <div className="contorno">
            <p className="etiqueta">{integracoes.rotulo}</p>
            <h2 id="integracoes-titulo" className="titulo-secao">
              {integracoes.titulo}
            </h2>
            <p className="aviso-simulacao">{integracoes.aviso}</p>
            <p className="texto-corrido" id="integracoes-descricao">
              {integracoes.descricao}
            </p>
            {semAnimacaoC ? <QuadroMapa textos={integracoes} /> : <MapaIntegracoes textos={integracoes} />}
          </div>
        </section>

        <section id={projetos.id} className="secao secao-projetos" aria-labelledby="projetos-titulo">
          <div className="contorno">
            <p className="etiqueta">{projetos.rotulo}</p>
            <h2 id="projetos-titulo" className="titulo-secao titulo-grande">
              {projetos.titulo}
            </h2>
            <ul className="cartoes cartoes-tres">
              {projetos.itens.map((p) => (
                <li key={p.nome} className="cartao">
                  <h3>{p.nome}</h3>
                  <p>{p.descricao}</p>
                  <ul className="tags">
                    {p.tecnologias.map((t) => (
                      <li key={t} className="etiqueta tag">
                        {t}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id={sobre.id} className="secao" aria-labelledby="sobre-titulo">
          <div className="contorno">
            <p className="etiqueta">{sobre.rotulo}</p>
            <h2 id="sobre-titulo" className="titulo-secao">
              {sobre.titulo}
            </h2>
            <p className="texto-corrido">{sobre.texto}</p>
            <ul className="tags">
              {sobre.tags.map((t) => (
                <li key={t} className="etiqueta tag">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id={contato.id} className="secao secao-contato" aria-labelledby="contato-titulo">
          <div className="contorno">
            <p className="etiqueta">{contato.rotulo}</p>
            <h2 id="contato-titulo" className="titulo-secao titulo-grande">
              {contato.titulo}
            </h2>
            <a className="email" href={contato.href}>
              {contato.email}
            </a>
          </div>
        </section>
      </main>

      <footer className="rodape">
        <div className="contorno rodape-interno">
          <p>{rodape.direitos}</p>
          <p>{rodape.local}</p>
        </div>
      </footer>
    </>
  );
}
