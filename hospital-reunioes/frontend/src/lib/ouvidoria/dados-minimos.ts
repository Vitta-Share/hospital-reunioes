/**
 * Os Dados mínimos do Encaminhar ao Núcleo e ao Canal de Conduta (issues
 * #2369 e #2371, ADR 0125).
 *
 * Quem decide o que falta é o servidor (`ouvidoria_dados_minimos`): a tela
 * pergunta pela rota de conferência e mostra só os campos que voltaram, com o
 * rótulo e a dica que vêm de lá.
 */

export interface CampoQueFalta {
  campo: "paciente" | "profissional" | "data" | "setor" | "fato";
  rotulo: string;
  dica: string;
}

export interface PacienteCompletado {
  nome?: string;
  nascimento?: string;
  atendimento?: string;
}

export interface DadosMinimos {
  completados: {
    paciente?: PacienteCompletado;
    profissional?: string;
    data?: string;
    setor?: string;
    fato?: string;
  };
  nao_informados: Partial<Record<CampoQueFalta["campo"], string>>;
}

export type Destino = "nucleo" | "canal";

export const TITULO_DA_JANELA = "Completar para encaminhar";

/** A frase do topo da janela, com quem vai apurar. */
export function fraseDaJanela(destinos: Destino[] = ["nucleo"]): string {
  const nucleo = destinos.includes("nucleo");
  const canal = destinos.includes("canal");
  const quem =
    nucleo && canal ? "o Núcleo e o Comitê de Conduta" : canal ? "o Comitê de Conduta" : "o Núcleo";
  return `Faltam dados para ${quem} começar a apurar. Preencha o que o manifestante souber. Se ele não souber, marque Não informado pelo manifestante e escreva o motivo.`;
}

export const FRASE_DA_JANELA = fraseDaJanela(["nucleo"]);

/** A pergunta do aceite de contato (ADR 0125, decisão 7). */
export const PERGUNTA_DE_CONTATO =
  "O manifestante aceita ser procurado pelo Comitê de Conduta para contar o que aconteceu?";

export interface Encaminhamento {
  faltando: CampoQueFalta[];
  /** A janela pergunta o aceite: só com o Canal, e só com identificação e contato. */
  perguntaContato: boolean;
}

/**
 * O que falta para encaminhar aos destinos, os campos comuns uma vez, e se a
 * janela pergunta o aceite de contato. Devolve null quando a conferência não
 * respondeu: aí o envio segue, e a recusa, se houver, vem do servidor.
 */
export async function conferirEncaminhamento(
  manifestacaoId: string,
  token: string,
  { setor, destinos = ["nucleo"] }: { setor?: string; destinos?: Destino[] } = {}
): Promise<Encaminhamento | null> {
  const busca = new URLSearchParams();
  for (const destino of destinos) busca.append("destino", destino);
  if (setor) busca.set("setor", setor);
  try {
    const res = await fetch(`/api/ouvidoria/manifestacoes/${manifestacaoId}/dados-minimos?${busca}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const corpo = await res.json();
    if (!Array.isArray(corpo.faltando)) return null;
    return { faltando: corpo.faltando as CampoQueFalta[], perguntaContato: corpo.pergunta_contato === true };
  } catch {
    return null;
  }
}

export const NAO_INFORMADO = "Não informado pelo manifestante";

/**
 * O que falta para encaminhar ao Núcleo. `setor` é a área escolhida na
 * validação, que ainda não foi gravada. Devolve null quando a conferência não
 * respondeu: aí o envio segue, e a recusa, se houver, vem do servidor.
 */
export async function conferirDadosMinimos(
  manifestacaoId: string,
  token: string,
  setor?: string
): Promise<CampoQueFalta[] | null> {
  const conferido = await conferirEncaminhamento(manifestacaoId, token, { setor });
  return conferido ? conferido.faltando : null;
}
