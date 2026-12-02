"use client";

import { Abas } from "@/components/ui/Abas";
import { Legenda } from "@/components/ui/Legenda";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { LEGENDA_DA_ETAPA, NOME_DA_ETAPA, type Etapa } from "@/lib/contas-medicas/textos";

/**
 * A Esteira (issue #1951): uma faixa única com o número de cada etapa. O
 * clique troca a lista de baixo; a etapa aberta fica marcada e ganha a Legenda
 * de uma frase. Na tela estreita as etapas quebram linha, sem rolagem lateral.
 */
export function Esteira({
  etapas,
  aberta,
  contagem,
  onAbrir,
}: {
  etapas: Etapa[];
  aberta: Etapa;
  contagem: (etapa: Etapa) => number | null;
  onAbrir: (etapa: Etapa) => void;
}) {
  const visualNovo = useVisualNovo();
  if (visualNovo) {
    // As abas do design system (issue #2411, PLATAFORMA.md 4.6): o contador de
    // cada etapa ao lado do nome e a barra que desliza para a aberta. A
    // fileira rola de lado dentro dela; a tela não.
    return (
      <section aria-label="Esteira">
        <Abas
          rotulo="Etapas da Esteira"
          abas={etapas.map((id) => ({ id, rotulo: NOME_DA_ETAPA[id], contador: contagem(id) ?? undefined }))}
          ativa={aberta}
          aoTrocar={(id) => onAbrir(id as Etapa)}
        />
        <Legenda className="mt-2">{LEGENDA_DA_ETAPA[aberta]}</Legenda>
      </section>
    );
  }
  return (
    <section aria-label="Esteira">
      <div
        role="tablist"
        className="flex flex-wrap overflow-hidden rounded-2xl border border-border bg-white shadow-premium"
      >
        {etapas.map((etapa) => {
          const selecionada = etapa === aberta;
          const numero = contagem(etapa);
          return (
            <button
              key={etapa}
              type="button"
              role="tab"
              aria-selected={selecionada}
              onClick={() => onAbrir(etapa)}
              className={`flex min-w-[7rem] flex-1 flex-col items-start gap-0.5 border-b-2 px-4 py-3 text-left transition-colors ${
                selecionada ? "border-primary bg-primary/5 text-primary" : "border-transparent text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span className="text-xs font-semibold">{NOME_DA_ETAPA[etapa]}</span>{" "}
              <span className="text-2xl font-bold tabular-nums text-slate-900">{numero ?? "..."}</span>
            </button>
          );
        })}
      </div>
      <Legenda className="mt-2">{LEGENDA_DA_ETAPA[aberta]}</Legenda>
    </section>
  );
}
