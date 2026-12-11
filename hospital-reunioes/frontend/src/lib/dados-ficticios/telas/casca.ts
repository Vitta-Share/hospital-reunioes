import type { MeusNumerosDaPessoa } from "@/components/inicio/MeusNumeros";
import type { InicioDaPessoa } from "@/components/inicio/MinhaFila";
import type { QuemResponde } from "@/components/inicio/QuemRespondeAVoce";
import type { ContadoresDoMenu } from "@/hooks/useContadoresDoMenu";
import type { Notificacao } from "@/types";

import { PESSOAS } from "../acessos";
import type { RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/* A casca de toda tela: o menu, as notificações e o Início (issue #2485). */

const CONTADORES: ContadoresDoMenu = { pendencias_atrasadas: 2, rotinas: 1, pops: 3, ouvidoria: 4, nsp: 2 };

const NOTIFICACOES: Notificacao[] = [
  {
    id: "notif-1",
    destinatario_id: PESSOAS.colaborador.participante.id,
    tipo: "PRAZO_PROXIMO",
    titulo: "Pendência vence amanhã",
    mensagem: "Revisar a escala de plantão do setor modelo.",
    lida: false,
    created_at: momento(-1),
  },
  {
    id: "notif-2",
    destinatario_id: PESSOAS.colaborador.participante.id,
    tipo: "COMENTARIO",
    titulo: "Comentário novo na pendência",
    mensagem: "Há um comentário fictício esperando a sua leitura.",
    lida: true,
    created_at: momento(-3),
  },
];

function inicio(): InicioDaPessoa {
  return {
    hoje: dia(0),
    saudacao: "Bom dia!",
    frase: {
      titulo: "Você tem 2 itens vencidos",
      apoio: "Comece pelo que passou do prazo.",
      situacao: "tem 2 itens vencidos",
    },
    em_dia: false,
    contadores: { passou_do_prazo: 2, ate_48_horas: 1, proximos_7_dias: 2 },
    itens: [
      {
        tipo: "pendencia",
        id: "pend-1",
        titulo: "Revisar a escala de plantão",
        origem: "Reunião do setor modelo",
        prazo: dia(-3),
        chegou_em: momento(-10),
        area: "Reuniões",
        acao: "Abrir",
        destino: "/pendencias",
        acao_de_um_clique: null,
        grupo: "passou_do_prazo",
        dias_de_atraso: 3,
        nivel_do_prazo: 5,
        rotulo_do_selo: "Vencido há 3 dias",
      },
      {
        tipo: "pendencia",
        id: "pend-2",
        titulo: "Atualizar o quadro de indicadores",
        origem: "Reunião mensal fictícia",
        prazo: dia(-1),
        chegou_em: momento(-8),
        area: "Reuniões",
        acao: "Abrir",
        destino: "/pendencias",
        acao_de_um_clique: null,
        grupo: "passou_do_prazo",
        dias_de_atraso: 1,
        nivel_do_prazo: 4,
        rotulo_do_selo: "Vencido há 1 dia",
      },
      {
        tipo: "pop",
        id: "pop-1",
        titulo: "Ler o POP de higienização das mãos",
        origem: "POPs",
        prazo: dia(1),
        chegou_em: momento(-2),
        area: "POPs",
        acao: "Ler",
        destino: "/pops",
        acao_de_um_clique: null,
        grupo: "ate_48_horas",
        dias_de_atraso: null,
        nivel_do_prazo: 3,
        rotulo_do_selo: "Vence amanhã",
      },
      {
        tipo: "pendencia",
        id: "pend-3",
        titulo: "Enviar a lista de materiais",
        origem: "Reunião do setor modelo",
        prazo: dia(5),
        chegou_em: momento(-1),
        area: "Reuniões",
        acao: "Abrir",
        destino: "/pendencias",
        acao_de_um_clique: null,
        grupo: "proximos_7_dias",
        dias_de_atraso: null,
        nivel_do_prazo: 1,
        rotulo_do_selo: "Vence em 5 dias",
      },
    ],
    avisos: [],
    trilho: [],
    rotinas_do_ciclo: [],
    filas_do_papel: [],
  };
}

const MEUS_NUMEROS: MeusNumerosDaPessoa = {
  numeros_90_dias: { no_prazo: 18, fora_do_prazo: 3 },
  entregues_7_dias: [
    { id: "ent-1", titulo: "Conferir o estoque fictício", concluida_em: momento(-2), no_prazo: true },
    { id: "ent-2", titulo: "Organizar a pauta da reunião", concluida_em: momento(-4), no_prazo: false },
  ],
};

const QUEM_RESPONDE: QuemResponde = {
  pessoas: [
    {
      id: PESSOAS.facilitador.participante.id,
      nome: PESSOAS.facilitador.participante.nome_completo,
      cargo: "Coordenador fictício",
      vencidos: 1,
      em_aberto: 4,
      ultimo_acesso: momento(-1),
      entregas_90_dias: { no_prazo: 12, fora_do_prazo: 2 },
      itens_vencidos: [
        { id: "venc-1", titulo: "Revisar o checklist", origem: "Reunião do setor modelo", prazo: dia(-2), dias_de_atraso: 2 },
      ],
    },
  ],
};

export const ROTAS_DA_CASCA: RotaFicticia[] = [
  { caminho: "/inicio/contadores-do-menu", responder: () => CONTADORES },
  { caminho: "/notificacoes/count", responder: () => ({ nao_lidas: 1 }) },
  { caminho: "/notificacoes", responder: () => NOTIFICACOES },
  { caminho: "/ouvidoria/novidades", acessos: ["ouvidoria"], responder: () => ({ total: 4 }) },
  { caminho: "/inicio", responder: inicio },
  { caminho: "/inicio/meus-numeros", responder: () => MEUS_NUMEROS },
  { caminho: "/inicio/quem-responde", responder: () => QUEM_RESPONDE },
];
