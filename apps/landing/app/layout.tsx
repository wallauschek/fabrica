import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { conteudo } from '@/conteudo';
import './globals.css';

export const metadata: Metadata = {
  title: `${conteudo.nome} | ${conteudo.titulo}`,
  description: conteudo.resumo,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
