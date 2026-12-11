import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";

/**
 * O ok da notificação externa (issue #2533): pede login, mas não o módulo do
 * Núcleo. O titular da Farmácia e o da CCIH não são do Núcleo; quem pode dar
 * o ok, o servidor decide.
 */
export default async function NotificacaoExternaLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const nome = (user.user_metadata?.nome as string) || user.email?.split("@")[0] || "Usuário";

  return (
    <AppShell userName={nome} userEmail={user.email}>
      {children}
    </AppShell>
  );
}
