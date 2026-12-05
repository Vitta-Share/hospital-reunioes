import { redirect } from "next/navigation";

import { ReunioesNoVisualNovo } from "@/components/reunioes/ReunioesNoVisualNovo";
import { visualNovoLigado } from "@/lib/visual-novo";

/**
 * Reuniões (issue #2413). Com o visual novo, a lista em três grupos; sem ele,
 * a rota continua indo para o Calendário.
 */
export default function ReunioesIndex() {
  if (!visualNovoLigado()) redirect("/reunioes/calendario");
  return <ReunioesNoVisualNovo />;
}
