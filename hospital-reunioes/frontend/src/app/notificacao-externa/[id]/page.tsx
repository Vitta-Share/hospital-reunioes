"use client";

import { useParams } from "next/navigation";

import { OkDaNotificacaoExterna } from "@/components/seguranca-do-paciente/OkDaNotificacaoExterna";

/** A tela que o e-mail da notificação externa abre (issue #2533). */
export default function NotificacaoExternaPage() {
  const params = useParams();
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <h1 className="text-xl text-slate-900">Notificação externa</h1>
      <p className="text-sm text-slate-600">Notifique no sistema de destino e informe aqui o número para dar o ok.</p>
      <OkDaNotificacaoExterna id={params.id as string} />
    </main>
  );
}
