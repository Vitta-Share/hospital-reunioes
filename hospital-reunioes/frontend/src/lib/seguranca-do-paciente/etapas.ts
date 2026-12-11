/**
 * A linha de etapas do caso do Núcleo no cartão do caso (issue #2408,
 * `PLATAFORMA.md` 4.16), como no site de referência: Recebida, Triagem,
 * Investigação, Plano de ação e Encerrada. O caso recebido espera a triagem,
 * o classificado está na investigação, e o encaminhado ou fora de escopo
 * passou por todas.
 */
export interface LinhaDoCaso {
  rotulos: string[];
  /** A posição da etapa atual; igual ao tamanho é o caso que passou por todas. */
  atual: number;
}

export const ETAPAS_DO_CASO_DO_NUCLEO = ["Recebida", "Triagem", "Investigação", "Plano de ação", "Encerrada"];

const POSICAO: Record<string, number> = {
  recebida: 1,
  em_triagem: 1,
  classificada: 2,
  // Parado, à espera da análise agregada do mês: a investigação é a do mês.
  em_analise_agregada: 2,
  encaminhada: ETAPAS_DO_CASO_DO_NUCLEO.length,
  fora_de_escopo: ETAPAS_DO_CASO_DO_NUCLEO.length,
};

export function linhaDoCasoDoNucleo(estado: string): LinhaDoCaso {
  return { rotulos: [...ETAPAS_DO_CASO_DO_NUCLEO], atual: POSICAO[estado] ?? 1 };
}

/** O caso que ainda espera a triagem: o cartão oferece Triar este caso. */
export function esperaATriagem(estado: string): boolean {
  return estado === "recebida" || estado === "em_triagem";
}
