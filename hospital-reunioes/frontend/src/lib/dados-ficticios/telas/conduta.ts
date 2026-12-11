import type { ItemDaMinhaVez } from "@/lib/conduta/comite";
import type { ListaDaDirecao } from "@/lib/conduta/direcao";
import type { LinhaDoRegistro, ListaDeMembros, MembroDoComite } from "@/lib/conduta/membros";

import { PESSOAS } from "../acessos";
import type { RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/* Comitê de Conduta: Minha vez, Membros e Recomendações (issue #2485). */

const DO_COMITE = ["membro_comite", "presidente_comite"] as const;

const MINHA_VEZ: ItemDaMinhaVez[] = [
  {
    id: "caso-conduta-1",
    protocolo: "CC-2026-0012",
    etapa: "leitura",
    rito: "completo",
    acao: "Ler o relato e registrar o seu parecer",
    prazo_em: dia(-1),
    prazo_vencido: true,
    faltam_dias: -1,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 1 dia",
  },
  {
    id: "caso-conduta-2",
    protocolo: "CC-2026-0015",
    etapa: "votacao",
    rito: "rapido",
    acao: "Votar a recomendação",
    prazo_em: dia(2),
    prazo_vencido: false,
    faltam_dias: 2,
    nivel_do_prazo: 2,
    rotulo_do_selo: "Vence em 2 dias",
  },
];

function membro(
  n: number,
  nome: string,
  participanteId: string,
  papel: MembroDoComite["papel"],
  cadeira: string
): MembroDoComite {
  return {
    id: `membro-${n}`,
    participante_id: participanteId,
    nome,
    papel,
    cadeira,
    e_diretor: papel === "coordenacao",
    vigencia_inicio: dia(-200),
    vigencia_fim: dia(165),
    encerrada_em: null,
    termo_assinado: n !== 4,
    termo: n === 4 ? "aguardando_assinatura" : "assinado",
    situacao: "vigente",
  };
}

const MEMBROS: ListaDeMembros = {
  data: null,
  pode_cadastrar: false,
  membros: [
    membro(1, PESSOAS.presidente_comite.participante.nome_completo, PESSOAS.presidente_comite.participante.id, "coordenacao", "Coordenação"),
    membro(2, PESSOAS.membro_comite.participante.nome_completo, PESSOAS.membro_comite.participante.id, "segundo_leitor", "Membro e segundo leitor"),
    membro(3, "Hugo Imaginário", "00000000-0000-4000-8000-000000000031", "membro", "Membro"),
    membro(4, "Joana Suposta", "00000000-0000-4000-8000-000000000032", "suplente", "Suplente"),
  ],
};

const REGISTRO: LinhaDoRegistro[] = [
  {
    acao: "inclusao",
    pessoa: "Joana Suposta",
    autor: PESSOAS.presidente_comite.participante.nome_completo,
    detalhe: "Incluída como suplente.",
    registrado_em: momento(-30),
  },
];

const RECOMENDACOES: ListaDaDirecao = {
  registra_decisao: false,
  recomendacoes: [
    { id: "caso-conduta-3", protocolo: "CC-2026-0009", enviado_a_direcao_em: momento(-5), decisao: null },
    { id: "caso-conduta-4", protocolo: "CC-2026-0004", enviado_a_direcao_em: momento(-20), decisao: "acata" },
  ],
};

export const ROTAS_DA_CONDUTA: RotaFicticia[] = [
  {
    caminho: "/comite-de-conduta/minha-vez",
    acessos: DO_COMITE,
    responder: () => ({ itens: MINHA_VEZ, termo_pendente: false, ve_a_fila_do_comite: false, aviso_da_fila_do_comite: null }),
  },
  { caminho: "/comite-de-conduta/membros", acessos: DO_COMITE, responder: () => MEMBROS },
  { caminho: "/comite-de-conduta/membros/registro", acessos: DO_COMITE, responder: () => ({ registro: REGISTRO }) },
  {
    caminho: "/comite-de-conduta/direcao/recomendacoes",
    acessos: ["presidente_comite"],
    responder: () => RECOMENDACOES,
  },
];
