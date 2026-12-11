import { PESSOAS, type Acesso } from "./acessos";
import { ROTAS_DAS_TELAS } from "./telas";

/*
 * O que a API responderia, com dados inventados (issue #2485). Cada rota da
 * tabela devolve um valor tipado pelo tipo que o front já usa para a
 * resposta: dado fora do formato quebra o `tsc`.
 */

export type Pedido = {
  metodo: string;
  /** O caminho sem o prefixo `/api`, sem a query: `/participantes/me`. */
  caminho: string;
  busca: URLSearchParams;
  acesso: Acesso;
};

export type Resposta = { status: number; corpo: unknown; semDado?: boolean };

/**
 * Uma rota fictícia. `caminho` casa o caminho inteiro (texto) ou por regex.
 * `acessos` limita quem recebe o dado; os outros levam 403, como no servidor.
 * `responder` devolve o corpo (status 200) ou uma Resposta inteira.
 */
export type RotaFicticia = {
  caminho: string | RegExp;
  acessos?: readonly Acesso[];
  responder: (pedido: Pedido) => unknown;
};

export const MENSAGEM_DE_GRAVACAO =
  "Modo de dados fictícios: nada é gravado. Desligue NEXT_PUBLIC_DADOS_FICTICIOS para gravar de verdade.";

const ROTAS: RotaFicticia[] = [
  { caminho: "/participantes/me", responder: ({ acesso }) => PESSOAS[acesso].participante },
  ...ROTAS_DAS_TELAS,
];

function casa(rota: RotaFicticia, caminho: string): boolean {
  return typeof rota.caminho === "string" ? rota.caminho === caminho : rota.caminho.test(caminho);
}

function ehResposta(valor: unknown): valor is Resposta {
  return (
    typeof valor === "object" &&
    valor !== null &&
    "status" in valor &&
    "corpo" in valor &&
    Object.keys(valor).length === 2
  );
}

export function responderFicticio(pedido: Pedido): Resposta {
  const metodo = pedido.metodo.toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(metodo)) {
    return { status: 405, corpo: { detail: MENSAGEM_DE_GRAVACAO } };
  }
  const rota = ROTAS.find((r) => casa(r, pedido.caminho));
  if (!rota) {
    return {
      status: 404,
      semDado: true,
      corpo: {
        detail: `Sem dado fictício para GET ${pedido.caminho}. Acrescente em src/lib/dados-ficticios/telas/.`,
      },
    };
  }
  if (rota.acessos && !rota.acessos.includes(pedido.acesso)) {
    return { status: 403, corpo: { detail: "Este acesso não abre esta tela (dados fictícios)." } };
  }
  const valor = rota.responder(pedido);
  return ehResposta(valor) ? valor : { status: 200, corpo: valor };
}
