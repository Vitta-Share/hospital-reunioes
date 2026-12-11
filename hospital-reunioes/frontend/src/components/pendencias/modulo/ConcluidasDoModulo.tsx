"use client";

// A aba Concluídas de Pendências no visual novo (issue #2406, o
// `T.concluidas` do site do diretor): o mesmo topo e a mesma barra, e a
// tabela das fechadas, da conclusão mais recente para a mais antiga. A
// Entrega é um selo que vem do servidor: no prazo ou fora dele. A cancelada
// entra também, com o selo neutro.

import { SeloDeSituacao, type NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import type { Pendencia } from "@/types";

import { CelulaDaPendencia, CelulaDoResponsavel, dataCompleta, larguraDosSelos } from "./celulas";
import { CartaoDaAba, Vazio } from "./ListaDoModulo";
import { usePendenciasDoModulo } from "./usePendenciasDoModulo";

/** O selo da Entrega: "No prazo", "Fora do prazo" ou, na cancelada, "Cancelada". */
export function seloDaEntrega(p: Pendencia): { nivel: NivelDoPrazo; rotulo: string } {
  if (p.status === "CANCELADO") return { nivel: 0, rotulo: "Cancelada" };
  return p.entregue_no_prazo === false ? { nivel: 5, rotulo: "Fora do prazo" } : { nivel: 1, rotulo: "No prazo" };
}

function quando(p: Pendencia): string {
  return p.concluida_em ?? p.updated_at ?? "";
}

export function ConcluidasDoModulo() {
  const modulo = usePendenciasDoModulo();
  const linhas = modulo.pendencias
    .filter((p) => p.status === "CONCLUIDO" || p.status === "CANCELADO")
    .sort((a, b) => quando(b).localeCompare(quando(a)));
  const largura = larguraDosSelos(linhas.map((p) => seloDaEntrega(p).rotulo));

  const colunas: ColunaDaTabela<Pendencia>[] = [
    {
      chave: "pendencia",
      titulo: "Pendência",
      celula: (p) => <CelulaDaPendencia p={p} aoAbrir={() => modulo.abrir(p)} comOrigem={false} />,
    },
    { chave: "responsavel", titulo: "Responsável", celula: (p) => <CelulaDoResponsavel p={p} meuId={modulo.meuId} /> },
    { chave: "prazo", titulo: "Prazo", tipo: "numero", celula: (p) => dataCompleta(p.prazo) },
    {
      chave: "entrega",
      titulo: "Entrega",
      tipo: "elementos",
      celula: (p) => {
        const selo = seloDaEntrega(p);
        return <SeloDeSituacao nivel={selo.nivel} rotulo={selo.rotulo} largura={largura} />;
      },
    },
  ];

  return (
    <CartaoDaAba modulo={modulo}>
      {modulo.carregando ? (
        <Vazio>Carregando as Pendências...</Vazio>
      ) : linhas.length === 0 ? (
        <Vazio>Nada encontrado com esse filtro.</Vazio>
      ) : (
        <Tabela legenda="Pendências concluídas" colunas={colunas} linhas={linhas} chaveDaLinha={(p) => p.id_acao} />
      )}
    </CartaoDaAba>
  );
}
