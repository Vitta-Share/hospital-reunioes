/**
 * A trilha do QR para os testes (issue #2530): um recorte do que
 * `GET /api/nsp/publico/trilha` manda, com o texto do Notivisa, e o caminho de
 * quem passa pela primeira tela.
 */
import { fireEvent, screen, within } from "@testing-library/react";

import type { Trilha } from "@/lib/seguranca-do-paciente/trilha";

export const URL_DA_TRILHA = "/api/nsp/publico/trilha";

export const TRILHA_DE_TESTE: Trilha = {
  nao_sei: "Não sei",
  limite_do_relato: 2000,
  botoes: [
    {
      chave: "queda",
      rotulo: "Queda",
      destino: null,
      perguntas: [
        {
          pergunta: "Tipo de queda",
          obrigatoria: true,
          opcoes: ["Desmaio", "Escorregar", "Perda do equilíbrio", "Tropeçar"].map((texto) => ({
            texto,
            never_event: false,
            sublista: [],
          })),
        },
        {
          pergunta: "Queda envolvendo / local do incidente",
          obrigatoria: true,
          opcoes: ["Banheiro", "Cama / leito", "Corredor"].map((texto) => ({ texto, never_event: false, sublista: [] })),
        },
        {
          pergunta: "Problema ocorrido",
          obrigatoria: false,
          opcoes: [
            {
              texto:
                "Óbito associado à queda do paciente durante prestação de cuidados / atendimento (Never event)",
              never_event: true,
              sublista: [],
            },
          ],
        },
      ],
    },
    {
      chave: "acidente",
      rotulo: "Choque, queimadura ou corte",
      destino: null,
      perguntas: [
        {
          pergunta: "Qual foi o mecanismo do acidente?",
          obrigatoria: true,
          opcoes: [
            {
              texto: "Mecanismo de lesão por eletricidade",
              never_event: false,
              sublista: [
                {
                  texto: "Óbito ou lesão grave de paciente associados a choque elétrico (Never event)",
                  never_event: true,
                  sublista: [],
                },
              ],
            },
            { texto: "Lesão de pele associada a adesivos", never_event: false, sublista: [] },
          ],
        },
      ],
    },
    { chave: "medicamento", rotulo: "Medicamento", destino: "Farmácia", perguntas: [] },
  ],
};

/** A resposta do servidor para a trilha, ou null quando a URL é outra. */
export function respostaDaTrilha(url: string): Response | null {
  if (url !== URL_DA_TRILHA) return null;
  return { ok: true, status: 200, json: async () => TRILHA_DE_TESTE } as Response;
}

export function escolherNaTrilha(grupo: string | RegExp, opcao: string | RegExp) {
  fireEvent.click(within(screen.getByRole("group", { name: grupo })).getByRole("button", { name: opcao }));
}

/** A primeira tela da trilha: o botão Queda e as duas perguntas obrigatórias. */
export async function passarPelaTrilha() {
  await screen.findByRole("group", { name: "O que mais parece com o que aconteceu?" });
  escolherNaTrilha("O que mais parece com o que aconteceu?", "Queda");
  escolherNaTrilha("Tipo de queda", "Escorregar");
  escolherNaTrilha("Queda envolvendo / local do incidente", "Banheiro");
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
}

/** O paciente da tela do relato: "não envolveu paciente". */
export function semPacienteEnvolvido() {
  escolherNaTrilha("O incidente envolveu um paciente?", "Não");
}
