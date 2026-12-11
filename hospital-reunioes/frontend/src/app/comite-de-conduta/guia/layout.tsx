import { ApresentacaoDoComite } from "@/components/conduta/ApresentacaoDoComite";
import { AppShell } from "@/components/layout/AppShell";
import { requireGuiaDoRitoAccess, telasDoComite } from "@/lib/conduta/guard";
import { precisaDaApresentacao } from "@/lib/conduta/guia";
import { ModuloDaConduta } from "@/components/conduta/ModuloDaConduta";

/**
 * Layout do Guia do rito do Comitê de Conduta (issue #1842): AppShell e o
 * gate no servidor. Fica fora do grupo `(comite)`, como Membros e
 * Configurações, porque o portão dos casos recusa o membro sem o Termo
 * assinado, e ele também lê o guia.
 */
export default async function GuiaDoRitoLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireGuiaDoRitoAccess();
  const telas = await telasDoComite();

  const nome = (user.user_metadata?.nome as string) || user.email?.split("@")[0] || "Usuário";

  return (
    <AppShell userName={nome} userEmail={user.email}>
      <ModuloDaConduta telas={telas}>{children}</ModuloDaConduta>
      {precisaDaApresentacao(user) && <ApresentacaoDoComite pessoa={user.id} />}
    </AppShell>
  );
}
