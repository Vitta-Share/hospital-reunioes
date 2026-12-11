/**
 * @vitest-environment jsdom
 */

/**
 * O caso do Núcleo no visual novo (issue #2408, PRD #2342), igual ao site de
 * referência: a volta fora do cartão; no cartão, a marca da faixa, o selo da
 * situação, a origem, o "Grave ou houve morte", a ação de triar, o título
 * "protocolo · tipo do incidente", o detalhe e as etapas; embaixo, duas
 * colunas, "O que aconteceu" e, na lateral, "Prazos" e "Notificação
 * externa". Com a chave desligada, a tela de hoje.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CasoDoNucleo } from "./CasoDoNucleo";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const sessao: { participante: { recursos_nsp: string[] } | null } = { participante: null };
vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({ participante: sessao.participante, loading: false }),
}));

const CASO = {
  id: "n18",
  protocolo: "NSP-2026-0418",
  estado: "em_triagem",
  origem: "modulo",
  relato: "Paciente recebeu dose de heparina dez vezes maior que a prescrita.",
  justificativa_tecnica: null,
  leito_ou_atendimento: "UTI adulto, leito 7",
  setor: "UTI adulto",
  data_ocorrencia: "2026-11-28",
  turno: "noite",
  chegou_ao_paciente: "obito",
  grave_ou_morte: true,
  criado_em: "2026-11-29T10:00:00+00:00",
  notificante: { nome: "Ana", contato: "ana@hsm.test" },
  anonimo: false,
  anexos: [],
  prazos: [
    {
      marco: "notificacao_externa",
      rotulo: "Notificação à vigilância sanitária",
      tipo: "legal",
      valor: 72,
      unidade: "horas_corridas",
      vence_em: "2099-12-01T19:00:00+00:00",
    },
  ],
  notificacao_externa: { sistema: "vigimed", rotulo: "VigiMed", prazo_legal: "2099-12-01T19:00:00+00:00", estado: "pendente" },
  nivel_do_prazo: 3,
  rotulo_do_selo: "Aguarda triagem",
  faixa: null,
  faixa_sugerida: "A",
  categoria: "Erro de medicação",
  linha_do_tempo: [
    { marco: "registrada", em: "2026-11-29T10:00:00+00:00", origem: "modulo" },
    { marco: "sugestao", em: "2026-11-29T10:01:00+00:00", faixa: "A" },
  ],
};

let corpo: Record<string, unknown> = CASO;

beforeEach(() => {
  sessao.participante = { recursos_nsp: ["casos", "triagem"] };
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => corpo }) as Response));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function montar(caso: Record<string, unknown>, visualNovo = true) {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", visualNovo ? "1" : "0");
  corpo = caso;
  render(<CasoDoNucleo id={String(caso.id)} voltar={{ href: "/seguranca-do-paciente/notificacoes", texto: "Voltar às Notificações" }} />);
  await screen.findByText(/heparina dez vezes maior/);
}

function cartao(): HTMLElement {
  return document.querySelector("[data-cartao-do-caso]") as HTMLElement;
}

describe("o cartão do caso do Núcleo (issue #2408)", () => {
  it("o título é protocolo · tipo do incidente, com a volta fora do cartão", async () => {
    await montar(CASO);

    expect(within(cartao()).getByRole("heading", { level: 1, name: "NSP-2026-0418 · Erro de medicação" })).not.toBeNull();
    const volta = screen.getByRole("link", { name: /Voltar às Notificações/ });
    expect(cartao().contains(volta)).toBe(false);
    expect(document.querySelector("[data-faixa-do-caso]")).toBeNull();
  });

  it("na linha de cima, a marca da faixa, o selo, a origem e Grave ou houve morte", async () => {
    await montar(CASO);

    const marca = within(cartao()).getByRole("img", { name: "Gravidade A" });
    expect(marca.getAttribute("data-letra")).toBe("A");
    const selo = cartao().querySelector("[data-nivel]") as HTMLElement;
    expect(selo.getAttribute("data-nivel")).toBe("3");
    expect(selo.textContent).toBe("Aguarda triagem");
    expect(within(cartao()).getByText("Pelo módulo")).not.toBeNull();
    const grave = within(cartao()).getByText("Grave ou houve morte").closest("[data-tom]") as HTMLElement;
    expect(grave.getAttribute("data-tom")).toBe("critico");
  });

  it("antes da triagem, o detalhe diz a faixa sugerida aguardando confirmação", async () => {
    await montar(CASO);

    expect(within(cartao()).getByText(/UTI adulto, leito 7 · registrado .* · faixa sugerida A, aguardando confirmação/)).not.toBeNull();
  });

  it("depois da triagem, a faixa confirmada com o nome dela", async () => {
    await montar({ ...CASO, estado: "classificada", faixa: "B", nivel_do_prazo: 2, rotulo_do_selo: "Vence 01/12" });

    expect(within(cartao()).getByRole("img", { name: "Gravidade B" })).not.toBeNull();
    expect(within(cartao()).getByText(/faixa B, dano grave/)).not.toBeNull();
  });

  it("quem pode triar vê Triar este caso, cheio, só na triagem", async () => {
    await montar(CASO);

    const triar = within(cartao()).getByRole("link", { name: "Triar este caso" });
    expect(triar.getAttribute("href")).toBe("/seguranca-do-paciente/notificacoes/n18/triagem");
    expect(triar.getAttribute("data-variante")).toBe("cheio");
  });

  it("quem não tria não vê o botão de triar", async () => {
    sessao.participante = { recursos_nsp: ["casos_graves"] };
    await montar(CASO);

    expect(screen.queryByRole("link", { name: "Triar este caso" })).toBeNull();
  });

  it("fora da triagem, não há Triar este caso", async () => {
    await montar({ ...CASO, estado: "classificada", faixa: "A" });

    expect(screen.queryByRole("link", { name: "Triar este caso" })).toBeNull();
  });

  it("as etapas Recebida, Triagem, Investigação, Plano de ação e Encerrada", async () => {
    await montar(CASO);

    const etapas = Array.from(cartao().querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(etapas.map((e) => e.dataset.etapa)).toEqual(["feita", "atual", "pendente", "pendente", "pendente"]);
    expect(etapas[1].textContent).toContain("Triagem");
  });
});

describe("as duas colunas do caso do Núcleo (issue #2408)", () => {
  it("O que aconteceu na coluna principal, com o relato, Onde, o paciente e a linha do tempo", async () => {
    await montar(CASO);

    const principal = document.querySelector("[data-coluna-principal]") as HTMLElement;
    const bloco = within(principal).getByRole("region", { name: "O que aconteceu" });
    expect(within(bloco).getByText(/heparina dez vezes maior/)).not.toBeNull();
    const rotulos = Array.from(bloco.querySelectorAll("[data-pares-de-dados] dt")).map((d) => d.textContent);
    expect(rotulos).toEqual(["Onde", "O paciente foi atingido?", "Quem notificou"]);
    const linha = within(bloco).getByRole("list", { name: "Linha do tempo" });
    expect(within(linha).getByText("Notificação registrada")).not.toBeNull();
    expect(within(linha).getByText("Agente sugeriu a faixa A")).not.toBeNull();
    expect(within(linha).getByText("Aguardando a triagem")).not.toBeNull();
  });

  it("na lateral, Prazos com a regra e o selo, e a Notificação externa", async () => {
    await montar(CASO);

    const lateral = document.querySelector("[data-coluna-lateral]") as HTMLElement;
    const prazos = within(lateral).getByRole("region", { name: "Prazos" });
    expect(within(prazos).getByText("Notificação à vigilância sanitária")).not.toBeNull();
    expect(within(prazos).getByText(/72 horas corridas/)).not.toBeNull();
    expect(prazos.querySelector("[data-nivel]")).not.toBeNull();
    expect(within(prazos).getByText("Prazo legal não pausa e não muda pela tela.")).not.toBeNull();
    const externa = within(lateral).getByRole("region", { name: "Notificação externa" });
    expect(within(externa).getByText(/Destino: VigiMed/)).not.toBeNull();
  });

  it("não há quadro O que fazer agora no caso do Núcleo", async () => {
    await montar(CASO);

    expect(screen.queryByRole("region", { name: "O que fazer agora" })).toBeNull();
  });
});

describe("o caso do Núcleo com a chave desligada (issue #2408)", () => {
  it("fica como hoje: sem cartão do caso nem etapas", async () => {
    await montar(CASO, false);

    expect(cartao()).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "NSP-2026-0418" })).not.toBeNull();
  });
});
