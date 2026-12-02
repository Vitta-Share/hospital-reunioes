"use client";

import { useRouter } from "next/navigation";

import { type EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { ListaDeLinhas, type GrupoDaLista, type ItemDaLista } from "@/components/ui/ListaDeLinhas";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";

import { formatarData, ORIGENS, type Caso } from "./NotificacoesDoNucleo";

/**
 * Os grupos da fila, na ordem em que aparecem, cada um com a etapa que dá a
 * cor do cabeçalho (`PLATAFORMA.md` 5.1). O estado do caso decide o grupo; o
 * prazo fica só no selo da linha.
 */
const GRUPOS: readonly { chave: string; titulo: string; etapa: EtapaDoGrupo; estados: readonly string[] }[] = [
  { chave: "triagem", titulo: "Aguardando triagem", etapa: "aguarda-comecar", estados: ["recebida", "em_triagem"] },
  { chave: "andamento", titulo: "Em andamento", etapa: "em-andamento", estados: ["classificada", "em_analise_agregada"] },
  { chave: "concluidas", titulo: "Concluídas", etapa: "encerrado", estados: ["encaminhada", "fora_de_escopo"] },
];

/** O estado que a tela ainda não conhece fica em andamento: não some da fila. */
const GRUPO_DO_ESTADO_DESCONHECIDO = "andamento";

const NIVEIS: readonly NivelDoPrazo[] = [0, 1, 2, 3, 4, 5];

/** O nível do servidor; sem ele (ou fora da escala), o selo fica cinza. */
function nivelDoCaso(caso: Caso): NivelDoPrazo {
  return NIVEIS.find((nivel) => nivel === caso.nivel_do_prazo) ?? 0;
}

function contextoDoCaso(caso: Caso): string {
  const origem =
    caso.origem === "ouvidoria"
      ? caso.ouvidoria?.estado
        ? `Veio da Ouvidoria: ${caso.ouvidoria.estado}`
        : "Veio da Ouvidoria"
      : (ORIGENS[caso.origem] ?? caso.origem);
  return [caso.protocolo, caso.setor ?? "Setor não informado", formatarData(caso.data_ocorrencia), origem].join(" · ");
}

/**
 * A lista de Notificações no design system (issue #2409, ADR 0118): um
 * cabeçalho por etapa, uma linha por caso, o selo pelo Nível do prazo que o
 * servidor calculou e, dentro do grupo, o mais grave no topo. O caso abre na
 * tela dele, que mostra quem notificou e os anexos.
 */
export function ListaDasNotificacoes({ casos }: { casos: readonly Caso[] }) {
  const router = useRouter();

  const itemDoCaso = (caso: Caso): ItemDaLista => {
    const nivel = nivelDoCaso(caso);
    return {
      chave: caso.id,
      nivel,
      situacao: (caso.nivel_do_prazo === nivel && caso.rotulo_do_selo) || "Sem prazo",
      titulo: caso.relato,
      contexto: contextoDoCaso(caso),
      etiqueta: caso.grave_ou_morte ? <Etiqueta tom="critico">Grave ou houve morte</Etiqueta> : undefined,
      acao: { rotulo: "Abrir", aoClicar: () => router.push(`/seguranca-do-paciente/notificacoes/${caso.id}`) },
    };
  };

  const grupoDoCaso = (caso: Caso) =>
    GRUPOS.find((grupo) => grupo.estados.includes(caso.estado))?.chave ?? GRUPO_DO_ESTADO_DESCONHECIDO;

  const grupos: GrupoDaLista[] = GRUPOS.map((grupo) => ({
    chave: grupo.chave,
    titulo: grupo.titulo,
    etapa: grupo.etapa,
    // Vencidos sempre no topo (`PLATAFORMA.md` 5.1); no mesmo nível, a ordem do servidor.
    itens: casos
      .filter((caso) => grupoDoCaso(caso) === grupo.chave)
      .map(itemDoCaso)
      .sort((a, b) => b.nivel - a.nivel),
  })).filter((grupo) => grupo.itens.length > 0);

  return <ListaDeLinhas rotulo="Notificações" grupos={grupos} />;
}
