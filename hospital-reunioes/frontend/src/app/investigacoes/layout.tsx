import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";

/**
 * A investigação do Núcleo fica fora de /seguranca-do-paciente (issue #2536):
 * quem investiga pode não ser do Núcleo, e o gate do módulo o barraria. Aqui
 * só o login; quem decide quem abre é a designação, no servidor.
 */
export default async function InvestigacoesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const nome =
    (user.user_metadata?.nome as string) ||
    user.email?.split("@")[0] ||
    "Usuário";

  return (
    <AppShell userName={nome} userEmail={user.email}>
      {children}
    </AppShell>
  );
}
