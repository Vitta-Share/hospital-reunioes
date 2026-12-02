import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /minhas-pendencias no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Minhas pendências");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
