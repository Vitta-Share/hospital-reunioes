import type { EstadoVersaoPop } from "@/types";

/** As etapas da Versão, na ordem do caminho até publicar. */
export const ESTADOS: EstadoVersaoPop[] = [
  "A_ELABORAR",
  "EM_ELABORACAO",
  "EM_REVISAO",
  "EM_VALIDACAO",
  "EM_ASSINATURA",
  "PUBLICADO",
];

// O documento preliminar em PDF existe da Revisão em diante (issue #86) — o
// backend guarda os estados/escopo; aqui só decidimos exibir os botões.
export const ESTADOS_COM_DOCUMENTO: EstadoVersaoPop[] = ["EM_REVISAO", "EM_VALIDACAO", "EM_ASSINATURA", "PUBLICADO"];

// Os papéis do fluxo só mudam antes da assinatura (ADR 0015): a partir de
// Em Assinatura o botão some; o backend trava (400) de qualquer forma.
export const ESTADOS_PAPEIS_EDITAVEIS: EstadoVersaoPop[] = ["A_ELABORAR", "EM_ELABORACAO", "EM_REVISAO", "EM_VALIDACAO"];

// Excluir POP (issue #185): só o Superadmin POPs, só antes da assinatura.
// A partir de Em Assinatura o botão some; o backend trava (409) de toda forma.
export const ESTADOS_EXCLUIVEIS: EstadoVersaoPop[] = ["A_ELABORAR", "EM_ELABORACAO", "EM_REVISAO", "EM_VALIDACAO"];
