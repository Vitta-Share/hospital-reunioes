/**
 * Os Dados mínimos do Encaminhar ao Núcleo (issue #2369, ADR 0125).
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

export const TITULO_DA_JANELA = "Completar para encaminhar";

export const FRASE_DA_JANELA =
  "Faltam dados para o Núcleo começar a apurar. Preencha o que o manifestante souber. Se ele não souber, marque Não informado pelo manifestante e escreva o motivo.";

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
  const busca = new URLSearchParams({ destino: "nucleo" });
  if (setor) busca.set("setor", setor);
  try {
    const res = await fetch(`/api/ouvidoria/manifestacoes/${manifestacaoId}/dados-minimos?${busca}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const corpo = await res.json();
    return Array.isArray(corpo.faltando) ? (corpo.faltando as CampoQueFalta[]) : null;
  } catch {
    return null;
  }
}
