"use client";

// As listas do Comitê de Conduta no design system (issue #2410, PRD #2342,
// ADR 0118): MINHA VEZ e Casos na linha de lista (`PLATAFORMA.md` 4.7 e 5.1).
// Só entram com a chave do visual novo ligada; sem ela, cada tela segue com a
// lista de hoje.

import { useRouter } from "next/navigation";

import { ListaDeLinhas, type GrupoDaLista, type ItemDaLista } from "@/components/ui/ListaDeLinhas";
import type { EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
import {
  rotuloDaEtapa,
  rotuloDoRito,
  textoDoPrazo,
  verboDaAcao,
  type CasoDaLista,
  type ItemDaMinhaVez,
  type SeloDoServidor,
  type Situacao,
} from "@/lib/conduta/comite";

function enderecoDoCaso(id: string): string {
  return `/comite-de-conduta/casos/${id}`;
}

/**
 * O selo pelo Nível do prazo que o servidor mandou. Sem o nível (servidor
 * antigo), o selo fica cinza, como o item sem prazo, e diz o prazo em texto.
 */
function seloDaLinha(linha: SeloDoServidor, textoDeReserva: string): Pick<ItemDaLista, "nivel" | "situacao"> {
  return { nivel: linha.nivel_do_prazo ?? 0, situacao: linha.rotulo_do_selo ?? textoDeReserva };
}

/**
 * MINHA VEZ: a ordem é a do servidor (o que vence antes no topo). O título é
 * o protocolo, o contexto diz a etapa e a ação inteira, e o botão leva o
 * verbo curto. A tela tem o painel "O que fazer agora", então nenhuma linha
 * leva a ação cheia.
 */
export function ListaDaMinhaVez({ itens }: { itens: readonly ItemDaMinhaVez[] }) {
  const router = useRouter();
  return (
    <ListaDeLinhas
      rotulo="O que depende de você"
      semAcaoCheia
      itens={itens.map((item) => ({
        chave: item.id,
        ...seloDaLinha(item, textoDoPrazo(item.faltam_dias)),
        titulo: item.protocolo,
        contexto: `${rotuloDaEtapa(item.etapa)} · ${item.acao}`,
        acao: { rotulo: verboDaAcao(item.acao), aoClicar: () => router.push(enderecoDoCaso(item.id)) },
      }))}
    />
  );
}

/** Os grupos de Casos, na ordem do rito: a etapa dá a cor do cabeçalho. */
const GRUPOS: { situacao: Situacao; titulo: string; etapa: EtapaDoGrupo }[] = [
  { situacao: "em_triagem", titulo: "Em triagem", etapa: "aguarda-comecar" },
  { situacao: "em_andamento", titulo: "Em andamento", etapa: "em-andamento" },
  { situacao: "encerrado", titulo: "Encerrados", etapa: "encerrado" },
];

/** Rito e etapa, e o que a linha de hoje dizia à parte: a origem e a guarda vencida. */
function contextoDoCaso(caso: CasoDaLista): string {
  const partes = [rotuloDoRito(caso.rito), rotuloDaEtapa(caso.etapa)];
  if (caso.origem === "ouvidoria") partes.push("Origem: Ouvidoria");
  if (caso.eliminado_em) partes.push("Guarda vencida: elimine o envelope de papel");
  return partes.join(" · ");
}

/**
 * Casos: um grupo por situação, cada um com o cabeçalho da etapa, na ordem
 * do servidor dentro do grupo. Grupo vazio não aparece.
 */
export function ListaDosCasos({ casos }: { casos: readonly CasoDaLista[] }) {
  const router = useRouter();
  const grupos: GrupoDaLista[] = GRUPOS.map((grupo) => ({
    chave: grupo.situacao,
    titulo: grupo.titulo,
    etapa: grupo.etapa,
    itens: casos
      .filter((caso) => caso.situacao === grupo.situacao)
      .map((caso) => ({
        chave: caso.id,
        ...seloDaLinha(caso, textoDoPrazo(caso.faltam_dias, caso.situacao === "encerrado")),
        titulo: caso.protocolo,
        contexto: contextoDoCaso(caso),
        acao: { rotulo: "Abrir caso", aoClicar: () => router.push(enderecoDoCaso(caso.id)) },
      })),
  })).filter((grupo) => grupo.itens.length > 0);

  return <ListaDeLinhas rotulo="Casos" semAcaoCheia grupos={grupos} />;
}
