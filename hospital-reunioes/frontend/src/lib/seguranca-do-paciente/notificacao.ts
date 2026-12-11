/**
 * A Notificação de incidente (issue #1987, PRD #1979): os tipos, os textos das
 * opções e a montagem do envio, sem React, para a tela e o teste lerem igual.
 */

import { perguntasRespondidas, type BotaoDaTrilha, type Respostas } from "@/lib/seguranca-do-paciente/trilha";

/** Por onde a pessoa chegou ao formulário. Quem notifica não escolhe. */
export type Porta = "qr" | "endereco" | "modulo";

export type Turno = "manha" | "tarde" | "noite";
export type ChegouAoPaciente = "nao" | "sem_dano" | "com_dano" | "nao_sei";
export type SimNaoNaoSei = "sim" | "nao" | "nao_sei";

export const TURNOS: { valor: Turno; rotulo: string }[] = [
  { valor: "manha", rotulo: "Manhã" },
  { valor: "tarde", rotulo: "Tarde" },
  { valor: "noite", rotulo: "Noite" },
];

/** O plantão do caso: os do formulário e a madrugada, que só a Ouvidoria
 * traz (issue #2531). */
export function rotuloDoTurno(turno: string | null | undefined): string | undefined {
  if (turno === "madrugada") return "Madrugada";
  return TURNOS.find((t) => t.valor === turno)?.rotulo;
}

export const CHEGOU_AO_PACIENTE: { valor: ChegouAoPaciente; rotulo: string }[] = [
  { valor: "nao", rotulo: "Não chegou" },
  { valor: "sem_dano", rotulo: "Chegou, sem dano" },
  { valor: "com_dano", rotulo: "Chegou, com dano" },
  { valor: "nao_sei", rotulo: "Não sei" },
];

export const PERCEBIDO: { valor: SimNaoNaoSei; rotulo: string }[] = [
  { valor: "sim", rotulo: "Sim" },
  { valor: "nao", rotulo: "Não" },
  { valor: "nao_sei", rotulo: "Não sei" },
];

/** As telas do formulário. A trilha do QR (issue #2530) abre pelos botões;
 * o botão do módulo segue nas quatro telas de antes. */
export type ChaveDaTela = "trilha" | "relato" | "onde" | "chegou" | "identificacao";

export function telasDaPorta(porta: Porta): ChaveDaTela[] {
  const telas: ChaveDaTela[] = ["relato", "onde", "chegou", "identificacao"];
  return porta === "modulo" ? telas : ["trilha", ...telas];
}

export const TITULOS_DAS_TELAS: Record<ChaveDaTela, string> = {
  trilha: "O que aconteceu",
  relato: "Conte o que aconteceu",
  onde: "Onde e quando",
  chegou: "O paciente foi atingido",
  identificacao: "Identificação",
};

/** A linha de orientação no topo de cada tela (seção 17 da especificação). */
export const ORIENTACOES: Record<ChaveDaTela, string> = {
  trilha: "Toque no que mais parece com o que aconteceu. Se não souber, toque em Não sei.",
  relato: "Conte com as suas palavras. Você não precisa classificar nada.",
  onde: "Ajude o Núcleo a localizar o incidente.",
  chegou: "Diga até onde o incidente chegou.",
  identificacao: "Escolha se o Núcleo pode saber quem notificou.",
};

export const SEM_PUNICAO = "Notificar não gera punição.";
export const AVISO_DO_PACIENTE =
  "Não escreva o nome do paciente. Se precisar, informe o leito ou o número do atendimento.";
/** Na trilha, o paciente tem campo próprio, fora do relato (issue #2530). */
export const AVISO_DO_PACIENTE_NA_TRILHA =
  "Não escreva o nome do paciente no relato. Ele vai no campo próprio, logo abaixo.";
export const AVISO_DO_NEVER_EVENT =
  "Você marcou um evento que nunca deveria ocorrer (never event). O Núcleo tem 72 horas para notificar, então envie agora.";
export const QUEM_VE_O_NOME = "Seu nome aparece só para a Presidência do Núcleo e o Diretor Executivo.";

