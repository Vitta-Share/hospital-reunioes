import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /notificar/acompanhar no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Acompanhar notificação");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
