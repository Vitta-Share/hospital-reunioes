import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /reset-password/update no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Redefinir senha");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