export interface FormularioDeNotificacao {
  relato: string;
  leito: string;
  setorId: string;
  data: string;
  turno: Turno | null;
  hora: string;
  chegou: ChegouAoPaciente | null;
  grave: boolean | null;
  percebido: SimNaoNaoSei | null;
  anonimo: boolean;
  nome: string;
  contato: string;
  /** Só na trilha do QR (issue #2530). */
  botao: string | null;
  respostas: Respostas;
  envolveuPaciente: boolean | null;
  pacienteNome: string;
  pacienteLeito: string;
  pacienteAtendimento: string;
  feitoNaHora: string;
}

/** A gravidade só se pergunta quando houve dano ou a pessoa não sabe. */
export function perguntaAGravidade(chegou: ChegouAoPaciente | null): boolean {
  return chegou === "com_dano" || chegou === "nao_sei";
}

/** O paciente da trilha: "não envolveu", ou pelo menos um entre nome, leito e atendimento. */
export function pacienteInformado(form: FormularioDeNotificacao): boolean {
  if (form.envolveuPaciente === false) return true;
  if (form.envolveuPaciente !== true) return false;
  return [form.pacienteNome, form.pacienteLeito, form.pacienteAtendimento].some((v) => v.trim() !== "");
}

/** A tela tem o que precisa para seguir? Na trilha, o botão escolhido diz
 * quais perguntas são obrigatórias. */
export function telaCompleta(
  tela: ChaveDaTela,
  form: FormularioDeNotificacao,
  porta: Porta,
  botao: BotaoDaTrilha | null = null
): boolean {
  const naTrilha = porta !== "modulo";
  if (tela === "trilha") return perguntasRespondidas(botao, form.respostas);
  if (tela === "relato") return form.relato.trim() !== "" && (!naTrilha || pacienteInformado(form));
  if (tela === "onde") return form.setorId !== "" && form.data !== "" && form.turno !== null;
  if (tela === "chegou") return form.chegou !== null && (!perguntaAGravidade(form.chegou) || form.grave !== null);
  if (form.anonimo || porta === "modulo") return true;
  return form.nome.trim() !== "" && form.contato.trim() !== "";
}

/** O corpo do envio. A porta do módulo não manda nome nem contato: quem
 * identifica é a sessão. */
export function montarEnvio(form: FormularioDeNotificacao, porta: Porta): Record<string, unknown> {
  const envio: Record<string, unknown> = {
    relato: form.relato.trim(),
    leito_ou_atendimento: form.leito.trim() || null,
    setor_id: form.setorId,
    data_ocorrencia: form.data,
    turno: form.turno,
    hora_aproximada: form.hora || null,
    chegou_ao_paciente: form.chegou,
    grave_ou_morte: perguntaAGravidade(form.chegou) ? form.grave : null,
    percebido_ou_reclamacao: form.percebido,
    anonimo: form.anonimo,
  };
  if (porta !== "modulo") {
    // A trilha do QR: o paciente vai ao campo próprio, e o tipo do Notivisa
    // sai do botão e das respostas no servidor (issue #2530).
    envio.leito_ou_atendimento = null;
    envio.botao = form.botao;
    envio.respostas = form.respostas;
    envio.envolveu_paciente = form.envolveuPaciente;
    envio.paciente = form.envolveuPaciente
      ? {
          nome: form.pacienteNome.trim() || null,
          leito: form.pacienteLeito.trim() || null,
          atendimento: form.pacienteAtendimento.trim() || null,
        }
      : null;
    envio.feito_na_hora = form.feitoNaHora.trim() || null;
    envio.origem = porta;
    if (!form.anonimo) {
      envio.nome = form.nome.trim();
      envio.contato = form.contato.trim();
    }
  }
  return envio;
}

/** De onde o Núcleo achou o incidente, no registro rápido (issue #1998). */
export type OrigemDoRegistroRapido = "busca_ativa" | "ronda" | "reuniao_rapida" | "auditoria" | "outra";

export const ORIGENS_DO_REGISTRO_RAPIDO: { valor: OrigemDoRegistroRapido; rotulo: string }[] = [
  { valor: "busca_ativa", rotulo: "Busca ativa" },
  { valor: "ronda", rotulo: "Ronda" },
  { valor: "reuniao_rapida", rotulo: "Reunião rápida" },
  { valor: "auditoria", rotulo: "Auditoria" },
  { valor: "outra", rotulo: "Outra" },
];
