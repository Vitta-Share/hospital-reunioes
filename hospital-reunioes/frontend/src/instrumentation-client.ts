/**
 * Roda no navegador antes de a tela montar.
 *
 * Dados fictícios (issue #2485): com NEXT_PUBLIC_DADOS_FICTICIOS=1, o fetch da
 * janela responde com dados inventados e nada sai para a API nem para o
 * Supabase. Sem a chave, o ramo some no build e a camada fica fora do bundle.
 */
if (process.env.NEXT_PUBLIC_DADOS_FICTICIOS === "1") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const camada = require("@/lib/dados-ficticios/navegador") as typeof import("@/lib/dados-ficticios/navegador");
  camada.instalarNoNavegador();
}

export {};
