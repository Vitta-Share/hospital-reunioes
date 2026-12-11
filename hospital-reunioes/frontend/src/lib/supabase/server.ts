import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

type LojaDeCookies = Awaited<ReturnType<typeof cookies>>;

function clienteDeVerdade(cookieStore: LojaDeCookies) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Component — ignore write errors
          }
        },
      },
    }
  );
}

export async function createClient() {
  const cookieStore = await cookies();

  // Dados fictícios (issue #2485): o login é o do acesso do "Ver como". Sem a
  // chave, o Next apaga este ramo e a camada fica fora do bundle.
  if (process.env.NEXT_PUBLIC_DADOS_FICTICIOS === "1") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const camada = require("@/lib/dados-ficticios/servidor") as typeof import("@/lib/dados-ficticios/servidor");
    return camada.supabaseDoServidor((nome) => cookieStore.get(nome)?.value) as unknown as ReturnType<
      typeof clienteDeVerdade
    >;
  }

  return clienteDeVerdade(cookieStore);
}
