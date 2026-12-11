/**
 * As três frases do propósito do hospital (`NUCLEO.md` 7.1, aprovado pelo
 * diretor em 28/11/2026). A grafia é a única exceção à caixa alta: maiúscula
 * inicial, minúsculas e ponto final.
 */
export type FraseDoProposito = "Cuidar bem." | "Agir certo." | "Crescer juntos.";

/**
 * A frase de cada módulo, fixa por assunto e nunca sorteada (`NUCLEO.md` 7.1):
 * cuidado com o paciente é "Cuidar bem."; conduta, contas e permissões são
 * "Agir certo."; ritos, reuniões, pendências e a entrada são "Crescer
 * juntos.". Módulo novo entra aqui com a frase do seu assunto.
 */
export const PROPOSITO_DO_MODULO = {
  inicio: "Crescer juntos.",
  reunioes: "Crescer juntos.",
  // Os combinados de como o trabalho deve ser feito (issue #2413).
  "definicoes-de-processo": "Agir certo.",
  pendencias: "Crescer juntos.",
  // Pendências e Rotinas na seção Meu trabalho (issue #2406): é o que cada
  // pessoa faz com o próprio prazo, e as capturas do diretor dizem "Agir certo.".
  "meu-trabalho": "Agir certo.",
  ouvidoria: "Cuidar bem.",
  "seguranca-do-paciente": "Cuidar bem.",
  pops: "Cuidar bem.",
  "comite-de-conduta": "Agir certo.",
  "contas-medicas": "Agir certo.",
  admin: "Agir certo.",
  // A Tecnologia e a Central de Comando (issue #2414): o mapa de `hsm.js` do
  // site do diretor dá "Crescer juntos." aos dois.
  tecnologia: "Crescer juntos.",
  "central-de-comando": "Crescer juntos.",
} as const satisfies Record<string, FraseDoProposito>;

/** Um módulo que tem faixa do topo. */
export type ModuloDaFaixa = keyof typeof PROPOSITO_DO_MODULO;
