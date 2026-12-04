"use client";

// A aba Quadro de Pendências no visual novo (issue #2406, o `T.quadro` do site
// do diretor): o mesmo topo e a mesma barra, a frase de apoio e as colunas
// dentro do cartão, que rolam de lado só ali. Arrastar um cartão para outra
// coluna abre o detalhe com a ação daquela mudança, que pede a anotação.
// Abaixo de 768 px, a lista por coluna.

import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import {
  COLUNAS_DO_KANBAN,
  GRUPO_DA_COLUNA,
  ListaDasPendencias,
  peloPrazo,
} from "@/components/pendencias/ListaDasPendencias";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { useToast } from "@/components/ui/Toast";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { resolverHighlight } from "@/lib/pendencias/resolverHighlight";
import type { ComandoPendencia, Pendencia, SituacaoPendencia } from "@/types";

import { diaEMes } from "./celulas";
import { CartaoDaAba, Vazio } from "./ListaDoModulo";
import { usePendenciasDoModulo, type ModuloDasPendencias } from "./usePendenciasDoModulo";

/**
 * A ação que soltar o cartão numa coluna pede (issue #1862): nada muda
 * sozinho. Atrasada é calculada pelo prazo, então soltar lá não faz nada.
 */
export function acaoDaColuna(p: Pendencia, destino: SituacaoPendencia): ComandoPendencia | null {
  const fechada = p.status === "CONCLUIDO" || p.status === "CANCELADO";
  const acoes: Record<SituacaoPendencia, ComandoPendencia | null> = {
    PENDENTE: fechada ? "reabrir" : null,
    EM_PROGRESSO: p.status === "PENDENTE" ? "iniciar" : null,
    ATRASADO: null,
    CONCLUIDO: "concluir",
    CANCELADO: "cancelar",
    REPACTUADA: "repactuar",
  };
  return acoes[destino];
}

const COLUNA: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--espaco-2)",
  flex: "0 0 264px",
  minHeight: "160px",
  padding: "var(--espaco-3)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie-rebaixada)",
};

const TITULO_DA_COLUNA: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  margin: 0,
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

const CARTAO: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--espaco-1)",
  width: "100%",
  padding: "var(--espaco-3)",
  textAlign: "left",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
  cursor: "grab",
};

function primeiroNome(nome: string | undefined): string {
  return (nome ?? "").trim().split(/\s+/)[0] || "Sem responsável";
}

function CartaoDoQuadro({ p, modulo }: { p: Pendencia; modulo: ModuloDasPendencias }) {
  const fechada = p.status === "CONCLUIDO" || p.status === "CANCELADO";
  const vencida = !fechada && (p.dias_de_atraso ?? 0) > 0;
  return (
    <button
      type="button"
      draggable
      data-cartao-do-quadro={p.id_acao}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", p.id_acao);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => modulo.abrir(p)}
      className="normal-case tracking-normal hover:bg-(--cor-superficie-selecionada)"
      style={CARTAO}
    >
      <span title={p.descricao_acao} style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}>
        {p.descricao_acao}
      </span>
      {p.reuniao_titulo ? (
        <span style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>{p.reuniao_titulo}</span>
      ) : null}
      <span className="flex items-center justify-between gap-(--espaco-2)" style={{ marginTop: "var(--espaco-2)" }}>
        <Etiqueta>{modulo.meuId && p.responsavel_id === modulo.meuId ? "Você" : primeiroNome(p.responsavel_nome)}</Etiqueta>
        <span
          data-vencido={vencida ? "" : undefined}
          style={{
            font: "var(--texto-legenda)",
            fontVariantNumeric: "tabular-nums",
            color: vencida ? "var(--cor-critico-texto)" : "var(--cor-texto-secundario)",
          }}
        >
          {diaEMes(p.prazo)}
        </span>
      </span>
    </button>
  );
}

