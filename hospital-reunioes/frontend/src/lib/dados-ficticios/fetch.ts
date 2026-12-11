import { acessoDoToken, type Acesso } from "./acessos";
import { responderFicticio } from "./rotas";

/*
 * O fetch da camada de dados fictícios (issue #2485). Todo pedido à API do
 * app (o `/api` do próprio front, o NEXT_PUBLIC_API_URL ou o domínio da API
 * de produção) e ao Supabase é respondido aqui, sem sair para a rede. O resto
 * (o JavaScript do Next, as fontes) segue para o fetch de verdade.
 */

/** O cabeçalho que marca toda resposta inventada pela camada. */
export const CABECALHO_FICTICIO = "x-hsm-dados-ficticios";

const HOST_DA_API_DE_PRODUCAO = "api.hospitalsaomatheus.cloud";

export type OpcoesDoFetch = {
  /** O NEXT_PUBLIC_API_URL, com o `/api` no fim. */
  apiBase: string;
  supabaseUrl: string;
  /** O acesso do "Ver como", para pedido sem token fictício. */
  acessoAtual: () => Acesso;
  /** A origem que resolve endereço relativo (o `location.origin`). */
  origem: string;
};

function semBarraNoFim(texto: string): string {
  return texto.replace(/\/+$/, "");
}

/** O caminho da API pedido (sem o prefixo), ou nulo se o pedido não é da API. */
function caminhoDaApi(url: URL, opcoes: OpcoesDoFetch): string | null {
  if (url.hostname === HOST_DA_API_DE_PRODUCAO) {
    return url.pathname.replace(/^\/api(?=\/|$)/, "") || "/";
  }
  const base = opcoes.apiBase ? new URL(semBarraNoFim(opcoes.apiBase), opcoes.origem) : null;
  if (base && url.origin === base.origin && (url.pathname === base.pathname || url.pathname.startsWith(`${base.pathname}/`))) {
    return url.pathname.slice(base.pathname.length) || "/";
  }
  if (url.origin === new URL(opcoes.origem).origin && url.pathname.startsWith("/api/")) {
    return url.pathname.slice("/api".length);
  }
  return null;
}

function ehDoSupabase(url: URL, opcoes: OpcoesDoFetch): boolean {
  if (url.hostname.endsWith(".supabase.co")) return true;
  if (!opcoes.supabaseUrl) return false;
  return url.origin === new URL(opcoes.supabaseUrl, opcoes.origem).origin;
}

function json(status: number, corpo: unknown): Response {
  const temCorpo = status !== 204 && status !== 304;
  return new Response(temCorpo ? JSON.stringify(corpo) : null, {
    status,
    headers: { "content-type": "application/json", [CABECALHO_FICTICIO]: "1" },
  });
}

export function envolverFetch(original: typeof fetch, opcoes: OpcoesDoFetch): typeof fetch {
  return async function fetchFicticio(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const pedido = entrada instanceof Request ? entrada : null;
    const texto = pedido ? pedido.url : entrada instanceof URL ? entrada.href : String(entrada);
    const url = new URL(texto, opcoes.origem);

    if (ehDoSupabase(url, opcoes)) {
      return json(503, { error: "Modo de dados fictícios: o Supabase não é chamado." });
    }
    const caminho = caminhoDaApi(url, opcoes);
    if (caminho === null) return original(entrada, init);

    const cabecalhos = new Headers(init?.headers ?? pedido?.headers);
    const token = cabecalhos.get("authorization")?.replace(/^Bearer\s+/i, "");
    const resposta = responderFicticio({
      metodo: init?.method ?? pedido?.method ?? "GET",
      caminho,
      busca: url.searchParams,
      acesso: acessoDoToken(token) ?? opcoes.acessoAtual(),
    });
    if (resposta.semDado) {
      // A rota que a tela pede e a camada ainda não tem: o aviso diz onde pôr.
      console.warn(`[dados fictícios] ${(resposta.corpo as { detail: string }).detail}`);
    }
    return json(resposta.status, resposta.corpo);
  } as typeof fetch;
}

/**
 * Troca o `fetch` do alvo pelo fictício e o mantém trocado: quem gravar outro
 * fetch depois ganha o fictício por cima dele. O `next dev` devolve o fetch
 * original a cada recarga do servidor, e sem isto os pedidos voltariam a sair.
 *
 * Chamar de novo (a versão recarregada da camada, com dados novos) refaz o
 * fictício por cima do mesmo fetch de verdade, sem empilhar.
 */
const FETCH_DE_VERDADE = Symbol.for("hsm.dados-ficticios.fetch-de-verdade");

export function blindarFetch(alvo: { fetch: typeof fetch }, opcoes: OpcoesDoFetch): void {
  const guardado = alvo as { fetch: typeof fetch; [FETCH_DE_VERDADE]?: typeof fetch };
  if (!guardado[FETCH_DE_VERDADE]) guardado[FETCH_DE_VERDADE] = alvo.fetch.bind(alvo);
  let atual = envolverFetch(guardado[FETCH_DE_VERDADE], opcoes);
  Object.defineProperty(alvo, "fetch", {
    configurable: true,
    enumerable: true,
    get: () => atual,
    set: (novo: typeof fetch) => {
      guardado[FETCH_DE_VERDADE] = novo;
      atual = envolverFetch(novo, opcoes);
    },
  });
}
