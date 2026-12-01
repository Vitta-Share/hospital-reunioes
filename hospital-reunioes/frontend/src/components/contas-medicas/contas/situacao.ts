import type { SituacaoDaConta } from "@/lib/contas-medicas/envio";

/**
 * O tom da etiqueta de situação (issue #1951): livre neutro, em análise azul,
 * concluída verde, com pendência âmbar. Vermelho só no Erro. Na conta que
 * ainda não ficou pronta, o cartão do envio segue como era: esperando em
 * neutro e Processando em azul.
 */
export type Tom = "neutro" | "azul" | "verde" | "ambar" | "vermelho";

const TOM_DA_SITUACAO: Record<SituacaoDaConta, Tom> = {
  AGUARDANDO_ARQUIVO: "neutro",
  NA_FILA: "neutro",
  PROCESSANDO: "azul",
  A_FAZER: "neutro",
  EM_CORRECAO: "azul",
  RETORNO: "azul",
  CONCLUIDA: "verde",
  CONCLUIDA_COM_PENDENCIA: "ambar",
  ERRO: "vermelho",
};

export const COR_DO_TOM: Record<Tom, string> = {
  neutro: "bg-slate-100 text-slate-600",
  azul: "bg-andamento-fundo text-andamento-texto",
  verde: "bg-sucesso-fundo text-sucesso-texto",
  ambar: "bg-aviso-fundo text-aviso-texto",
  vermelho: "bg-erro-fundo text-erro-texto",
};

export function tomDaSituacao(situacao: SituacaoDaConta): Tom {
  return TOM_DA_SITUACAO[situacao] ?? "neutro";
}
