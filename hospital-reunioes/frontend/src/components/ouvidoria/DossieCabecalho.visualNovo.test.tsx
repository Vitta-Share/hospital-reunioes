/**
 * @vitest-environment jsdom
 */

/**
 * O caso da Ouvidoria no visual novo (issue #2408, PRD #2342), igual ao site
 * de referência: a volta fora do cartão, o cartão do caso com o protocolo, o
 * assunto como título, as etiquetas, o selo e as etapas; embaixo, as cinco
 * abas na coluna principal e, na lateral, o quadro "O que fazer agora" e os
 * cartões de apoio. Com a chave desligada, a página de hoje.
 *
 * O teste confere `data-nivel`, `data-etapa`, `data-variante` e os papéis,
 * nunca a classe de cor.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dossie } from "./Dossie";

function dossie(overrides: Record<string, unknown> = {}) {
  return {
    id: "uuid-12",
    protocolo: "2026-0012",
    data_abertura: "2026-08-14",
    prazo_resposta: "2026-08-21",
    status: "em_classificacao",
    tipo_manifestacao: "reclamacao",
    categoria: "Atendimento",
    setor: "Farmácia",
    resumo: "Fui buscar a medicação e a atendente gritou comigo.",
    relato_integral: "A moça do balcão gritou comigo na frente de todos.",
    manifestante_nome: "Joana",
    manifestante_contato: "joana@exemplo.test",
    manifestante_vinculo: "paciente",
    anonimo: false,
    sigilo_reforcado: false,
    dados_incompletos: false,
    desfecho: null,
    desfecho_descricao: null,
    gravidade: "alto",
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
    canal: "email",
    canal_setor: null,
    canal_ponto: null,
    natureza_informada: null,
    assunto: "Atendimento grosseiro no balcão da farmácia",
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 4 dias",
    ...overrides,
  };
}

function respostaJson(body: unknown) {
  return { ok: true, json: async () => body } as Response;
}

const PRORROGACAO_PENDENTE = {
  id: "p1",
  justificativa: "A atendente está de férias.",
  dias_uteis_pedidos: 5,
  prazo_anterior: null,
  prazo_novo: null,
  status: "pendente",
  solicitada_em: "2026-08-20T10:00:00Z",
  solicitante_nome: "Rodrigo Sales",
  decidida_em: null,
  decidida_por_nome: null,
  decisao_justificativa: null,
};

async function montar(caso: Record<string, unknown>, visualNovo: boolean, prorrogacoes: unknown[] = []) {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", visualNovo ? "1" : "0");
  const chamadas: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/anexos")) return respostaJson({ anexos: [] });
      if (url.endsWith("/notificacoes")) return respostaJson({ notificacoes: [] });
      if (url.endsWith("/prorrogacoes")) return respostaJson({ prorrogacoes });
      if (url.endsWith("/respostas")) return respostaJson({ respostas: [] });
      if (url.endsWith("/tentativas-contato")) return respostaJson({ tentativas: [] });
      if (url.endsWith("/cobrar-setor")) return respostaJson({ destinatario: "Rodrigo", entregue: true });
      if (url.endsWith("/arquivo")) return respostaJson({});
      return respostaJson(caso);
    }),
  );
  render(<Dossie protocolo="2026-0012" token="token-de-teste" voltar={{ href: "/ouvidoria", texto: "Voltar à fila" }} />);
  await screen.findByRole("heading", { level: 1 });
  await screen.findByText(caso.status === "encerrado" ? /Arquivar/ : /Fui buscar a medicação/, {}, { timeout: 2000 }).catch(() => null);
  return chamadas;
}

function cartao(): HTMLElement {
  return document.querySelector("[data-cartao-do-caso]") as HTMLElement;
}

function quadro(): HTMLElement {
  return screen.getByRole("region", { name: "O que fazer agora" });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("o cartão do caso da Ouvidoria (issue #2408)", () => {
  it("o protocolo na sobrelinha e o assunto como título, com a volta fora do cartão", async () => {
    await montar(dossie(), true);

    expect(within(cartao()).getByRole("heading", { level: 1, name: "Atendimento grosseiro no balcão da farmácia" })).not.toBeNull();
    expect(within(cartao()).getByText("2026-0012")).not.toBeNull();
    const volta = screen.getByRole("link", { name: /Voltar à fila/ });
    expect(volta.getAttribute("href")).toBe("/ouvidoria");
    expect(cartao().contains(volta)).toBe(false);
    expect(document.querySelector("[data-faixa-do-caso]")).toBeNull();
    expect(document.querySelector("[data-acao-da-faixa]")).toBeNull();
  });

  it("sem assunto, o título é Manifestação e o protocolo", async () => {
    await montar(dossie({ assunto: null }), true);

    expect(screen.getByRole("heading", { level: 1, name: "Manifestação 2026-0012" })).not.toBeNull();
  });

  it("as etiquetas trazem o tipo, a gravidade e o estado com a área", async () => {
    await montar(dossie({ status: "aguardando_area" }), true);

    expect(within(cartao()).getByText("Reclamação")).not.toBeNull();
    expect(within(cartao()).getByText("Alto")).not.toBeNull();
    const etiquetas = Array.from(cartao().querySelectorAll<HTMLElement>("[data-tom]"));
    const estado = etiquetas.find((e) => e.textContent === "Com a área") as HTMLElement;
    expect(estado.getAttribute("data-tom")).toBe("informacao");
  });

  it("o selo do prazo pelo nível do servidor, dentro do cartão", async () => {
    await montar(dossie(), true);

    const selos = cartao().querySelectorAll("[data-nivel]");
    expect(selos).toHaveLength(1);
    expect(selos[0].getAttribute("data-nivel")).toBe("5");
    expect(selos[0].textContent).toBe("Vencido há 4 dias");
  });

  it("as etapas são Recebida, Validada, Com a área, Resposta recebida e Encerrada", async () => {
    await montar(dossie({ status: "aguardando_area" }), true);

    const etapas = Array.from(cartao().querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(etapas.map((li) => li.dataset.etapa)).toEqual(["feita", "feita", "atual", "pendente", "pendente"]);
    expect(etapas.map((li) => li.textContent?.replace(", feita", ""))).toEqual([
      "✓Recebida",
      "✓Validada",
      "3Com a área",
      "4Resposta recebida",
      "5Encerrada",
    ]);
    expect(etapas[2].getAttribute("aria-current")).toBe("step");
  });
});

describe("as abas do caso da Ouvidoria (issue #2408)", () => {
  it("são cinco, e abrem no Resumo com a ficha do caso", async () => {
    await montar(dossie(), true);

    const abas = screen.getAllByRole("tab").map((a) => a.textContent);
    expect(abas).toEqual(["Resumo", "Relato e anexos", "Resposta da área", "Manifestante", "Linha do tempo"]);
    expect(screen.getByRole("tab", { name: "Resumo" }).getAttribute("aria-selected")).toBe("true");
    const ficha = document.querySelector("[data-ficha]") as HTMLElement;
    const rotulos = Array.from(ficha.querySelectorAll("dt")).map((d) => d.textContent);
    expect(rotulos).toEqual(["Tipo", "Gravidade", "Área", "Chegou por", "Aberto há"]);
    expect(within(ficha).getByText("Farmácia")).not.toBeNull();
    expect(screen.getByText("Resumo da Ouvidoria")).not.toBeNull();
  });

  it("o relato integral fica na aba Relato e anexos", async () => {
    await montar(dossie(), true);

    expect(screen.queryByText("A moça do balcão gritou comigo na frente de todos.")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Relato e anexos" }));
    expect(screen.getByText("A moça do balcão gritou comigo na frente de todos.")).not.toBeNull();
  });

  it("quem manifestou fica na aba Manifestante", async () => {
    await montar(dossie(), true);

    fireEvent.click(screen.getByRole("tab", { name: "Manifestante" }));
    expect(screen.getByText("joana@exemplo.test")).not.toBeNull();
  });
});

describe("o quadro O que fazer agora da Ouvidoria (issue #2408)", () => {
  function variantes(): (string | null)[] {
    return Array.from(quadro().querySelectorAll("[data-variante]")).map((b) => b.getAttribute("data-variante"));
  }

  it("em validação: validar e acionar a área, um só botão cheio", async () => {
    await montar(dossie({ status: "em_classificacao" }), true);

    expect(within(quadro()).getByText("Validar e acionar a área")).not.toBeNull();
    expect(within(quadro()).getByRole("button", { name: /Validar e acionar/ }).getAttribute("data-variante")).toBe("cheio");
    expect(variantes().filter((v) => v === "cheio")).toHaveLength(1);
  });

  it("com a área e vencido: a área estourou o prazo, com Cobrar, Redirecionar e Encerrar sem resposta", async () => {
    const chamadas = await montar(dossie({ status: "aguardando_area" }), true);

    expect(within(quadro()).getByText("A área estourou o prazo há 4 dias")).not.toBeNull();
    const botoes = within(quadro()).getAllByRole("button").map((b) => b.textContent);
    expect(botoes).toEqual(["Cobrar Farmácia", "Redirecionar", "Encerrar sem resposta"]);
    expect(variantes()).toEqual(["cheio", "contorno", "contorno"]);
    fireEvent.click(within(quadro()).getByRole("button", { name: "Cobrar Farmácia" }));
    await screen.findByText(/Acionamento reenviado a Rodrigo/);
    expect(chamadas).toContain("POST /api/ouvidoria/manifestacoes/uuid-12/cobrar-setor");
  });

  it("com a área e no prazo: esperando a resposta da área", async () => {
    await montar(dossie({ status: "aguardando_area", nivel_do_prazo: 2, rotulo_do_selo: "Vence 11/09" }), true);

    expect(within(quadro()).getByText("Esperando a resposta da área")).not.toBeNull();
  });

  it("respondido: a área respondeu, com Encerrar e responder cheio", async () => {
    await montar(dossie({ status: "respondido", resposta_da_area: "Conversamos com a equipe." }), true);

    expect(within(quadro()).getByText("A área respondeu. Leia e encerre.")).not.toBeNull();
    expect(within(quadro()).getByRole("button", { name: "Encerrar e responder" }).getAttribute("data-variante")).toBe("cheio");
  });

  it("encerrado: Arquivar, de contorno, sem botão cheio", async () => {
    const chamadas = await montar(dossie({ status: "encerrado", nivel_do_prazo: 1, rotulo_do_selo: "Encerrado" }), true);

    const arquivar = within(quadro()).getByRole("button", { name: "Arquivar" });
    expect(arquivar.getAttribute("data-variante")).toBe("contorno");
    expect(variantes()).not.toContain("cheio");
    fireEvent.click(arquivar);
    await screen.findByText(/Caso arquivado/);
    expect(chamadas).toContain("POST /api/ouvidoria/manifestacoes/uuid-12/arquivo");
  });

  it("o quadro vem na lateral, depois do conteúdo", async () => {
    await montar(dossie(), true);

    const lateral = document.querySelector("[data-coluna-lateral]") as HTMLElement;
    const principal = document.querySelector("[data-coluna-principal]") as HTMLElement;
    expect(lateral.contains(quadro())).toBe(true);
    expect(principal.compareDocumentPosition(lateral) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("os cartões de apoio da Ouvidoria (issue #2408)", () => {
  it("a prorrogação pedida, só com pedido pendente, com Aprovar e Negar", async () => {
    await montar(dossie({ status: "aguardando_area" }), true, [PRORROGACAO_PENDENTE]);

    const cartaoDoPedido = await screen.findByRole("region", { name: "Prorrogação pedida" });
    expect(within(cartaoDoPedido).getByText(/Rodrigo Sales pede mais 5 dias úteis/)).not.toBeNull();
    expect(within(cartaoDoPedido).getByRole("button", { name: "Aprovar" }).getAttribute("data-variante")).toBe("contorno");
    expect(within(cartaoDoPedido).getByRole("button", { name: "Negar" }).getAttribute("data-variante")).toBe("contorno");
  });

  it("sem pedido pendente, não há cartão de prorrogação", async () => {
    await montar(dossie({ status: "aguardando_area" }), true, [{ ...PRORROGACAO_PENDENTE, status: "negada" }]);

    expect(screen.queryByRole("region", { name: "Prorrogação pedida" })).toBeNull();
  });

  it("a segurança do paciente, com Enviar ao NSP de contorno", async () => {
    await montar(dossie(), true);

    const nucleo = screen.getByRole("region", { name: "Segurança do paciente" });
    expect(within(nucleo).getByRole("button", { name: /Enviar ao NSP/ }).getAttribute("data-variante")).toBe("contorno");
  });
});

describe("o Dossiê com a chave desligada (issue #2408)", () => {
  it("fica como hoje: sem cartão do caso, sem etapas, sem abas, com o cabeçalho de antes", async () => {
    await montar(dossie(), false);

    expect(cartao()).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Manifestação 2026-0012" })).not.toBeNull();
    expect(screen.getByRole("button", { name: /Validar e acionar/ })).not.toBeNull();
    expect(screen.getByText("A moça do balcão gritou comigo na frente de todos.")).not.toBeNull();
  });
});
