/**
 * Roda uma vez quando o servidor do Next sobe.
 *
 * Dados fictícios (issue #2485): com NEXT_PUBLIC_DADOS_FICTICIOS=1, o fetch do
 * servidor (guardas das áreas, layouts) responde com dados inventados e nada
 * sai para a API nem para o Supabase. Sem a chave, o ramo some no build.
 */
export async function register() {
  if (process.env.NEXT_PUBLIC_DADOS_FICTICIOS === "1" && process.env.NEXT_RUNTIME === "nodejs") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const camada = require("@/lib/dados-ficticios/servidor") as typeof import("@/lib/dados-ficticios/servidor");
    camada.instalarNoServidor();
  }
}
