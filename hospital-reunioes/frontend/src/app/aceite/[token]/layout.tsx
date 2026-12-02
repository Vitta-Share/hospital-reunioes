import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /aceite no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Aceite da Ata");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
