"use client";

import { useState } from "react";
import Link from "next/link";
import { ListChecks, Send } from "lucide-react";

import { NotificacoesDoNucleo } from "@/components/seguranca-do-paciente/NotificacoesDoNucleo";
import { RegistroRapido } from "@/components/seguranca-do-paciente/RegistroRapido";
import { TelaDoNucleo } from "@/components/seguranca-do-paciente/TelaDoNucleo";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";

const RECURSOS_DOS_CASOS = ["casos", "casos_graves"] as const;

/** Notificações: os casos do Núcleo (issue #1987), a entrada da fila de
 * triagem (issue #1992), a fila do Notivisa (issue #2535) e, no alto, o registro rápido (issue #1998).
 * Registrar recarrega a lista. */
export default function NotificacoesPage() {
  const { participante } = useCurrentParticipante();
  const triagem = participante?.recursos_nsp?.includes("triagem") ?? false;
  // A Diretoria só lê os casos graves: sem o registro rápido (issue #1999).
  const todosOsCasos = participante?.recursos_nsp?.includes("casos") ?? false;
  const [versaoDaLista, setVersaoDaLista] = useState(0);
  return (
    <TelaDoNucleo
      titulo="Notificações"
      orientacao={
        todosOsCasos || !participante
          ? "Toda notificação de incidente que chegou ao Núcleo, da mais nova à mais antiga."
          : "Os casos graves, das faixas A e B, da mais nova à mais antiga. Só para leitura."
      }
      recurso={RECURSOS_DOS_CASOS}
    >
      {triagem && (
        <div className="mb-4 flex flex-wrap gap-2">
          <Link
            href="/seguranca-do-paciente/notificacoes/triagem"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90"
          >
            <ListChecks className="w-4 h-4" aria-hidden />
            Fila de triagem
          </Link>
          <Link
            href="/seguranca-do-paciente/notivisa"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            <Send className="w-4 h-4" aria-hidden />
            A notificar na Anvisa
          </Link>
        </div>
      )}
      <div className="space-y-4">
        {todosOsCasos && <RegistroRapido aoRegistrar={() => setVersaoDaLista((n) => n + 1)} />}
        <NotificacoesDoNucleo key={versaoDaLista} />
      </div>
    </TelaDoNucleo>
  );
}
