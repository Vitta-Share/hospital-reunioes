import type { StatusManifestacao } from "./prazo";

/**
 * As etapas da manifestação na linha de etapas da página do caso (issue #2408,
 * `PLATAFORMA.md` 4.16), na ordem em que o caso anda.
 */
export const ETAPAS_DA_MANIFESTACAO = [
  "Recebida",
  "Em classificação",
  "Com a área",
  "Respondida",
  "Encerrada",
] as const;

/**
 * Onde o caso está na linha de etapas. O caso que espera o manifestante
 * parou com a área, então fica na etapa dela; o encerrado passou por todas.
 * Estado que a tela não conhece cai na primeira etapa.
 */
const POSICAO_DO_STATUS: Record<StatusManifestacao, number> = {
  novo: 0,
  em_classificacao: 1,
  aguardando_area: 2,
  aguardando_manifestante: 2,
  respondido: 3,
  encerrado: ETAPAS_DA_MANIFESTACAO.length,
};

export function posicaoDaManifestacao(status: StatusManifestacao): number {
  return POSICAO_DO_STATUS[status] ?? 0;
}
