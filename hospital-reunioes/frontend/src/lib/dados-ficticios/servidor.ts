import { acessoDoCookie, COOKIE_VER_COMO } from "./acessos";
import { blindarFetch } from "./fetch";
import { clienteFicticio } from "./supabase";

/*
 * A camada de dados fictícios no servidor do Next (issue #2485): as guardas
 * das áreas e os layouts perguntam ao backend pelo servidor. Só é carregada
 * com NEXT_PUBLIC_DADOS_FICTICIOS=1, pelo `instrumentation.ts` e pelo
 * `lib/supabase/server.ts`.
 */

export function supabaseDoServidor(lerCookie: (nome: string) => string | undefined) {
  // As guardas pedem o login antes de perguntar ao backend. Reinstalar aqui
  // põe no fetch os dados desta versão da camada: o `instrumentation.ts` não
  // recarrega quando um arquivo de `telas/` muda no `next dev`.
  instalarNoServidor();
  const valor = lerCookie(COOKIE_VER_COMO);
  const acesso = acessoDoCookie(valor ? `${COOKIE_VER_COMO}=${valor}` : "");
  return clienteFicticio(() => acesso);
}

/** Troca o `fetch` do servidor pelo fictício, e o mantém trocado nas recargas do `next dev`. */
export function instalarNoServidor() {
  blindarFetch(globalThis, {
    apiBase: process.env.API_PROXY_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    // O pedido do servidor leva o token fictício, que diz o acesso.
    acessoAtual: () => acessoDoCookie(""),
    origem: "http://localhost",
  });
}
