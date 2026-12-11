"use client";

/**
 * O Guia dos ritos no visual novo (issue #2410, PRD #2342): a faixa do
 * módulo com "Ir para Minha vez" e uma grade de dois cartões por linha (um no
 * celular), um por rito, com o prazo, o "Quando:", o "Quem faz:" numerado e o
 * link para os casos daquele rito. Os textos são os de `RITOS_DO_GUIA`.
 */

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { classeDoBotao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import type { Rito } from "@/lib/conduta/comite";
import { ANTES_DO_RITO, RITOS_DO_GUIA, type RitoDoGuia } from "@/lib/conduta/guia";
import { ENDERECO_DA_TELA } from "@/lib/conduta/modulo";

import { CARTAO_BRANCO, CorpoDoComite, TopoDoComite } from "./TopoDoComite";

/** O rito de cada cartão, para o filtro de Casos. */
const RITO_DO_CARTAO: Record<string, Rito> = {
  Encaminhamento: "encaminhamento",
  "Rito rápido": "rapido",
  "Rito completo": "completo",
  "Rota Especial": "especial",
};

/** "20 dias corridos." vira "20 dias corridos" para a etiqueta: o resto do prazo fica no texto. */
function prazoCurto(prazo: string): string {
  return prazo.split(",")[0].replace(/\.$/, "");
}

function titulo(rito: RitoDoGuia): string {
  return rito.nome.startsWith("Rito") || rito.nome.startsWith("Rota") ? rito.nome : `Rito ${rito.nome}`;
}

const NEGRITO = { color: "var(--cor-texto-titulo)", fontWeight: 700 } as const;

function CartaoDoRito({ rito }: { rito: RitoDoGuia }) {
  const valor = RITO_DO_CARTAO[rito.nome];
  return (
    <section aria-label={titulo(rito)} data-rito={valor} style={{ ...CARTAO_BRANCO, display: "flex", flexDirection: "column", gap: "var(--espaco-3)" }}>
      <div className="flex flex-wrap items-center justify-between gap-(--espaco-2)">
        <h2
          style={{
            margin: 0,
            font: "var(--texto-titulo-secao)",
            textTransform: "uppercase",
            letterSpacing: "var(--entreletra-caixa-alta)",
            color: "var(--cor-texto-titulo)",
          }}
        >
          {titulo(rito)}
        </h2>
        <Etiqueta>{prazoCurto(rito.prazo)}</Etiqueta>
      </div>
      <p style={{ margin: 0, font: "var(--texto-corpo)" }}>
        <span style={NEGRITO}>Quando: </span>
        {rito.quando}
      </p>
      <p style={{ margin: 0, font: "var(--texto-corpo)" }}>
        <span style={NEGRITO}>Prazo: </span>
        {rito.prazo}
      </p>
      <div>
        <p style={{ margin: 0, font: "var(--texto-corpo)", ...NEGRITO }}>Quem faz:</p>
        <ol className="list-decimal" style={{ margin: "var(--espaco-1) 0 0", paddingLeft: "var(--espaco-5)", font: "var(--texto-corpo)" }}>
          {rito.quemFaz.map((linha) => (
            <li key={linha}>{linha}</li>
          ))}
        </ol>
      </div>
      {valor ? (
        <Link
          href={`${ENDERECO_DA_TELA.casos}?rito=${valor}`}
          className="inline-flex items-center gap-(--espaco-1) no-underline mt-auto"
          style={{ font: "var(--texto-rotulo)", color: "var(--cor-acao)", textTransform: "uppercase" }}
        >
          Ver os casos deste rito
          <ArrowRight size={16} aria-hidden />
        </Link>
      ) : null}
    </section>
  );
}

export function GuiaNoVisualNovo() {
  return (
    <>
      <TopoDoComite
        tela="guia"
        titulo="Guia dos ritos"
        situacao="Os quatro caminhos que um caso pode seguir, com o prazo e quem faz o quê."
        acao={
          <Link
            href={ENDERECO_DA_TELA["minha-vez"]}
            className={classeDoBotao({ variante: "clara", className: "max-md:w-full" })}
          >
            Ir para Minha vez
          </Link>
        }
      />
      <CorpoDoComite>
        <p style={{ margin: 0, font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>{ANTES_DO_RITO}</p>
        <div data-grade-dos-ritos="" className="grid gap-(--espaco-4) md:grid-cols-2">
          {RITOS_DO_GUIA.map((rito) => (
            <CartaoDoRito key={rito.nome} rito={rito} />
          ))}
        </div>
        <Aviso estado="informacao">O prazo de todo rito conta do envio do relato, não da triagem.</Aviso>
      </CorpoDoComite>
    </>
  );
}
