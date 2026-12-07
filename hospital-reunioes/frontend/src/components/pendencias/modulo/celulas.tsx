"use client";

// As células que a Lista e as Concluídas repetem (issue #2406): a Pendência
// com a Reunião de origem, o responsável e o prazo.

import type { CSSProperties } from "react";

import { Avatar } from "@/components/ui/Avatar";
import { larguraEnxuta } from "@/components/ui/ListaDeLinhas";
import type { Pendencia } from "@/types";

/** "2026-11-17" vira "17/11/2026", sem passar por fuso. */
export function dataCompleta(iso: string | null | undefined): string {
  if (!iso) return "A definir";
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

/** "2026-11-17" vira "17/11". */
export function diaEMes(iso: string | null | undefined): string {
  if (!iso) return "";
  const [, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}`;
}

/** A largura enxuta dos selos da tela, pelo rótulo mais longo: 8 px por letra, 4 por espaço. */
export function larguraDosSelos(rotulos: readonly string[]): number {
  const maior = Math.max(0, ...rotulos.map((r) => [...r].reduce((soma, letra) => soma + (letra === " " ? 4 : 8), 0)));
  return larguraEnxuta(maior);
}

const LEGENDA: CSSProperties = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };

/** O título, que abre o detalhe, e embaixo a Reunião de origem com o dia. */
export function CelulaDaPendencia({ p, aoAbrir, comOrigem = true }: { p: Pendencia; aoAbrir: () => void; comOrigem?: boolean }) {
  const origem = p.reuniao_titulo ? [p.reuniao_titulo, diaEMes(p.reuniao_data)].filter(Boolean).join(", ") : "";
  return (
    <span className="flex flex-col items-start" style={{ minWidth: 0 }}>
      <button
        type="button"
        onClick={aoAbrir}
        className="cursor-pointer border-0 bg-transparent p-0 text-left normal-case tracking-normal hover:underline"
        style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}
      >
        {p.descricao_acao}
      </button>
      {comOrigem && origem ? <span style={LEGENDA}>{origem}</span> : null}
    </span>
  );
}

/** O avatar com "Você" ou o nome de quem responde. */
export function CelulaDoResponsavel({ p, meuId }: { p: Pendencia; meuId?: string }) {
  const nome = p.responsavel_nome || "Sem responsável";
  return (
    <span className="inline-flex items-center gap-(--espaco-2)">
      <Avatar nome={nome} />
      <span>{meuId && p.responsavel_id === meuId ? "Você" : nome}</span>
    </span>
  );
}

/** O prazo; vencido, em vermelho, com os dias de atraso embaixo. */
export function CelulaDoPrazo({ p }: { p: Pendencia }) {
  const atraso = p.dias_de_atraso ?? 0;
  if (atraso <= 0) return <span>{dataCompleta(p.prazo)}</span>;
  return (
    <span className="inline-flex flex-col" data-vencido="">
      <span style={{ color: "var(--cor-critico-texto)" }}>{dataCompleta(p.prazo)}</span>
      <span style={LEGENDA}>{`${atraso} ${atraso === 1 ? "dia" : "dias"} de atraso`}</span>
    </span>
  );
}
