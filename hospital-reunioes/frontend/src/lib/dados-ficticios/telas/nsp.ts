import type { Grupo } from "@/components/seguranca-do-paciente/AcaoDeHoje";
import type { CasoGrave } from "@/components/seguranca-do-paciente/CasosGraves";
import type { Caso } from "@/components/seguranca-do-paciente/NotificacoesDoNucleo";
import type { Setor } from "@/components/seguranca-do-paciente/RegistroRapido";

import type { RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/* Segurança do Paciente: a visão geral e as Notificações (issue #2485). */

const DO_NUCLEO = ["nucleo_nsp"] as const;

const SETORES: Setor[] = [
  { id: "nsp-setor-1", nome: "Setor Modelo" },
  { id: "nsp-setor-2", nome: "Ala Exemplo" },
  { id: "nsp-setor-3", nome: "Unidade Teste" },
];

const RELATOS = [
  "Paciente fictício quase caiu ao levantar do leito; a grade estava abaixada.",
  "Medicação de exemplo foi preparada com a dose trocada e corrigida antes da aplicação.",
  "Pulseira de identificação ilegível notada na troca de turno.",
  "Atraso na entrega de material estéril para o procedimento modelo.",
  "Equipamento de teste apresentou alarme sem causa aparente.",
  "Curativo trocado fora do horário previsto no plano fictício.",
];

const ESTADOS = ["recebida", "em_triagem", "classificada", "encaminhada", "recebida", "classificada"];
const ORIGENS = ["qr", "modulo", "endereco", "ouvidoria", "busca_ativa", "ronda"];

const NOTIFICACOES: Caso[] = RELATOS.map((relato, i) => ({
  id: `nsp-caso-${i + 1}`,
  protocolo: `NSP-2026-${String(100 + i).padStart(4, "0")}`,
  estado: ESTADOS[i],
  origem: ORIGENS[i],
  relato,
  leito_ou_atendimento: i % 2 === 0 ? `Leito ${10 + i}` : null,
  setor: SETORES[i % SETORES.length].nome,
  data_ocorrencia: dia(-i - 1),
  turno: ["manha", "tarde", "noite"][i % 3],
  chegou_ao_paciente: i % 2 === 0 ? "nao" : "sim",
  grave_ou_morte: i === 1,
  criado_em: momento(-i - 1),
  anonimo: i % 3 === 0,
  notificante: i % 3 === 0 ? null : { nome: "Pessoa Notificante Fictícia", contato: null },
  ...(ORIGENS[i] === "ouvidoria" ? { ouvidoria: { estado: "aguardando_area" } } : {}),
  anexos: [],
  encaminhamento_externo: null,
}));

const CASOS_GRAVES: CasoGrave[] = NOTIFICACOES.filter((c) => c.grave_ou_morte).map((c) => ({
  protocolo: c.protocolo,
  setor: c.setor,
  criado_em: c.criado_em,
}));

const ACAO_DE_HOJE: Grupo[] = [
  {
    chave: "triagens",
    titulo: "Triagens pendentes",
    link: "/seguranca-do-paciente/notificacoes/triagem",
    total: 2,
    itens: [
      { rotulo: "NSP-2026-0100, há 1 dia", link: "/seguranca-do-paciente/notificacoes", urgente: false },
      { rotulo: "NSP-2026-0104, há 5 dias", link: "/seguranca-do-paciente/notificacoes", urgente: true },
    ],
    ilegivel: false,
  },
  {
    chave: "prazos",
    titulo: "Prazos legais a vencer",
    link: "/seguranca-do-paciente/notificacoes",
    total: 1,
    itens: [{ rotulo: "NSP-2026-0101 vence amanhã", link: "/seguranca-do-paciente/notificacoes", urgente: true }],
    ilegivel: false,
  },
];

export const ROTAS_DO_NSP: RotaFicticia[] = [
  { caminho: "/nsp/inicio", acessos: DO_NUCLEO, responder: () => ({ casos_graves: CASOS_GRAVES }) },
  { caminho: "/nsp/acao-de-hoje", acessos: DO_NUCLEO, responder: () => ({ grupos: ACAO_DE_HOJE }) },
  { caminho: "/nsp/notificacoes", acessos: DO_NUCLEO, responder: () => ({ notificacoes: NOTIFICACOES }) },
  { caminho: "/nsp/meu-termo", responder: () => ({ pendente: false, documento_url: null }) },
  { caminho: "/nsp/publico/setores", responder: () => ({ setores: SETORES }) },
];
