"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Mic } from "lucide-react";

import { Botao } from "@/components/ui/Botao";

/**
 * O cartão "Gravar no Fireflies" da Reunião agendada (issue #2597, ADR 0114,
 * decisão 7; versão A do protótipo do PRD #2260). Quem grava copia o Código
 * da gravação para o título da Gravação no Fireflies. A letra já vem no
 * código: R em Reuniões, N no Núcleo.
 */
export function GravarNoFireflies({ codigo }: { codigo: string }) {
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
    <div className="bg-white rounded-2xl border-2 border-primary/20 shadow-premium">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2.5">
        <Mic className="w-4 h-4 text-primary" strokeWidth={1.5} aria-hidden />
        <h2 className="text-slate-900">Gravar no Fireflies</h2>
      </div>
      <div className="px-6 py-5 space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-xs text-slate-500 mb-1">Código da gravação</p>
            <span
              data-testid="codigo-da-gravacao"
              className="font-mono tracking-wider text-slate-900 text-4xl select-all"
            >
              {codigo}
            </span>
          </div>
          <Botao variante="contorno" onClick={copiar}>
            {copiado ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
            {copiado ? "Copiado" : "Copiar código"}
          </Botao>
        </div>
        {erro && (
          <p role="alert" className="text-sm text-red-700">
            {erro}
          </p>
        )}
        <ol className="space-y-2.5 text-sm text-slate-700">
          <Passo numero={1}>Abra o Fireflies no celular ou no computador e toque em gravar.</Passo>
          <Passo numero={2}>
            Quando o Fireflies pedir o título, digite <span className="font-mono">{codigo}</span>. Pode
            escrever mais coisa junto.
          </Passo>
          <Passo numero={3}>Encerre a gravação. A Transcrição chega aqui sozinha e a Ata é gerada.</Passo>
        </ol>
      </div>
    </div>
  );
}

function Passo({ numero, children }: { numero: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="w-6 h-6 rounded bg-primary/10 text-primary text-xs flex items-center justify-center flex-shrink-0"
      >
        {numero}
      </span>
      <span>{children}</span>
    </li>
  );
}
