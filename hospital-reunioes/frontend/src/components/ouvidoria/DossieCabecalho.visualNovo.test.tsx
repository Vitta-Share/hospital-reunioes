/**
 * @vitest-environment jsdom
 */

/**
 * O Dossiê abre com o cabeçalho do caso do design system (issue #2408, PRD
 * #2342): com a chave do visual novo ligada, a faixa azul-escura traz a volta,
 * o selo pelo Nível do prazo do servidor, o título e as ações, e abaixo dela a
 * linha de etapas. Com a chave desligada, o cabeçalho de hoje.
 *
 * O teste confere `data-nivel` e `data-etapa`, nunca a classe de cor.
 */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dossie } from "./Dossie";

function dossie(overrides: Record<string, unknown> = {}) {
  return {
    id: "uuid-12",
    protocolo: "2026-0012",
    data_abertura: "2026-08-14",
    prazo_resposta: "2026-08-21",
    status: "em_classificacao",
    tipo_manifestacao: null,
    categoria: "A classificar",
    setor: "Recepção",
    resumo: "Paciente elogia a equipe da recepção.",
    relato_integral: "A moça da recepção foi muito atenciosa comigo.",
    manifestante_nome: null,
    manifestante_contato: null,
    manifestante_vinculo: null,
    anonimo: true,
    sigilo_reforcado: false,
    dados_incompletos: false,
    desfecho: null,
    desfecho_descricao: null,
    gravidade: null,
    prazo_area_em: null,
    validada_em: null,
    respondida_em: null,
    resposta_da_area: null,
    respondida_por_nome: null,
    encerrada_em: null,
    pausada_em: null,
    minutos_pausados: 0,
    reincidencia: false,
    reaberta_em: null,
    canal: "qr",
    canal_setor: "Recepção",
    canal_ponto: null,
    natureza_informada: null,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 1 dia",
    ...overrides,
  };
}

function respostaJson(body: unknown) {
  return { ok: true, json: async () => body } as Response;
}

async function montar(caso: Record<string, unknown>, visualNovo: boolean) {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", visualNovo ? "1" : "0");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.endsWith("/anexos")) return respostaJson({ anexos: [] });
      if (url.endsWith("/notificacoes")) return respostaJson({ notificacoes: [] });
      if (url.endsWith("/prorrogacoes")) return respostaJson({ prorrogacoes: [] });
      if (url.endsWith("/respostas")) return respostaJson({ respostas: [] });
      if (url.endsWith("/tentativas-contato")) return respostaJson({ tentativas: [] });
      return respostaJson(caso);
    }),
  );
  render(<Dossie protocolo="2026-0012" token="token-de-teste" voltar={{ href: "/ouvidoria", texto: "Painel da Ouvidoria" }} />);
  // O relato é o marco de que o caso chegou.
  await screen.findByText(/A moça da recepção foi muito atenciosa/);
}

function faixa(): HTMLElement {
  return document.querySelector("[data-faixa-do-caso]") as HTMLElement;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("o Dossiê no visual novo (issue #2408)", () => {
  it("abre na faixa com a volta, o título e o selo pelo nível do servidor", async () => {
    await montar(dossie(), true);

    expect(faixa()).not.toBeNull();
    expect(within(faixa()).getByRole("heading", { level: 1, name: "Manifestação 2026-0012" })).not.toBeNull();
    expect(within(faixa()).getByRole("link", { name: /Painel da Ouvidoria/ }).getAttribute("href")).toBe("/ouvidoria");
    const selos = faixa().querySelectorAll("[data-nivel]");
    expect(selos).toHaveLength(1);
    expect(selos[0].getAttribute("data-nivel")).toBe("5");
    expect(selos[0].textContent).toBe("Vencido há 1 dia");
  });

  it("o elogio, que não vence, leva o selo cinza", async () => {
    await montar(dossie({ nivel_do_prazo: 0, rotulo_do_selo: "Sem prazo" }), true);

    expect(faixa().querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("0");
  });

  it("o backend da versão anterior, sem o nível, deixa o selo cinza com o estado do caso", async () => {
    await montar(dossie({ nivel_do_prazo: undefined, rotulo_do_selo: undefined }), true);

    const selo = faixa().querySelector("[data-nivel]") as HTMLElement;
    expect(selo.getAttribute("data-nivel")).toBe("0");
    expect(selo.textContent).toBe("Em classificação");
  });

  it("a linha de etapas marca onde o caso está", async () => {
    await montar(dossie({ status: "aguardando_area" }), true);

    const etapas = Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(etapas.map((li) => li.dataset.etapa)).toEqual(["feita", "feita", "atual", "pendente", "pendente"]);
    expect(etapas[2].textContent).toContain("Com a área");
  });

  it("o caso em classificação tem Validar como a ação cheia, na faixa", async () => {
    await montar(dossie({ status: "em_classificacao" }), true);

    const principal = within(faixa()).getByRole("button", { name: /Validar e acionar/ });
    expect(principal.getAttribute("data-acao-da-faixa")).toBe("principal");
    expect(within(faixa()).getByRole("button", { name: /Encerrar/ }).getAttribute("data-acao-da-faixa")).toBe("apoio");
    expect(document.querySelectorAll('[data-acao-da-faixa="principal"]')).toHaveLength(1);
  });

  it("o caso respondido tem Encerrar como a ação cheia", async () => {
    await montar(dossie({ status: "respondido" }), true);

    expect(within(faixa()).getByRole("button", { name: /Encerrar/ }).getAttribute("data-acao-da-faixa")).toBe("principal");
    expect(within(faixa()).getByRole("button", { name: /Redirecionar/ }).getAttribute("data-acao-da-faixa")).toBe("apoio");
    expect(document.querySelectorAll('[data-acao-da-faixa="principal"]')).toHaveLength(1);
  });

  it("o caso com a área não tem ação cheia: cobrar é na fila", async () => {
    await montar(dossie({ status: "aguardando_area" }), true);

    expect(document.querySelectorAll('[data-acao-da-faixa="principal"]')).toHaveLength(0);
    expect(within(faixa()).getByRole("button", { name: /Redirecionar/ })).not.toBeNull();
  });
});

describe("o Dossiê com a chave desligada (issue #2408)", () => {
  it("fica como hoje: sem faixa, sem etapas, com o cabeçalho de antes", async () => {
    await montar(dossie(), false);

    expect(faixa()).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Manifestação 2026-0012" })).not.toBeNull();
    expect(screen.getByRole("button", { name: /Validar e acionar/ }).hasAttribute("data-acao-da-faixa")).toBe(false);
  });
});
