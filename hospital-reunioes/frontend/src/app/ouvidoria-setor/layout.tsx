import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /ouvidoria-setor e do link do responsável no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Demanda da Ouvidoria");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
