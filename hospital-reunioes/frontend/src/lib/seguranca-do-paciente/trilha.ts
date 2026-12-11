/**
 * A trilha de notificação do QR (issue #2530, PRD #2475): os botões do dia a
 * dia e as perguntas de cada um, como o servidor manda em
 * `GET /api/nsp/publico/trilha`, lidos da tabela do Notivisa do backend. Aqui
 * ficam só as contas da tela, sem React.
 */

export interface OpcaoDaTrilha {
  texto: string;
  never_event: boolean;
  sublista: OpcaoDaTrilha[];
}

export interface PerguntaDaTrilha {
  pergunta: string;
  obrigatoria: boolean;
  opcoes: OpcaoDaTrilha[];
}

export interface BotaoDaTrilha {
  chave: string;
  rotulo: string;
  /** O setor que responde, quando o botão não tem tipo no Notivisa (medicamento, infecção, transfusão). */
  destino: string | null;
  perguntas: PerguntaDaTrilha[];
}

export interface Trilha {
  nao_sei: string;
  limite_do_relato: number;
  botoes: BotaoDaTrilha[];
}

/** A resposta de cada pergunta: o caminho da opção da pergunta até a da sublista. */
export type Respostas = Record<string, string[]>;

export function ehTrilha(corpo: unknown): corpo is Trilha {
  const t = corpo as Trilha | null;
  return !!t && typeof t.nao_sei === "string" && typeof t.limite_do_relato === "number" && Array.isArray(t.botoes);
}

/** Toda pergunta obrigatória do botão tem resposta ("Não sei" conta). */
export function perguntasRespondidas(botao: BotaoDaTrilha | null, respostas: Respostas): boolean {
  if (!botao) return false;
  return botao.perguntas.every((p) => !p.obrigatoria || (respostas[p.pergunta]?.length ?? 0) > 0);
}

/** Alguma opção marcada, em qualquer nível do caminho, é evento que nunca deveria ocorrer. */
export function marcouNeverEvent(botao: BotaoDaTrilha | null, respostas: Respostas): boolean {
  if (!botao) return false;
  return botao.perguntas.some((p) => {
    let nivel = p.opcoes;
    for (const texto of respostas[p.pergunta] ?? []) {
      const opcao = nivel.find((o) => o.texto === texto);
      if (!opcao) return false;
      if (opcao.never_event) return true;
      nivel = opcao.sublista;
    }
    return false;
  });
}

/** O plantão da hora: manhã das 7h às 13h, tarde das 13h às 19h e noite das 19h às 7h. */
export function turnoDaHora(hora: number): "manha" | "tarde" | "noite" {
  if (hora >= 7 && hora < 13) return "manha";
  if (hora >= 13 && hora < 19) return "tarde";
  return "noite";
}
