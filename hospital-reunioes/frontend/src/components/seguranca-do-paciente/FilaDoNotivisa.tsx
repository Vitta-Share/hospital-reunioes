"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Inbox, Loader2 } from "lucide-react";

import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";
import type { ItemDaFilaDoNotivisa } from "@/lib/seguranca-do-paciente/notivisa";
import { formatarDataHora } from "@/lib/seguranca-do-paciente/prazos";
import { SeloDaFaixa } from "./FilaDeTriagem";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

/**
 * A fila "A notificar na Anvisa" (issue #2535): os casos com a notificação ao
 * Notivisa pendente, na ordem do servidor, que é a do prazo legal. Cada caso
 * leva à Ficha do Notivisa.
 */
export function FilaDoNotivisa() {
  const [fila, setFila] = useState<ItemDaFilaDoNotivisa[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    chamarNsp<{ fila: ItemDaFilaDoNotivisa[] }>("/api/nsp/notivisa")
      .then((corpo) => vivo && setFila(corpo.fila))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, []);

  if (erro) {
    return (
      <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>
    );
  }
  if (fila === null) {
    return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;
  }
  if (fila.length === 0) {
    return (
      <div className={`${CARTAO} flex flex-col items-center text-center gap-2 px-4 py-10`}>
        <Inbox className="w-8 h-8 text-slate-300" aria-hidden />
        <p className="text-sm text-slate-900">Nenhum caso esperando a notificação na Anvisa.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {fila.map((item) => (
        <li key={item.id}>
          <Link
            href={`/seguranca-do-paciente/notivisa/${item.id}`}
            className={`${CARTAO} block px-4 py-4 space-y-1.5 hover:border-primary/40`}
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-base text-slate-900 tabular-nums">{item.protocolo}</span>
              {item.faixa && <SeloDaFaixa faixa={item.faixa} />}
              {item.complemento && (
                <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-xs text-amber-900">Seções 5 a 10</span>
              )}
            </span>
            {item.tipo && <span className="block text-sm text-slate-800">{item.tipo}</span>}
            <span className="block text-sm text-slate-500">
              Prazo legal: <span className="tabular-nums">{formatarDataHora(item.prazo_legal)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
