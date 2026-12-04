"use client";

// A aba Lista de Pendências no visual novo (issue #2406, o `T.pendencias` do
// site do diretor): num cartão, a barra de ferramentas e a tabela só com as
// abertas, pelo prazo, com as vencidas no topo e sem grupos. A única ação
// cheia da tela é a da primeira linha vencida.

import type { CSSProperties, ReactNode } from "react";

import { PendenciaDetailModal } from "@/components/pendencias/PendenciaDetailModal";
import { nivelDaPendencia, peloPrazo, rotuloDoSelo } from "@/components/pendencias/ListaDasPendencias";
import { Botao } from "@/components/ui/Botao";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import type { Pendencia } from "@/types";

import { BarraDasPendencias } from "./BarraDasPendencias";
import { CelulaDaPendencia, CelulaDoPrazo, CelulaDoResponsavel, larguraDosSelos } from "./celulas";
import { usePendenciasDoModulo, type ModuloDasPendencias } from "./usePendenciasDoModulo";

export const CARTAO_DO_MODULO: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--espaco-4)",
  padding: "var(--espaco-5)",
  minWidth: 0,
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
};

export function aberta(p: Pendencia): boolean {
  return p.status === "PENDENTE" || p.status === "EM_PROGRESSO";
}

/**
 * O verbo da linha: "Resolver" na Pendência minha; "Responder" na
 * Contestação aberta de uma Reunião que eu conduzo (só o Facilitador dela
 * responde, `PERMISSOES` em `pendencia_ciclo.py`); "Abrir" nas outras,
 * inclusive para o co-responsável e o Super admin que não conduz a Reunião.
 * Os três abrem o detalhe, onde ficam as ações.
 */
export function verboDaLinha(p: Pendencia, meuId?: string): string {
  if (!meuId) return "Abrir";
  if (p.responsavel_id === meuId) return "Resolver";
  if (p.contestacao_aberta && p.reuniao_facilitador_id === meuId) return "Responder";
  return "Abrir";
}

/** O cartão da aba: a barra, o que a aba mostra e o detalhe da Pendência aberta. */
export function CartaoDaAba({ modulo, children }: { modulo: ModuloDasPendencias; children: ReactNode }) {
  return (
    <section aria-label="Pendências" data-cartao-da-aba="" style={CARTAO_DO_MODULO}>
      <BarraDasPendencias modulo={modulo} />
      {children}
      {modulo.selecionada && (
        <PendenciaDetailModal
          pendencia={modulo.selecionada}
          token={modulo.token}
          userRole={modulo.userRole}
          currentUser={modulo.eu}
          acaoInicial={modulo.acaoInicial}
          onClose={modulo.fechar}
          onPendenciaUpdated={modulo.atualizar}
        />
      )}
    </section>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return (
    <p className="py-(--espaco-8) text-center" style={{ font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>
      {children}
    </p>
  );
}

export function ListaDoModulo() {
  const modulo = usePendenciasDoModulo();
  const estreita = useTelaEstreita();
  const linhas = peloPrazo(modulo.pendencias.filter(aberta));
  const largura = larguraDosSelos(linhas.map(rotuloDoSelo));

  const colunas: ColunaDaTabela<Pendencia>[] = [
    {
      chave: "situacao",
      titulo: "Situação",
      tipo: "elementos",
      celula: (p) => <SeloDeSituacao nivel={nivelDaPendencia(p)} rotulo={rotuloDoSelo(p)} largura={largura} />,
    },
    { chave: "pendencia", titulo: "Pendência", celula: (p) => <CelulaDaPendencia p={p} aoAbrir={() => modulo.abrir(p)} /> },
    { chave: "responsavel", titulo: "Responsável", celula: (p) => <CelulaDoResponsavel p={p} meuId={modulo.meuId} /> },
    { chave: "prazo", titulo: "Prazo", tipo: "numero", celula: (p) => <CelulaDoPrazo p={p} /> },
    {
      chave: "acao",
      titulo: "Ação",
      tipo: "acao",
      celula: (p, { acaoCheia }) => (
        <Botao
          variante={acaoCheia ? "cheio" : "contorno"}
          tamanho={estreita ? "celular" : "linha"}
          data-acao={acaoCheia ? "cheia" : "contorno"}
          onClick={() => modulo.abrir(p)}
          style={{ width: estreita ? "100%" : undefined }}
        >
          {verboDaLinha(p, modulo.meuId)}
        </Botao>
      ),
    },
  ];

  return (
    <CartaoDaAba modulo={modulo}>
      {modulo.carregando ? (
        <Vazio>Carregando as Pendências...</Vazio>
      ) : linhas.length === 0 ? (
        <Vazio>Nada encontrado com esse filtro.</Vazio>
      ) : (
        <Tabela
          legenda="Pendências abertas"
          colunas={colunas}
          linhas={linhas}
          chaveDaLinha={(p) => p.id_acao}
          acaoCheiaEm={(p) => nivelDaPendencia(p) === 5}
        />
      )}
    </CartaoDaAba>
  );
}
