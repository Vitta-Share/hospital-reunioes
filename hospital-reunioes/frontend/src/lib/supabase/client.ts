import { createBrowserClient } from "@supabase/ssr";

function clienteDeVerdade() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

export function createClient() {
  // Dados fictícios (issue #2485): o login é inventado e nada sai para o
  // Supabase. Sem a chave, o Next apaga este ramo e a camada fica fora do
  // bundle; por isso o `require` dentro dele, e não um import no topo.
  if (process.env.NEXT_PUBLIC_DADOS_FICTICIOS === "1") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const camada = require("@/lib/dados-ficticios/navegador") as typeof import("@/lib/dados-ficticios/navegador");
    return camada.supabaseDoNavegador() as unknown as ReturnType<typeof clienteDeVerdade>;
  }
  return clienteDeVerdade();
}
