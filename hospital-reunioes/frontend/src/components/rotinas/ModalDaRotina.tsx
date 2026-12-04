"use client";

// O modal das ações da Rotina que pedem algo a mais (issue #2406): a anotação
// de "Não realizada" e do encerramento, e a escolha da frequência. Fica no
// lugar do formulário embutido na linha da tela de hoje.

import { useEffect, useId, useState, type ReactNode } from "react";

import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { Select } from "@/components/ui/Select";

function Moldura({
  titulo,
  subtitulo,
  aoFechar,
  children,
}: {
  titulo: string;
  subtitulo: string;
  aoFechar: () => void;
  children: ReactNode;
}) {
  const idDoTitulo = useId();
  useEffect(() => {
    const aoApertar = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
    };
    document.addEventListener("keydown", aoApertar);
    return () => document.removeEventListener("keydown", aoApertar);
  }, [aoFechar]);
  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-(--espaco-4)"
        style={{ background: "rgb(0 0 0 / 0.4)" }}
        onClick={aoFechar}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={idDoTitulo}
          onClick={(e) => e.stopPropagation()}
          className="flex w-full max-w-md flex-col gap-(--espaco-4) p-(--espaco-5)"
          style={{ borderRadius: "var(--raio)", background: "var(--cor-superficie)", boxShadow: "var(--sombra-elevada)" }}
        >
          <div>
            <h2 id={idDoTitulo} style={{ margin: 0, font: "var(--texto-titulo-bloco)", color: "var(--cor-texto-titulo)" }}>
              {titulo}
            </h2>
            <p style={{ margin: "var(--espaco-1) 0 0", font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
              {subtitulo}
            </p>
          </div>
          {children}
        </div>
      </div>
    </ModalPortal>
  );
}

function Acoes({ rotulo, pronto, aoConfirmar, aoFechar }: { rotulo: string; pronto: boolean; aoConfirmar: () => Promise<void>; aoFechar: () => void }) {
  const [enviando, setEnviando] = useState(false);
  return (
    <div className="flex justify-end gap-(--espaco-2) max-md:flex-col-reverse">
      <Botao variante="texto" onClick={aoFechar}>
        Voltar
      </Botao>
      <Botao
        desabilitado={!pronto}
        carregando={enviando}
        onClick={async () => {
          if (!pronto) return;
          setEnviando(true);
          await aoConfirmar();
          setEnviando(false);
        }}
      >
        {rotulo}
      </Botao>
    </div>
  );
}

/** A anotação obrigatória: "Não realizada" de um ciclo, ou o encerramento. */
export function ModalDeAnotacao({
  titulo,
  subtitulo,
  pergunta,
  rotuloDoBotao,
  aoConfirmar,
  aoFechar,
}: {
  titulo: string;
  subtitulo: string;
  pergunta: string;
  rotuloDoBotao: string;
  aoConfirmar: (anotacao: string) => Promise<void>;
  aoFechar: () => void;
}) {
  const [anotacao, setAnotacao] = useState("");
  return (
    <Moldura titulo={titulo} subtitulo={subtitulo} aoFechar={aoFechar}>
      <Campo rotulo={pergunta} value={anotacao} onChange={(e) => setAnotacao(e.target.value)} autoFocus />
      <Acoes
        rotulo={rotuloDoBotao}
        pronto={anotacao.trim().length > 0}
        aoConfirmar={() => aoConfirmar(anotacao.trim())}
        aoFechar={aoFechar}
      />
    </Moldura>
  );
}

const FREQUENCIAS = [
  { value: "SEMANAL", label: "Semanal" },
  { value: "QUINZENAL", label: "Quinzenal" },
  { value: "MENSAL", label: "Mensal" },
];

/** A frequência da Rotina que veio do fluxo contínuo (issue #1877). */
export function ModalDaFrequencia({
  subtitulo,
  aoConfirmar,
  aoFechar,
}: {
  subtitulo: string;
  aoConfirmar: (frequencia: string) => Promise<void>;
  aoFechar: () => void;
}) {
  const [frequencia, setFrequencia] = useState("");
  return (
    <Moldura titulo="Escolher a frequência" subtitulo={subtitulo} aoFechar={aoFechar}>
      <p style={{ margin: 0, font: "var(--texto-corpo)", color: "var(--cor-texto)" }}>
        Era fluxo contínuo. O primeiro ciclo cobrado é o seguinte ao de hoje.
      </p>
      <Select value={frequencia} onChange={setFrequencia} placeholder="Escolha a frequência" options={FREQUENCIAS} />
      <Acoes
        rotulo="Salvar a frequência"
        pronto={Boolean(frequencia)}
        aoConfirmar={() => aoConfirmar(frequencia)}
        aoFechar={aoFechar}
      />
    </Moldura>
  );
}
