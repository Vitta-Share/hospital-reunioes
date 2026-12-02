"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { useVisualNovo } from "@/hooks/useVisualNovo";
import { CabecalhoDoCaso, etapasPelaPosicao } from "@/components/ui/CabecalhoDoCaso";
import { Etiqueta } from "@/components/ui/Etiqueta";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { linhaDoCasoDoNucleo } from "@/lib/seguranca-do-paciente/etapas";
import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";
import { CHEGOU_AO_PACIENTE, TURNOS } from "@/lib/seguranca-do-paciente/notificacao";
import type { NotificacaoExterna, PrazoDoCaso } from "@/lib/seguranca-do-paciente/prazos";
import { ESTADOS, formatarData, ORIGENS, QuemNotificou, type Caso } from "./NotificacoesDoNucleo";
import { PrazosDoCaso } from "./PrazosDoCaso";
import { SeloDaOuvidoria } from "./SeloDaOuvidoria";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

interface CasoAberto extends Caso {
  justificativa_tecnica?: string | null;
  /** Os prazos congelados na confirmação da triagem (issue #1993). */
  prazos?: PrazoDoCaso[];
  notificacao_externa?: NotificacaoExterna | null;
  /** O selo do cabeçalho do caso (issue #2408), pela conta da lista. */
  nivel_do_prazo?: NivelDoPrazo;
  rotulo_do_selo?: string;
}

/** Para onde a volta da faixa leva, no visual novo (issue #2408). */
export interface VoltaDoCaso {
  href: string;
  texto: string;
}

const VOLTA_PADRAO: VoltaDoCaso = { href: "/seguranca-do-paciente/notificacoes", texto: "Notificações" };

/** O selo pelo nível do servidor; o backend da versão anterior deixa cinza. */
function seloDoCaso(caso: CasoAberto): { nivel: NivelDoPrazo; rotulo: string } {
  const estado = ESTADOS[caso.estado] ?? caso.estado;
  return { nivel: caso.nivel_do_prazo ?? 0, rotulo: caso.rotulo_do_selo ?? estado };
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</h3>
      <div className="text-sm text-slate-800 leading-relaxed">{children}</div>
    </section>
  );
}

/**
 * Um caso do Núcleo aberto (issue #1997). É a tela que o e-mail de ciência
 * da Ouvidoria abre, com login, e abrir o caso que veio dela já marca o
 * Recebido na Ouvidoria: quem marca é o servidor, ao entregar o caso.
 */
export function CasoDoNucleo({ id, voltar = VOLTA_PADRAO }: { id: string; voltar?: VoltaDoCaso }) {
  const visualNovo = useVisualNovo();
  const [caso, setCaso] = useState<CasoAberto | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    chamarNsp<CasoAberto>(`/api/nsp/notificacoes/${encodeURIComponent(id)}`)
      .then((corpo) => vivo && setCaso(corpo))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [id]);

  // No visual novo o caso abre no cabeçalho do design system (issue #2408):
  // a faixa com a volta, o selo, o protocolo e a linha de etapas.
  if (visualNovo && (erro || caso === null)) {
    return (
      <div data-pagina-do-caso="" className="min-w-0">
        <CabecalhoDoCaso voltar={voltar} titulo="Caso" />
        <div className="px-5 md:px-6 lg:px-8 py-(--espaco-6) min-w-0">
          {erro ? (
            <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
              <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
              <p className="text-sm text-red-700">{erro}</p>
            </div>
          ) : (
            <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />
          )}
        </div>
      </div>
    );
  }

  if (erro) {
    return (
      <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>
    );
  }
  if (caso === null) {
    return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;
  }

  const chegou = CHEGOU_AO_PACIENTE.find((c) => c.valor === caso.chegou_ao_paciente)?.rotulo;
  const turno = TURNOS.find((t) => t.valor === caso.turno)?.rotulo;
  const ondeEQuando = `${caso.setor ?? "Setor não informado"}, ${formatarData(caso.data_ocorrencia)}${turno ? `, ${turno.toLowerCase()}` : ""}${chegou ? `. ${chegou}.` : "."}`;
  const corpo = (
    <>
      <PrazosDoCaso prazos={caso.prazos ?? []} notificacaoExterna={caso.notificacao_externa ?? null} />

      <Bloco titulo="O que aconteceu">
        <p className="whitespace-pre-wrap break-words">{caso.relato}</p>
      </Bloco>

      {caso.justificativa_tecnica && (
        <Bloco titulo="O que a Ouvidoria apurou">
          <p className="whitespace-pre-wrap break-words">{caso.justificativa_tecnica}</p>
        </Bloco>
      )}
    </>
  );

  if (visualNovo) {
    const linha = linhaDoCasoDoNucleo(caso.estado);
    return (
      <div data-pagina-do-caso="" className="min-w-0">
        <CabecalhoDoCaso
          voltar={voltar}
          titulo={caso.protocolo}
          selo={seloDoCaso(caso)}
          detalhe={ondeEQuando}
          etapas={etapasPelaPosicao(linha.rotulos, linha.atual)}
        />
        <div className="px-5 md:px-6 lg:px-8 py-(--espaco-6) min-w-0">
          <article
            className="min-w-0 px-4 py-4 md:px-6 md:py-5 space-y-4 rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid border-[color:var(--cor-borda-sutil)] bg-[var(--cor-superficie)]"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Etiqueta>
                {caso.origem === "ouvidoria"
                  ? caso.ouvidoria?.estado
                    ? `Veio da Ouvidoria: ${caso.ouvidoria.estado}`
                    : "Veio da Ouvidoria"
                  : (ORIGENS[caso.origem] ?? caso.origem)}
              </Etiqueta>
              {caso.grave_ou_morte && <Etiqueta tom="critico">Grave ou houve morte</Etiqueta>}
            </div>
            <QuemNotificou caso={caso} />
            {corpo}
          </article>
        </div>
      </div>
    );
  }

  return (
    <article className={`${CARTAO} px-4 py-4 md:px-6 md:py-5 space-y-4`}>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold text-slate-900 tabular-nums">{caso.protocolo}</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
            {ESTADOS[caso.estado] ?? caso.estado}
          </span>
          {caso.origem === "ouvidoria" ? (
            <SeloDaOuvidoria estado={caso.ouvidoria?.estado ?? null} />
          ) : (
            <span className="text-xs text-slate-500">{ORIGENS[caso.origem] ?? caso.origem}</span>
          )}
          {caso.grave_ou_morte && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
              Grave ou houve morte
            </span>
          )}
        </div>
        <p className="text-sm text-slate-600">
          <span>{caso.setor ?? "Setor não informado"}</span>
          {`, ${formatarData(caso.data_ocorrencia)}`}
          {turno ? `, ${turno.toLowerCase()}` : ""}
          {chegou ? `. ${chegou}.` : "."}
        </p>
        <QuemNotificou caso={caso} />
      </header>

      {corpo}
    </article>
  );
}
