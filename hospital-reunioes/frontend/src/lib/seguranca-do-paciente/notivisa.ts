/** A fila "A notificar na Anvisa" e a Ficha do Notivisa (issue #2535). */

export const ORIENTACAO_DA_FILA_DO_NOTIVISA =
  "Os casos a notificar no Notivisa, do prazo legal mais perto ao mais longe. Abra o caso para preencher o formulário.";

export const ORIENTACAO_DA_FICHA_DO_NOTIVISA =
  "Preencha o Notivisa seção por seção, na mesma ordem, copiando cada resposta. No fim, cole aqui o número que o Notivisa deu.";

export interface ItemDaFilaDoNotivisa {
  id: string;
  protocolo: string;
  prazo_legal: string;
  faixa: string | null;
  tipo: string | null;
  /** O caso da faixa A que voltou com as seções 5 a 10 da investigação (issue #2537). */
  complemento?: boolean;
}

export interface CampoDaFicha {
  rotulo: string;
  pergunta: string;
  resposta: string | null;
  opcoes: string[];
  obrigatorio: boolean;
  /** Quem deve trazer a resposta que falta; nulo quando não falta nada. */
  quem_traz: string | null;
  grupo?: string;
  orientacao?: string;
}

export interface SecaoDaFicha {
  numero: number;
  titulo: string;
  campos: CampoDaFicha[];
}

export interface FichaDoNotivisa {
  caso: {
    id: string;
    protocolo: string;
    prazo_legal: string;
    estado: string;
    numero_notivisa: string | null;
    faixa: string | null;
    /** Já notificado, espera o complemento das seções 5 a 10 (issue #2537). */
    complemento_pendente?: boolean;
  };
  secoes: SecaoDaFicha[];
}
