import { ApresentacaoDoComite } from "@/components/conduta/ApresentacaoDoComite";
import { AppShell } from "@/components/layout/AppShell";
import { requireMembrosDoComiteAccess, telasDoComite } from "@/lib/conduta/guard";
import { precisaDaApresentacao } from "@/lib/conduta/guia";
import { ModuloDaConduta } from "@/components/conduta/ModuloDaConduta";

/**
 * Layout da tela Membros do Comitê de Conduta (issue #1822): AppShell e o
 * gate no servidor, antes de a página existir. Quem a rota recusa (o super
 * admin sem a diretoria executiva inclusive) volta ao início.
 */
export default async function MembrosDoComiteLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireMembrosDoComiteAccess();
  const telas = await telasDoComite();

  const nome = (user.user_metadata?.nome as string) || user.email?.split("@")[0] || "Usuário";

  return (
    <AppShell userName={nome} userEmail={user.email}>
      <ModuloDaConduta telas={telas}>{children}</ModuloDaConduta>
      {precisaDaApresentacao(user) && <ApresentacaoDoComite pessoa={user.id} />}
    </AppShell>
  );
}
