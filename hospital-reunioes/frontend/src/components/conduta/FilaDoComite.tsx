"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

import { quandoFoiGravada, type GravacaoNaFila } from "@/components/conduta/filaDeGravacoes";
import { Select } from "@/components/ui/Select";
import { chamarComite } from "@/lib/conduta/comite";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";
const BOTAO = "px-3 py-1.5 rounded-lg bg-primary text-white text-sm disabled:opacity-40";

interface ItemDaFila extends GravacaoNaFila {
  id: string;
  expira_em: string;
}

export interface Destino {
  tipo: "depoimento" | "reuniao";
  caso_id: string;
  protocolo: string | null;
  depoimento_id?: string;
  rotulo: string;
}

function chaveDoDestino(destino: Destino): string {
  return destino.tipo === "depoimento" ? `d:${destino.depoimento_id}` : `r:${destino.caso_id}`;
}

function caminhoDoPuxar(destino: Destino, itemId: string): string {
  return destino.tipo === "depoimento"
    ? `/casos/${destino.caso_id}/depoimentos/${destino.depoimento_id}/fila-do-comite/${itemId}`
    : `/casos/${destino.caso_id}/reuniao/fila-do-comite/${itemId}`;
}

function Item({ item, destinos, aoPuxar }: { item: ItemDaFila; destinos: Destino[]; aoPuxar: () => void }) {
  const [escolhido, setEscolhido] = useState(chaveDoDestino(destinos[0]));
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const puxar = async () => {
    const destino = destinos.find((d) => chaveDoDestino(d) === escolhido);
    if (!destino) return;
    setOcupado(true);
    setAviso(null);
    try {
      await chamarComite(caminhoDoPuxar(destino, item.id), { method: "POST", body: {} });
      aoPuxar();
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <li className={`${CARTAO} flex flex-col gap-2 px-4 py-3`}>
      <span className="text-base text-text">{quandoFoiGravada(item)}</span>
      <span className="flex flex-wrap items-end gap-2">
        <Select
          label="Puxar para"
          value={escolhido}
          onChange={setEscolhido}
          options={destinos.map((d) => ({ value: chaveDoDestino(d), label: `${d.protocolo ?? ""} ${d.rotulo}`.trim() }))}
        />
        <button type="button" className={BOTAO} disabled={ocupado} onClick={() => void puxar()}>
          PUXAR
        </button>
      </span>
      {aviso && (
        <p role="alert" className="text-sm text-red-700">
          {aviso}
        </p>
      )}
    </li>
  );
}

/**
 * A fila Gravações do Comitê sem destino (issue #2608, ADR 0115, decisão 8):
 * a gravação com código C que não casou com nenhum depoimento em aberto. Só
 * data, hora e duração, sem o título. Puxar leva a gravação a um depoimento
 * ou à reunião do Comitê de um caso que a pessoa abre. O servidor nega a fila
 * a quem não tem depoimento nem reunião em aberto.
 */
export function FilaDoComite() {
  const [fila, setFila] = useState<{ itens: ItemDaFila[]; destinos: Destino[] } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    chamarComite<{ itens: ItemDaFila[]; destinos: Destino[] }>("/fila-do-comite")
      .then(setFila)
      .catch((e: Error) => setErro(e.message));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  if (erro) {
    return (
      <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>
    );
  }
  if (fila === null) return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;
  if (fila.itens.length === 0) {
    return (
      <div className={`${CARTAO} flex flex-col items-center text-center gap-2 px-4 py-10`}>
        <CheckCircle2 className="w-8 h-8 text-slate-300" aria-hidden />
        <p className="text-sm text-text">Nenhuma gravação esperando na fila do Comitê.</p>
      </div>
    );
  }
  return (
    <ol aria-label="Gravações do Comitê sem destino" className="space-y-3">
      {fila.itens.map((item) => (
        <Item key={item.id} item={item} destinos={fila.destinos} aoPuxar={carregar} />
      ))}
    </ol>
  );
}
