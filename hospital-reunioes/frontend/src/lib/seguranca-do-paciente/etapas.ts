/**
 * A linha de etapas do caso do Núcleo na página do caso (issue #2408,
 * `PLATAFORMA.md` 4.16). O caso anda de Recebida a Classificada e termina por
 * um de três caminhos: encaminhado, fora de escopo ou na análise agregada do
 * mês. A última etapa diz o caminho do caso; antes dele, "Encaminhada".
 */
export interface LinhaDoCaso {
  rotulos: string[];
  /** A posição da etapa atual; igual ao tamanho é o caso que passou por todas. */
  atual: number;
}

const ANTES_DO_FIM = ["Recebida", "Em triagem", "Classificada"];

const FIM: Record<string, { rotulo: string; concluido: boolean }> = {
  encaminhada: { rotulo: "Encaminhada", concluido: true },
  fora_de_escopo: { rotulo: "Fora de escopo", concluido: true },
  // Parado, à espera da análise do mês: é a etapa em que o caso está.
  em_analise_agregada: { rotulo: "Análise agregada", concluido: false },
};

const POSICAO: Record<string, number> = { recebida: 0, em_triagem: 1, classificada: 2 };

export function linhaDoCasoDoNucleo(estado: string): LinhaDoCaso {
  const fim = FIM[estado];
  const rotulos = [...ANTES_DO_FIM, fim?.rotulo ?? "Encaminhada"];
  if (fim) return { rotulos, atual: fim.concluido ? rotulos.length : rotulos.length - 1 };
  return { rotulos, atual: POSICAO[estado] ?? 0 };
}
