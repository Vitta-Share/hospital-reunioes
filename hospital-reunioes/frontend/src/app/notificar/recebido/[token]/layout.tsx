import { abaDaTelaPublica } from "@/lib/aba-da-tela-publica";

/** A aba do navegador de /notificar/recebido no visual novo (issue #2404). */
export function generateMetadata() {
  return abaDaTelaPublica("Notificação recebida");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
