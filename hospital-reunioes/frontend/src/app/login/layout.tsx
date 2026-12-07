import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /login no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Entrar");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
