import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { TopoDasPendencias } from "@/components/pendencias/modulo/TopoDasPendencias";
import { visualNovoLigado } from "@/lib/visual-novo";

export default async function PendenciasLayout({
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
      {visualNovoLigado() ? (
        // O topo comum das três abas (issue #2406): fica no layout, então a
        // faixa, os cartões e as abas não mudam de lugar ao trocar de aba.
        <div className="flex flex-col gap-(--espaco-4)" style={{ minWidth: 0 }}>
          <Suspense fallback={null}>
            <TopoDasPendencias />
          </Suspense>
          {children}
        </div>
      ) : (
        children
      )}
    </AppShell>
  );
}
