import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import { conteudo } from '@/conteudo';
import './globals.css';

const texto = Space_Grotesk({ subsets: ['latin'], variable: '--font-texto', display: 'swap' });
const codigo = JetBrains_Mono({ subsets: ['latin'], variable: '--font-codigo', display: 'swap' });

export const metadata: Metadata = {
  title: `${conteudo.nome} | ${conteudo.titulo}`,
  description: conteudo.resumo,
};

export const viewport: Viewport = { themeColor: '#0B0F14', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={conteudo.idioma} className={`${texto.variable} ${codigo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
