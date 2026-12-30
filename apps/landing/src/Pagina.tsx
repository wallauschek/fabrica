import type { Conteudo } from './conteudo';

export function Pagina({ conteudo }: { conteudo: Conteudo }) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-16 px-6 py-16">
      <header className="flex flex-col gap-4">
        <p className="text-sm uppercase tracking-wide text-neutral-500">{conteudo.nome}</p>
        <h1 className="text-4xl font-semibold">{conteudo.titulo}</h1>
        <p className="text-lg text-neutral-700">{conteudo.resumo}</p>
        <a className="w-fit rounded bg-neutral-900 px-4 py-2 text-white" href={conteudo.contato.href}>
          {conteudo.contato.rotulo}
        </a>
      </header>

      <section aria-labelledby="habilidades" className="flex flex-col gap-4">
        <h2 id="habilidades" className="text-2xl font-semibold">Habilidades</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {conteudo.habilidades.map((h) => (
            <li key={h.nome} className="rounded border border-neutral-200 p-4">
              <h3 className="font-medium">{h.nome}</h3>
              <p className="text-neutral-700">{h.descricao}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="contato" aria-labelledby="contato-titulo" className="flex flex-col gap-4">
        <h2 id="contato-titulo" className="text-2xl font-semibold">Contato</h2>
        <a className="underline" href={conteudo.contato.href}>{conteudo.contato.rotulo}</a>
      </section>
    </main>
  );
}
