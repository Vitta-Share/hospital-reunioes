import { Suspense } from "react";

import { TopoDaCentral } from "@/components/central-de-comando/TopoDaCentral";
import { ModuloDaTecnologia } from "@/components/tecnologia/ModuloDaTecnologia";
import { requireSuperAdminNaCentral } from "@/lib/central-de-comando/guard";
import { visualNovoLigado } from "@/lib/visual-novo";

/**
 * O gate da seção Central de Comando, no servidor (ADR 0058, decisão 1).
 *
 * O layout do /admin já checou login e Super admin (ADR 0101). Este checa de
 * novo, antes de qualquer tela da seção existir: quem digita o endereço sem
 * ser Super admin volta para o início. O `AppShell` vem do layout do /admin.
 *
 * Este gate roda na entrada da seção, não a cada tela: na navegação entre as
 * telas daqui, o Partial Rendering do App Router renderiza só a página e não
 * reexecuta este layout (lição da primeira onda, #859). Por isso nenhum Server
 * Component da seção busca dado sensível confiando só nele. Hoje as páginas só
 * leem o endereço, e os números vêm do backend com o token da sessão, pelo
 * `require_super_admin` do router da Central. Página que um dia buscar dado no
 * servidor chama o `requireSuperAdminNaCentral` ela mesma.
 *
 * Com a chave do visual novo (issue #2414), o topo do módulo (faixa, cartões
 * e abas) mora aqui: fica no mesmo lugar em todas as abas, e só a página de
 * baixo muda.
 */
export default async function CentralDeComandoLayout({ children }: { children: React.ReactNode }) {
  await requireSuperAdminNaCentral();
  // A Central é do mesmo módulo da Tecnologia no design system (issue #2414).
  return (
    <ModuloDaTecnologia>
      {visualNovoLigado() && (
        <Suspense fallback={null}>
          <TopoDaCentral />
        </Suspense>
      )}
      {children}
    </ModuloDaTecnologia>
  );
}
