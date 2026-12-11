import { PESSOAS, PREFIXO_DO_TOKEN, type Acesso } from "./acessos";

/*
 * O login fictício (issue #2485): no lugar do cliente do Supabase, um cliente
 * que só sabe o `auth` que o app usa e responde com a pessoa inventada do
 * acesso escolhido no "Ver como". Nenhum pedido sai para o Supabase. O token
 * da sessão carrega o acesso (`ficticio.<acesso>`), e é por ele que o fetch
 * fictício sabe quem pergunta, no navegador e no servidor.
 */

function usuario(acesso: Acesso) {
  const p = PESSOAS[acesso].participante;
  return {
    id: p.id,
    email: p.email,
    aud: "authenticated",
    role: "authenticated",
    created_at: "2026-01-01T00:00:00.000Z",
    app_metadata: {},
    // Os cartões do primeiro acesso ao Comitê já vistos: senão cobrem a página do caso (issue #2408).
    user_metadata: { nome: p.nome_completo, conduta_apresentacao_vista_em: "2026-01-01T00:00:00Z" },
  };
}

function sessao(acesso: Acesso) {
  return {
    access_token: `${PREFIXO_DO_TOKEN}${acesso}`,
    refresh_token: "ficticio",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: usuario(acesso),
  };
}

export function clienteFicticio(lerAcesso: () => Acesso) {
  const ok = <T>(data: T) => Promise.resolve({ data, error: null });
  return {
    auth: {
      getUser: () => ok({ user: usuario(lerAcesso()) }),
      getSession: () => ok({ session: sessao(lerAcesso()) }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: () => ok({ user: usuario(lerAcesso()), session: sessao(lerAcesso()) }),
      signOut: () => Promise.resolve({ error: null }),
      updateUser: () => ok({ user: usuario(lerAcesso()) }),
      resetPasswordForEmail: () => ok({}),
      exchangeCodeForSession: () => ok({ user: usuario(lerAcesso()), session: sessao(lerAcesso()) }),
    },
  };
}
