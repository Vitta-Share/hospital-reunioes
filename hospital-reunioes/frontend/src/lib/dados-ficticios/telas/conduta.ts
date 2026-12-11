import type { ItemDosPedidos } from "@/lib/conduta/afastamento";
import type { CasoDaLista, ItemDaMinhaVez } from "@/lib/conduta/comite";
import type { ItemDaConfiguracao } from "@/lib/conduta/configuracoes";
import type { ListaDaDirecao } from "@/lib/conduta/direcao";
import type { LinhaDoRegistro, ListaDeMembros, MembroDoComite } from "@/lib/conduta/membros";
import type { ResumoDoComite } from "@/lib/conduta/modulo";

import { PESSOAS } from "../acessos";
import type { RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/*
 * Comitê de Conduta: Minha vez, Casos, Recomendações, Membros e
 * Configurações (issues #2485 e #2410). Só metadados, como a API: protocolo,
 * rito, etapa, categoria e prazo, sem nome de envolvido e sem relato.
 * A Fabi (presidente_comite) faz as vezes da coordenação e da Direção; o Edu
 * (membro_comite) é membro, sem Recomendações nem Configurações.
 */

const DO_COMITE = ["membro_comite", "presidente_comite"] as const;

const MINHA_VEZ: ItemDaMinhaVez[] = [
  {
    id: "caso-conduta-1",
    protocolo: "CC-2026-0012",
    etapa: "acompanhamento",
    rito: "completo",
    categoria: "C",
    acao: "Verificar se houve retaliação (60 dias)",
    prazo_em: dia(-35),
    prazo_vencido: false,
    faltam_dias: -35,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 35 dias",
  },
  {
    id: "caso-conduta-2",
    protocolo: "CC-2026-0015",
    etapa: "encaminhamento",
    rito: "encaminhamento",
    categoria: "F",
    acao: "Enviar a orientação",
    prazo_em: dia(2),
    prazo_vencido: false,
    faltam_dias: 2,
    nivel_do_prazo: 3,
    rotulo_do_selo: "Vence em 2 dias",
  },
  {
    id: "caso-conduta-5",
    protocolo: "CC-2026-0018",
    etapa: "voto",
    rito: "completo",
    categoria: "A",
    acao: "Votar",
    prazo_em: dia(19),
    prazo_vencido: false,
    faltam_dias: 19,
    nivel_do_prazo: 2,
    rotulo_do_selo: "No prazo",
  },
  {
    id: "caso-conduta-6",
    protocolo: "CC-2026-0021",
    etapa: "triagem",
    rito: null,
    categoria: null,
    acao: "Confirmar a triagem",
    prazo_em: null,
    prazo_vencido: false,
    faltam_dias: null,
    nivel_do_prazo: 0,
    rotulo_do_selo: "Sem prazo",
  },
];

/** Um caso da lista, a partir de um item de Minha vez. */
function casoDa(item: ItemDaMinhaVez, extra: Partial<CasoDaLista> = {}): CasoDaLista {
  return {
    id: item.id,
    protocolo: item.protocolo,
    etapa: item.etapa,
    rito: item.rito,
    categoria: item.categoria ?? null,
    situacao: item.etapa === "triagem" ? "em_triagem" : "em_andamento",
    prazo_em: item.prazo_em,
    prazo_vencido: item.prazo_vencido,
    faltam_dias: item.faltam_dias,
    nivel_do_prazo: item.nivel_do_prazo,
    rotulo_do_selo: item.rotulo_do_selo,
    rota: "comum",
    ...extra,
  };
}

const CASOS: CasoDaLista[] = [
  ...MINHA_VEZ.map((item) => casoDa(item)),
  casoDa(
    {
      id: "caso-conduta-7",
      protocolo: "CC-2026-0024",
      etapa: "apuracao",
      rito: "especial",
      categoria: "C",
      acao: "",
      prazo_em: dia(41),
      prazo_vencido: false,
      faltam_dias: 41,
      nivel_do_prazo: 2,
      rotulo_do_selo: "No prazo",
    },
    { rota: "especial" },
  ),
  casoDa(
    {
      id: "caso-conduta-8",
      protocolo: "CC-2026-0003",
      etapa: "encerrado",
      rito: "rapido",
      categoria: "B",
      acao: "",
      prazo_em: dia(-60),
      prazo_vencido: false,
      faltam_dias: -60,
      nivel_do_prazo: 1,
      rotulo_do_selo: "Concluído",
    },
    { situacao: "encerrado", encerrado_em: momento(-50) },
  ),
];

const PEDIDOS: ItemDosPedidos[] = [
  { id: "afastamento-1", caso_id: "caso-conduta-7", registrado_em: momento(-3), resultado: null, parecer_anexado: false },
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
  {
    acao: "inclusao",
    pessoa: "Hugo Imaginário",
    autor: PESSOAS.presidente_comite.participante.nome_completo,
    detalhe: "Membro.",
    registrado_em: momento(-200),
  },
];

const RECOMENDACOES: ListaDaDirecao = {
  registra_decisao: false,
  recomendacoes: [
    {
      id: "caso-conduta-3",
      protocolo: "CC-2026-0009",
      categoria: "A",
      enviado_a_direcao_em: momento(-5),
      decisao: null,
      comunicada: false,
    },
    {
      id: "caso-conduta-4",
      protocolo: "CC-2026-0004",
      categoria: "B",
      enviado_a_direcao_em: momento(-20),
      decisao: "acata",
      comunicada: false,
    },
    {
      id: "caso-conduta-9",
      protocolo: "CC-2026-0001",
      categoria: "D",
      enviado_a_direcao_em: momento(-48),
      decisao: "acata",
      comunicada: true,
    },
  ],
};

function versao(chave: string, n: number, texto: string) {
  return { id: `${chave}-v${n}`, versao: n, texto, autor: "Fabi Simulada", criado_em: momento(-10 * n) };
}

const CONFIGURACOES: ItemDaConfiguracao[] = [
  {
    chave: "entrada",
    rotulo: "Entrada da página pública",
    grupo: "Telas públicas",
    publico: true,
    versoes: [
      versao("entrada", 3, "Este canal é para relatar conduta grave no trabalho. Você pode relatar sem dizer quem é."),
      versao("entrada", 2, "Relate aqui a conduta grave que você viu no trabalho."),
    ],
  },
  {
    chave: "privacidade",
    rotulo: "Aviso de privacidade",
    grupo: "Telas públicas",
    publico: true,
    versoes: [versao("privacidade", 2, "O relato é cifrado e só o Comitê de Conduta lê.")],
  },
  {
    chave: "protecao",
    rotulo: "Página de Proteção",
    grupo: "Telas públicas",
    publico: true,
    versoes: [versao("protecao", 1, "Quem relata de boa-fé está protegido contra retaliação.")],
  },
  {
    chave: "resposta",
    rotulo: "Resposta automática ao relatar",
    grupo: "Telas públicas",
    publico: true,
    versoes: [versao("resposta", 2, "Recebemos o seu relato. Guarde o protocolo e o código para acompanhar.")],
  },
];

const CODIGO = {
  versoes: [
    { id: "codigo-2", versao: 2, vigente_desde: dia(-120), nome_arquivo: "codigo-v2.pdf", tamanho_bytes: 1000, autor: "Fabi Simulada", criado_em: momento(-121) },
    { id: "codigo-1", versao: 1, vigente_desde: dia(-400), nome_arquivo: "codigo-v1.pdf", tamanho_bytes: 1000, autor: "Fabi Simulada", criado_em: momento(-401) },
  ],
};

function resumo(acesso: string): ResumoDoComite {
  return {
    esperando_voce: MINHA_VEZ.length,
    esperando_vencidos: MINHA_VEZ.filter((item) => item.nivel_do_prazo === 5).length,
    casos_abertos: CASOS.filter((caso) => caso.situacao !== "encerrado").length,
    na_rota_especial: CASOS.filter((caso) => caso.rota === "especial" && caso.situacao !== "encerrado").length,
    // Só a Direção vê o número (decisão de sigilo pendente).
    recomendacoes_sem_decisao:
      acesso === "presidente_comite" ? RECOMENDACOES.recomendacoes.filter((r) => r.decisao === null).length : null,
  };
}

export const ROTAS_DA_CONDUTA: RotaFicticia[] = [
  {
    caminho: "/comite-de-conduta/minha-vez",
    acessos: DO_COMITE,
    responder: () => ({ itens: MINHA_VEZ, termo_pendente: false, ve_a_fila_do_comite: false, aviso_da_fila_do_comite: null }),
  },
  { caminho: "/comite-de-conduta/resumo", acessos: DO_COMITE, responder: ({ acesso }) => resumo(acesso) },
  { caminho: "/comite-de-conduta/casos", acessos: DO_COMITE, responder: () => ({ casos: CASOS }) },
  {
    caminho: "/comite-de-conduta/rota-especial/contagem",
    acessos: DO_COMITE,
    responder: () => ({ recebidos: 1, concluidos: 0, em_aberto: 1 }),
  },
  { caminho: "/comite-de-conduta/afastamentos/pedidos", acessos: ["presidente_comite"], responder: () => ({ pedidos: PEDIDOS }) },
  { caminho: "/comite-de-conduta/membros", acessos: DO_COMITE, responder: () => MEMBROS },
  { caminho: "/comite-de-conduta/membros/registro", acessos: DO_COMITE, responder: () => ({ registro: REGISTRO }) },
  {
    caminho: "/comite-de-conduta/direcao/recomendacoes",
    acessos: ["presidente_comite"],
    responder: () => RECOMENDACOES,
  },
  { caminho: "/comite-de-conduta/configuracoes", acessos: ["presidente_comite"], responder: () => ({ itens: CONFIGURACOES }) },
  { caminho: "/comite-de-conduta/codigo-de-conduta", acessos: ["presidente_comite"], responder: () => CODIGO },
];