function ColunaDoQuadro({
  situacao,
  pendencias,
  modulo,
  aoSoltar,
}: {
  situacao: SituacaoPendencia;
  pendencias: Pendencia[];
  modulo: ModuloDasPendencias;
  aoSoltar: (id: string, destino: SituacaoPendencia) => void;
}) {
  const [sobre, setSobre] = useState(false);
  const titulo = GRUPO_DA_COLUNA[situacao].titulo;
  return (
    <div
      data-coluna={situacao}
      role="group"
      aria-label={titulo}
      onDragOver={(e: DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e: DragEvent) => {
        e.preventDefault();
        setSobre(false);
        const id = e.dataTransfer.getData("text/plain");
        if (id) aoSoltar(id, situacao);
      }}
      style={{ ...COLUNA, outline: sobre ? "2px dashed var(--cor-acao)" : undefined }}
    >
      <h3 style={TITULO_DA_COLUNA}>
        <span>{titulo}</span>
        <span data-contador="" style={{ fontVariantNumeric: "tabular-nums" }}>
          {pendencias.length}
        </span>
      </h3>
      {peloPrazo(pendencias).map((p) => (
        <CartaoDoQuadro key={p.id_acao} p={p} modulo={modulo} />
      ))}
    </div>
  );
}

export function QuadroDoModulo() {
  const modulo = usePendenciasDoModulo();
  const estreita = useTelaEstreita();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  // A notificação chega com `?highlight=<id>` e abre a Pendência (issue #270).
  const highlight = searchParams.get("highlight");
  const tratado = useRef<string | null>(null);
  const { carregando, token, todas, abrir } = modulo;
  useEffect(() => {
    if (!highlight || carregando || !token || tratado.current === highlight) return;
    tratado.current = highlight;
    resolverHighlight(highlight, todas, async (id) => {
      const res = await fetch(`/api/pendencias/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      return res.ok ? await res.json() : null;
    })
      .then((resultado) => {
        if (resultado.acao === "abrir") abrir(resultado.pendencia);
        else toast("Pendência não encontrada. Ela pode ter sido excluída, ou você não tem acesso a ela.", "warning");
      })
      .catch(() => toast("Não foi possível abrir a pendência. Verifique sua conexão e tente de novo.", "error"))
      .finally(() => {
        const params = new URLSearchParams(searchParams.toString());
        params.delete("highlight");
        const qs = params.toString();
        router.replace(qs ? `/pendencias/kanban?${qs}` : "/pendencias/kanban", { scroll: false });
      });
  }, [highlight, carregando, token, todas, abrir, searchParams, router, toast]);

  function aoSoltar(id: string, destino: SituacaoPendencia) {
    const p = modulo.todas.find((x) => x.id_acao === id);
    if (!p || (p.situacao ?? p.status) === destino) return;
    modulo.abrir(p, acaoDaColuna(p, destino));
  }

  const porColuna = (situacao: SituacaoPendencia) =>
    modulo.pendencias.filter((p) => (p.situacao ?? p.status) === situacao);

  return (
    <CartaoDaAba modulo={modulo}>
      <p style={{ margin: 0, font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
        Arraste um cartão para outra coluna: a tela pede só a anotação que aquela mudança exige.
      </p>
      {modulo.carregando ? (
        <Vazio>Carregando as Pendências...</Vazio>
      ) : estreita ? (
        modulo.pendencias.length === 0 ? (
          <Vazio>Nada encontrado com esse filtro.</Vazio>
        ) : (
          <ListaDasPendencias
            rotulo="Quadro"
            pendencias={modulo.pendencias}
            agruparPor="coluna"
            setorDe={modulo.setorDe}
            aoAbrir={(p) => modulo.abrir(p)}
          />
        )
      ) : (
        <div
          data-quadro=""
          className="flex gap-(--espaco-3) overflow-x-auto overscroll-x-contain pb-(--espaco-2)"
          style={{ minWidth: 0 }}
        >
          {COLUNAS_DO_KANBAN.map((situacao) => (
            <ColunaDoQuadro
              key={situacao}
              situacao={situacao}
              pendencias={porColuna(situacao)}
              modulo={modulo}
              aoSoltar={aoSoltar}
            />
          ))}
        </div>
      )}
    </CartaoDaAba>
  );
}
