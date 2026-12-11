"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

import { Botao } from "@/components/ui/Botao";

/**
 * O Código da gravação do depoimento ou da reunião do Comitê (issue #2602,
 * ADR 0115, decisão 2). Quem grava no Fireflies copia o código para o título
 * da gravação. O servidor só manda o código enquanto o depoimento ou a
 * reunião estão em aberto, para quem abre o caso.
 */
export function CodigoDaGravacao({ codigo }: { codigo: string }) {
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 1800);
    return () => clearTimeout(t);
  }, [copiado]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setErro(null);
      setCopiado(true);
    } catch {
      setErro("Não foi possível copiar. Selecione o código e copie à mão.");
    }
  }

  return (
    <div className="space-y-1 border-t border-border pt-3">
      <p className="text-xs text-slate-500">Código da gravação, para o título no Fireflies</p>
      <div className="flex flex-wrap items-center gap-3">
        <span data-testid="codigo-da-gravacao" className="font-mono tracking-wider text-slate-900 text-xl select-all">
          {codigo}
        </span>
        <Botao variante="contorno" tamanho="linha" onClick={() => void copiar()}>
          {copiado ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
          {copiado ? "Copiado" : "Copiar código"}
        </Botao>
      </div>
      {erro && (
        <p role="alert" className="text-sm text-red-700">
          {erro}
        </p>
      )}
    </div>
  );
}
