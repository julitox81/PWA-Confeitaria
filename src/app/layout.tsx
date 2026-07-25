/**
 * Arquivo: src/app/layout.tsx
 * Módulo: Layout Raiz e Configuração PWA
 * Desenvolvido por: Júlio Carnicelli
 */

import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "../context/StoreContext";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Painel da Cozinha — Multi-Tenant",
    template: "%s | Cockpit Master",
  },
  description: "Sistema de Gestão de Pedidos e Entregas em Tempo Real",
  authors: [{ name: "Júlio Carnicelli" }],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Painel Cozinha",
  },
};

export const viewport: Viewport = {
  themeColor: "#db2777",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-100 text-slate-800">
        <StoreProvider>
          {children}
        </StoreProvider>
      </body>
    </html>
  );
}