"use client";

// As listas do Comitê de Conduta no design system (issue #2410, PRD #2342,
// ADR 0118): MINHA VEZ e Casos na linha de lista (`PLATAFORMA.md` 4.7 e 5.1).
// Só entram com a chave do visual novo ligada; sem ela, cada tela segue com a
// lista de hoje.

import { useRouter } from "next/navigation";

import { Etiqueta } from "@/components/ui/Etiqueta";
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
 * a ação inteira, com o marco ("Verificar se houve retaliação (180 dias)"),
 * porque o título tem duas linhas e o contexto só uma, cortada no celular; o
 * contexto diz o protocolo e a etapa, e o botão leva o verbo curto. A tela
 * tem o painel "O que fazer agora", então nenhuma linha leva a ação cheia.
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
        titulo: item.acao,
        contexto: `${item.protocolo} · ${rotuloDaEtapa(item.etapa)}`,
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

/** Rito, etapa e a origem, curtos, porque o contexto é uma linha só e corta no celular. */
function contextoDoCaso(caso: CasoDaLista): string {
  const partes = [rotuloDoRito(caso.rito), rotuloDaEtapa(caso.etapa)];
  if (caso.origem === "ouvidoria") partes.push("Ouvidoria");
  return partes.join(" · ");
}

/**
 * A guarda vencida é o que fazer com o caso, então vai no título, que tem
 * duas linhas, e não no contexto, que corta.
 */
function tituloDoCaso(caso: CasoDaLista): string {
  return caso.eliminado_em ? `${caso.protocolo} · Guarda vencida: elimine o envelope de papel` : caso.protocolo;
}

/**
 * O prazo vencido fica registrado para sempre: o selo segue o prazo de agora
 * (o novo, depois de prorrogar, ou "Concluído"), então a marca é à parte.
 */
function marcaDoPrazoVencido(caso: CasoDaLista) {
  return caso.prazo_vencido ? <Etiqueta tom="critico">Prazo vencido</Etiqueta> : undefined;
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
        titulo: tituloDoCaso(caso),
        contexto: contextoDoCaso(caso),
        etiqueta: marcaDoPrazoVencido(caso),
        acao: { rotulo: "Abrir caso", aoClicar: () => router.push(enderecoDoCaso(caso.id)) },
      })),
  })).filter((grupo) => grupo.itens.length > 0);

  return <ListaDeLinhas rotulo="Casos" semAcaoCheia grupos={grupos} />;
}
