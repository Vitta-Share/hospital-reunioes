import { acessoDoCookie } from "./acessos";
import { envolverFetch } from "./fetch";
import { clienteFicticio } from "./supabase";

/*
 * A camada de dados fictícios no navegador (issue #2485). Só é carregada com
 * NEXT_PUBLIC_DADOS_FICTICIOS=1, pelo `instrumentation-client.ts` (antes de a
 * tela montar), pelo `lib/supabase/client.ts` e pelo layout raiz.
 */

function acessoDoNavegador() {
  return acessoDoCookie(typeof document === "undefined" ? "" : document.cookie);
}

export function supabaseDoNavegador() {
  return clienteFicticio(acessoDoNavegador);
}

/** Troca o `fetch` da janela pelo fictício. */
export function instalarNoNavegador() {
  window.fetch = envolverFetch(window.fetch.bind(window), {
    apiBase: process.env.NEXT_PUBLIC_API_URL || "",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    acessoAtual: acessoDoNavegador,
    origem: window.location.origin,
  });
}
