import type { DefinicaoDeProcesso } from "@/components/reunioes/ListaDeDefinicoesDeProcesso";
import type { PainelNoVisualNovo } from "@/components/dashboard/DashboardNoVisualNovo";
import type { AtaDoDashboard } from "@/lib/reunioes/atasDoDashboard";
import type { EventoCalendario } from "@/lib/reunioes/calendario";
import type { FacilitadorOption } from "@/types";

import { PESSOAS, type Acesso } from "../acessos";
import type { Pedido, RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/* Reuniões, Calendário, Dashboard e Definições de processo (issue #2413). */

const SETORES = ["Setor Modelo", "Ala Exemplo", "Unidade Teste", "Núcleo Fictício"];

/** Quem conduz as Reuniões que não são de quem vê. */
const OUTROS: FacilitadorOption[] = [
  { id: "00000000-0000-4000-8000-000000000101", nome_completo: "Nina Exemplar", setor: "Ala Exemplo" },
  { id: "00000000-0000-4000-8000-000000000102", nome_completo: "Teo Amostral", setor: "Unidade Teste" },
];

type Base = [dias: number, hora: string, titulo: string, status: string, conduz: "eu" | 0 | 1, participantes: number];

/** Os dias contam a partir de hoje; "eu" é quem está vendo pelo Ver como. */
const BASE: Base[] = [
  [-16, "15:00", "Comissão de Controle Modelo", "AGUARDANDO_ASSINATURA", 0, 4],
  [-4, "11:00", "Reunião da Ala Exemplo", "AGUARDANDO_ASSINATURA", 1, 4],
  [-2, "15:30", "Reunião da Unidade Teste", "AGUARDANDO_RESOLUCAO", "eu", 3],
  [-1, "10:00", "Comissão Fictícia de Farmácia", "AGUARDANDO_VALIDACAO", "eu", 4],
  [0, "14:00", "Reunião da Diretoria Modelo", "PROGRAMADA", "eu", 6],
  [1, "09:30", "Comissão de Controle Modelo", "PROGRAMADA", 0, 3],
  [2, "16:00", "Qualidade de Exemplo", "PROGRAMADA", "eu", 4],
  [6, "08:00", "Reunião do Núcleo Fictício", "PROGRAMADA", 0, 4],
  [13, "10:00", "Reunião da Diretoria Modelo", "PROGRAMADA", "eu", 5],
  [-2, "07:30", "Passagem de plantão de exemplo", "APROVADA", "eu", 3],
  [-7, "10:00", "Reunião da Diretoria Modelo", "ASSINADA", "eu", 5],
];

const SELO: Record<string, [number, string]> = {
  PROGRAMADA: [2, "Programada"],
  AGUARDANDO_RESOLUCAO: [3, "Resolução de nomes"],
  AGUARDANDO_VALIDACAO: [3, "Ata para validar"],
  AGUARDANDO_ASSINATURA: [3, "Aguarda assinatura"],
  APROVADA: [1, "Aprovada"],
  ASSINADA: [1, "Assinada"],
};

const NOMES_DE_PARTICIPANTE = ["Ana Teste", "Beto Modelo", "Cris Amostra", "Davi Exemplo", "Eva Simulada", "Fred Fictício"];

function participantes(quantos: number, eu: { id: string; nome_completo: string } | null) {
  const lista = NOMES_DE_PARTICIPANTE.slice(0, eu ? quantos - 1 : quantos).map((nome, i) => ({
    id: `00000000-0000-4000-8000-0000000002${String(i).padStart(2, "0")}`,
    nome,
    cargo: "Cargo fictício",
  }));
  return eu ? [{ id: eu.id, nome: eu.nome_completo, cargo: "Cargo fictício" }, ...lista] : lista;
}

function reunioes(acesso: Acesso): EventoCalendario[] {
  const eu = PESSOAS[acesso].participante;
  return BASE.map(([dias, hora, titulo, status, conduz, quantos], i) => {
    const facilitador = conduz === "eu" ? eu : OUTROS[conduz];
    const [nivel, rotulo] = SELO[status];
    return {
      id_reuniao: `reuniao-${i + 1}`,
      data: dia(dias),
      hora_inicio: `${hora}:00`,
      tipo: "Ordinária",
      titulo,
      objetivo: "Acompanhar os combinados do setor fictício.",
      status_ata: status,
      facilitador_id: facilitador.id,
      participantes: participantes(quantos, eu),
      nivel_do_prazo: nivel,
      rotulo_do_selo: rotulo,
      falta_minha_assinatura: status === "AGUARDANDO_ASSINATURA" && acesso !== "secretaria",
      facilitador_nome: conduz === "eu" ? null : facilitador.nome_completo,
    };
  });
}

/** A janela pedida e, com `incluir_abertas`, as Atas que ainda esperam alguém. */
function calendario({ acesso, busca }: Pedido): EventoCalendario[] {
  const inicio = busca.get("data_inicio") ?? "";
  const fim = busca.get("data_fim") ?? "9999-12-31";
  const abertas = busca.get("incluir_abertas") === "true";
  return reunioes(acesso).filter(
    (r) => (r.data >= inicio && r.data <= fim) || (abertas && !["APROVADA", "ASSINADA"].includes(r.status_ata)),
  );
}

const FACILITADORES: FacilitadorOption[] = [
  { id: PESSOAS.facilitador.participante.id, nome_completo: PESSOAS.facilitador.participante.nome_completo, setor: "Setor Modelo" },
  { id: PESSOAS.super_admin.participante.id, nome_completo: PESSOAS.super_admin.participante.nome_completo, setor: "Setor Modelo" },
  ...OUTROS,
];

function ata(i: number, status: string, dias: number): AtaDoDashboard {
  return {
    id_reuniao: `reuniao-${i}`,
    data: dia(dias),
    tipo: "Ordinária",
    objetivo: "Acompanhar os combinados do setor fictício.",
    status_ata: status,
    updated_at: momento(dias),
    pode_cobrar: true,
  };
}

const ATRASOS_ZERADOS = { repactuacoes_vencidas: 0, concluidas_com_atraso: 0, reaberturas: 0, rotinas_nao_cumpridas: 0 };

type PainelFicticio = PainelNoVisualNovo & {
  situacoes: { pendente: number; em_progresso: number; concluido: number; atrasado: number; repactuada: number };
  atas_paradas: AtaDoDashboard[];
  aguardam_assinatura: AtaDoDashboard[];
};

function painel(): PainelFicticio {
  const cards = { atas_paradas: 2, aguardam_assinatura: 2, atrasadas: 7, vencem_em_3_dias: 3, conformidade: 82, ativas: 16 };
  const porSetor: [string, number, number][] = [
    ["Setor Modelo", 0, 3],
    ["Ala Exemplo", 0, 2],
    ["Unidade Teste", 2, 1],
    ["Núcleo Fictício", 0, 1],
    ["Qualidade de Exemplo", 2, 0],
    ["Comissão Modelo", 1, 0],
  ];
  const conformidades = [74, 76, 75, 79, 78, 80, 79, 82];
  return {
    cards,
    semana_anterior: { ...cards, conformidade: 79, aguardam_assinatura: 1 },
    situacoes: { pendente: 5, em_progresso: 3, concluido: 21, atrasado: 7, repactuada: 1 },
    por_setor: porSetor.map(([setor, noPrazo, atrasado]) => ({
      setor,
      pendente: noPrazo,
      em_progresso: 0,
      concluido: 4,
      atrasado,
      repactuada: 0,
    })),
    atas_paradas: [ata(3, "AGUARDANDO_RESOLUCAO", -2), ata(4, "AGUARDANDO_VALIDACAO", -1)],
    aguardam_assinatura: [ata(1, "AGUARDANDO_ASSINATURA", -16), ata(2, "AGUARDANDO_ASSINATURA", -4)],
    evolucao: conformidades.map((conformidade, i) => ({
      semana: dia(-7 * (conformidades.length - 1 - i)),
      atrasadas: 10 - i,
      conformidade,
    })),
    atrasos_por_setor: porSetor.map(([setor, , atrasado]) => ({ setor, atrasadas: atrasado, atrasos: atrasado, ...ATRASOS_ZERADOS })),
    ranking: [
      ["Nina Exemplar", "Ala Exemplo", 100, 21],
      ["Teo Amostral", "Unidade Teste", 88, 8],
      [PESSOAS.facilitador.participante.nome_completo, "Setor Modelo", 86, 21],
      ["Ana Teste", "Núcleo Fictício", 82, 11],
      ["Beto Modelo", "Comissão Modelo", 78, 18],
    ].map(([nome, setor, noPrazo, entregas], i) => ({
      responsavel_id: `resp-${i + 1}`,
      nome: String(nome),
      setor: String(setor),
      atrasadas: 0,
      atrasos: 0,
      ...ATRASOS_ZERADOS,
      no_prazo: Number(noPrazo),
      entregas: Number(entregas),
    })),
  };
}

const PARTICIPANTES_ATIVOS = [...FACILITADORES, PESSOAS.colaborador.participante].map((p) => ({
  id: p.id,
  nome_completo: p.nome_completo,
  setor: p.setor ?? "Setor Modelo",
}));

const DEFINICOES: [string, string, string, string, number][] = [
  [
    "Unidade Teste",
    "Garantir o item urgente em até 30 minutos à noite e no fim de semana.",
    "Fica definido que o pedido urgente fora do horário vai por telefone ao plantonista de sobreaviso e é registrado no sistema em seguida.",
    "Comissão Fictícia de Farmácia",
    -1,
  ],
  [
    "Unidade Teste",
    "Evitar erro na conferência dos itens de alto cuidado.",
    "Todo item de alto cuidado passa pela conferência de um segundo profissional antes de sair.",
    "Reunião da Diretoria Modelo",
    -7,
  ],
  [
    "Ala Exemplo",
    "Reduzir informação perdida entre turnos.",
    "A passagem de plantão passa a ser feita junto ao leito, com o checklist impresso.",
    "Passagem de plantão de exemplo",
    -2,
  ],
  [
    "Setor Modelo",
    "Isolar na entrada quem vem transferido de outra unidade.",
    "Quem chega transferido entra em isolamento de contato até o resultado do exame.",
    "Comissão de Controle Modelo",
    -16,
  ],
  [
    "Núcleo Fictício",
    "Não faltar material nas salas.",
    "O Núcleo Fictício mantém 15 dias de estoque mínimo e avisa a Diretoria quando cair para 7.",
    "Reunião da Diretoria Modelo",
    -40,
  ],
];

function definicoes({ acesso }: Pedido): DefinicaoDeProcesso[] {
  return DEFINICOES.map(([setor, objetivo, trecho, reuniao, dias], i) => ({
    id: `definicao-${i + 1}`,
    id_reuniao: `reuniao-${i + 1}`,
    reuniao_titulo: reuniao,
    reuniao_data: dia(dias),
    setor_id: `setor-${SETORES.indexOf(setor) + 1}`,
    setor_nome: setor,
    trecho,
    objetivo,
    created_at: momento(dias),
    pode_retirar: acesso === "super_admin",
  }));
}

export const ROTAS_DE_REUNIOES: RotaFicticia[] = [
  { caminho: "/reunioes/calendario", responder: calendario },
  { caminho: "/participantes/facilitadores", responder: () => FACILITADORES },
  { caminho: "/participantes", responder: () => PARTICIPANTES_ATIVOS },
  { caminho: "/pendencias/painel", responder: painel },
  { caminho: "/definicoes-processo", responder: definicoes },
];
