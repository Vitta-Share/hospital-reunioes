import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /ouvidoria-setor/elogio no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Um elogio para a sua equipe");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
