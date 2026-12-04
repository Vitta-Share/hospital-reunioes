"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";

import { Botao } from "@/components/ui/Botao";

import { CartaoDePasso } from "./CartaoDePasso";

/**
 * A tela final comum das telas públicas (issue #2463, protótipo
 * `telas/publicas.js`): o ícone de certo num quadrado verde de 56 px, o
 * título, o texto, o bloco do protocolo (rótulo, código grande em algarismos
 * tabulares, "Copiar" em contorno), o bloco do código de acompanhamento
 * quando anônimo, o que mais a tela tiver a dizer e o pé com a ação
 * secundária e a principal.
 */
export interface TelaFinalPublicaProps {
  titulo: ReactNode;
  texto?: ReactNode;
  protocolo: string;
  /** O código de acompanhamento do anônimo, mostrado uma vez. */
  codigo?: string | null;
  rotuloDoCodigo?: string;
  secundaria?: ReactNode;
  principal?: ReactNode;
  children?: ReactNode;
}

export function TelaFinalPublica({
  titulo,
  texto,
  protocolo,
  codigo,
  rotuloDoCodigo = "Código de acompanhamento",
  secundaria,
  principal,
  children,
}: TelaFinalPublicaProps) {
  return (
    <CartaoDePasso titulo={titulo} texto={texto} voltar={secundaria} principal={principal}>
      <IconeDeCerto />
      <BlocoDoCodigo rotulo="Protocolo" valor={protocolo} />
      {codigo && <BlocoDoCodigo rotulo={rotuloDoCodigo} valor={codigo} />}
      {children}
    </CartaoDePasso>
  );
}

/** O certo da tela final: quadrado verde de 56 px. */
export function IconeDeCerto() {
  return (
    <div
      data-icone-de-certo
      aria-hidden
      className="flex size-[56px] items-center justify-center rounded-[8px] bg-[var(--cor-sucesso-fundo)] text-[color:var(--cor-sucesso-texto)]"
    >
      <Check size={28} strokeWidth={2.4} />
    </div>
  );
}

/** Um código para guardar (protocolo ou código de acompanhamento), com o Copiar. */
export function BlocoDoCodigo({ rotulo, valor }: { rotulo: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sem permissão de área de transferência: o código continua na tela.
    }
  }

  return (
    <div
      data-bloco-do-codigo
      className="flex flex-wrap items-center justify-between gap-[var(--espaco-3)] rounded-[var(--raio)] bg-[var(--cor-superficie-rebaixada)] px-[18px] py-[var(--espaco-4)]"
    >
      <div className="min-w-0">
        <span className="block [font:var(--texto-rotulo)] uppercase tracking-[var(--entreletra-caixa-alta)] text-[color:var(--cor-texto-secundario)]">
          {rotulo}
        </span>
        <b className="block break-all text-[26px] leading-[32px] font-bold tracking-[0.04em] tabular-nums text-[color:var(--cor-texto-titulo)]">
          {valor}
        </b>
      </div>
      <Botao variante="contorno" onClick={copiar} aria-label={`Copiar ${rotulo.toLowerCase()}`}>
        {copiado ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />}
        {copiado ? "Copiado" : "Copiar"}
      </Botao>
    </div>
  );
}
