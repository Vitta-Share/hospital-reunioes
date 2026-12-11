import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { VISUAL_DO_HOSPITAL, visualNovoLigado } from "@/lib/visual-novo";
// A `<meta name="theme-color">` não lê variável CSS: o valor vem do JSON de
// tokens, que o teste amarra ao `globals.css` (issue #2397).
import TOKENS_FORA_DO_CSS from "./tokens-fora-do-css.json";
// Com a chave do visual novo ligada, a cor é a do pacote do design system,
// amarrada ao `tokens.css` pelo `virada-dos-tokens.test.ts` (issue #2400).
import TOKENS_DO_PACOTE_FORA_DO_CSS from "./tokens-do-pacote-fora-do-css.json";

export const metadata: Metadata = {
  title: "Hospital São Matheus · Plataforma de Gestão",
  description:
    "Plataforma de gestão do Hospital São Matheus: reuniões, POPs e Ouvidoria.",
  applicationName: "Hospital São Matheus · Plataforma de Gestão",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Gestão HSM",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: visualNovoLigado()
    ? TOKENS_DO_PACOTE_FORA_DO_CSS["--cor-superficie-marca"]
    : TOKENS_FORA_DO_CSS["--color-marca"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // A chave do visual novo (issue #2382, ADR 0118): os tokens novos valem
    // sob este atributo, que só aparece com NEXT_PUBLIC_VISUAL_NOVO=1.
    <html
      lang="pt-BR"
      data-visual={visualNovoLigado() ? VISUAL_DO_HOSPITAL : undefined}
    >
      <body className="antialiased">
        <ToastProvider>{children}</ToastProvider>
        {/* O "Ver como" dos dados fictícios (issue #2485): sem a chave, o
            ramo some no build e o seletor fica fora do bundle. */}
        {process.env.NEXT_PUBLIC_DADOS_FICTICIOS === "1"
          ? (() => {
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              const { VerComo } = require("@/lib/dados-ficticios/VerComo") as typeof import("@/lib/dados-ficticios/VerComo");
              return <VerComo />;
            })()
          : null}
      </body>
    </html>
  );
}
