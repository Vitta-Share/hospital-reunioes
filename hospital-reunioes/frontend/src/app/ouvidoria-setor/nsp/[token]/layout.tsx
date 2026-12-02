import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /ouvidoria-setor/nsp no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Manifestação para o NSP");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
