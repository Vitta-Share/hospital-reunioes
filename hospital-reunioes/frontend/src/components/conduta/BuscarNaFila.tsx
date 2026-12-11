"use client";

import { useState } from "react";

import { quandoFoiGravada, type GravacaoNaFila } from "@/components/conduta/filaDeGravacoes";
import { chamarComite } from "@/lib/conduta/comite";

const BOTAO_PEQUENO =
  "px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40";

/**
 * BUSCAR NA FILA (issue #2608, ADR 0115, decisão 8): o depoimento gravado sem
 * código nenhum caiu na fila Transcrições sem destino, das Reuniões. Quem
 * conduz vê a fila só com data, hora e duração e puxa para este depoimento. O
 * áudio fica "Não se aplica": aquela fila não guarda áudio.
 */
export function BuscarNaFila({ casoId, depoimentoId, aoMudar }: { casoId: string; depoimentoId: string; aoMudar: () => void }) {
  const [itens, setItens] = useState<GravacaoNaFila[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const base = `/casos/${casoId}/depoimentos/${depoimentoId}/fila-das-reunioes`;

  const buscar = async () => {
    setOcupado(true);
    setAviso(null);
    try {
      const corpo = await chamarComite<{ itens: GravacaoNaFila[] }>(base);
      setItens(corpo.itens);
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const puxar = async (id: GravacaoNaFila["id"]) => {
    setOcupado(true);
    setAviso(null);
    try {
      await chamarComite(`${base}/${id}`, { method: "POST", body: {} });
      aoMudar();
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section aria-label="Buscar na fila" className="space-y-2">
      <button type="button" className={BOTAO_PEQUENO} disabled={ocupado} onClick={() => void buscar()}>
        BUSCAR NA FILA
      </button>
      {itens !== null && itens.length === 0 && (
        <p className="text-sm text-slate-600">Não há gravação esperando na fila das Reuniões.</p>
      )}
      {itens !== null && itens.length > 0 && (
        <>
          <p className="text-sm text-slate-600">
            Gravações sem código na fila das Reuniões. Puxe a do depoimento: o áudio fica &quot;Não se aplica&quot;.
          </p>
          <ul aria-label="Gravações na fila das Reuniões" className="space-y-1">
            {itens.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-800">
                <span>{quandoFoiGravada(item)}</span>
                <button type="button" className={BOTAO_PEQUENO} disabled={ocupado} onClick={() => void puxar(item.id)}>
                  PUXAR PARA ESTE DEPOIMENTO
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {aviso && (
        <p role="alert" className="text-sm text-red-700">
          {aviso}
        </p>
      )}
    </section>
  );
}
