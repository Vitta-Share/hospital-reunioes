/**
 * @vitest-environment jsdom
 */

/**
 * O Painel da Ouvidoria igual à referência (issue #2407, PRD #2342). Com a
 * chave ligada, a tela abre com o topo do módulo (faixa, quatro números e as
 * abas com Painel marcada) e mostra, nesta ordem, Críticos, Números de agora,
 * Atrasos das áreas, Atrasos da Ouvidoria, No prazo em 90 dias, Notas
 * externas e Por área. Os números de prazo vêm de `/metricas` com 90 dias.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PainelEmTempoRealPage from "./page";

vi.mock("@/hooks/usePolling", () => ({ usePolling: () => {} }));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "p1", nome_completo: "Ouvidora", email: "o@hsm", perfil_ouvidoria: "ouvidor" },
    loading: false,
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

/** 25/08/2026, 10h em Brasília. */
const AGORA = new Date("2026-08-25T13:00:00Z");

function caso(n: number, extra: Record<string, unknown> = {}) {
  return {
    id: `id-${n}`,
    numero: n,
    protocolo: `OUV-2026-${String(n).padStart(4, "0")}`,
    status: "aguardando_area",
    setor: "Farmácia",
    assunto: "Atendimento grosseiro no balcão",
    gravidade: "medio",
    tipo_manifestacao: "reclamacao",
    data_abertura: "2026-08-10",
    prazo_resposta: "2026-09-10",
    prazo_area_em: "2026-08-21T20:00:00+00:00",
    prazo_estourado: true,
    rotulo_prazo: "vencido há 2 dias úteis",
    minutos_uteis_restantes: -1000,
    sigilo_reforcado: false,
    tem_novidade: false,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 4 dias",
    ...extra,
  };
}

const CASOS = [
  caso(1, { gravidade: "critico" }),
  caso(2, { setor: "Enfermagem", assunto: "Falta de informação sobre a alta" }),
  caso(3, {
    status: "em_classificacao",
    prazo_area_em: null,
    prazo_resposta: "2026-08-20",
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 5 dias",
    assunto: "Cobrança de exame",
  }),
];

const METRICAS = {
  degradado: [],
  pendencias_por_area: [
    { setor: "Farmácia", responsavel: "Rodrigo Sales", pendentes: 3, vencidas: 2, dias_uteis_de_atraso: 2 },
    { setor: "Enfermagem", responsavel: "Carla Nogueira", pendentes: 1, vencidas: 0, dias_uteis_de_atraso: 0 },
  ],
  prazo_por_area: [
    { setor: "Farmácia", responsavel: "Rodrigo Sales", medidos: 10, cumpridos: 9, percentual_cumprido: 90, total: 14 },
  ],
  prazo: { trechos: [{ trecho: "area", medidos: 53, cumpridos: 48, percentual_cumprido: 90.6 }] },
};

let urls: string[] = [];

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(AGORA);
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  urls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const u = String(url);
      urls.push(u);
      const ok = (corpo: unknown) => ({ ok: true, status: 200, json: async () => corpo }) as Response;
      if (u.includes("/metricas")) return ok(METRICAS);
      if (u.includes("/protocolos")) return ok({ protocolos: CASOS, degradado: [] });
      if (u.includes("/para-revisar")) return ok({ total: 4 });
      if (u.includes("/nota-externa"))
        return ok({
          notas: [
            { fonte: "google", nota: 4.3, escala: 5, registrada_em: null },
            { fonte: "reclame_aqui", nota: 7.8, escala: 10, registrada_em: "2026-08-20T12:00:00Z" },
          ],
        });
      if (u.includes("/triagem-email")) return ok({ emails: [] });
      return ok({});
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function blocos(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-bloco-do-painel]")).map(
    (b) => b.dataset.blocoDoPainel ?? ""
  );
}

describe("com a chave ligada, o Painel igual à referência", () => {
  it("abre com a faixa, os quatro números, a aba Painel marcada e Ir para a fila", async () => {
    render(<PainelEmTempoRealPage />);
    await screen.findByText("Críticos");
    const faixa = document.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(within(faixa).getByRole("heading", { level: 1 }).textContent).toBe("Painel da Ouvidoria");
    expect(within(faixa).getByText("Ouvidoria").hasAttribute("data-sobre")).toBe(true);
    expect(faixa.textContent).toContain("3 casos atrasados agora. 1 caso grave em andamento.");
    expect(within(faixa).getByRole("link", { name: "Ir para a fila" }).getAttribute("href")).toBe("/ouvidoria");
    expect(document.querySelectorAll("[data-cartao-de-numero][href]")).toHaveLength(4);
    const abas = screen.getByRole("navigation", { name: "Telas da Ouvidoria" });
    expect(within(abas).getByRole("link", { current: "page" }).getAttribute("href")).toBe("/ouvidoria/painel");
  });

  it("os blocos na ordem da referência, sem os que só o app tinha", async () => {
    render(<PainelEmTempoRealPage />);
    await screen.findByText("Críticos");
    expect(blocos()).toEqual([
      "Críticos",
      "Números de agora",
      "Atrasos das áreas",
      "Atrasos da Ouvidoria",
      "No prazo em 90 dias",
      "Notas externas",
      "Por área",
    ]);
    expect(screen.queryByText("Próximos vencimentos")).toBeNull();
    expect(screen.queryByText("Respondido no prazo no mês")).toBeNull();
    expect(screen.queryByRole("button", { name: /Legenda/ })).toBeNull();
  });

  it("os números de 90 dias vêm de /metricas com o período de 90 dias", async () => {
    render(<PainelEmTempoRealPage />);
    await screen.findByText("Críticos");
    expect(urls.filter((u) => u.includes("/metricas"))).toEqual(["/api/ouvidoria/metricas?inicio=2026-05-28"]);
    const bloco = document.querySelector('[data-bloco-do-painel="No prazo em 90 dias"]') as HTMLElement;
    expect(within(bloco).getByText("91%")).toBeTruthy();
    expect(bloco.textContent).toContain("48 de 53 casos respondidos dentro do prazo.");
    expect(within(bloco).getByRole("link", { name: "4 avaliações para revisar" }).getAttribute("href")).toBe(
      "/ouvidoria/avaliacoes?revisar=1"
    );
  });

  it("Críticos cobra quem responde pelo setor, e é o único botão cheio da tela", async () => {
    render(<PainelEmTempoRealPage />);
    const bloco = (await screen.findByText("Críticos")).closest("[data-bloco-do-painel]") as HTMLElement;
    expect(within(bloco).getByRole("button", { name: "Cobrar Rodrigo" }).dataset.acao).toBe("cheia");
    expect(document.querySelectorAll('[data-acao="cheia"], [data-variante="cheio"]')).toHaveLength(1);
  });

  /** O fetch de sempre, com a resposta da rota de cobrança trocada. */
  function cobrancaResponde(status: number, corpo: unknown) {
    const deSempre = globalThis.fetch as unknown as (url: string) => Promise<Response>;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("/cobrar-setor")
          ? ({ ok: status < 400, status, json: async () => corpo } as Response)
          : deSempre(url)
      )
    );
  }

  it("a recusa da cobrança aparece na linha do caso, com a frase do servidor", async () => {
    cobrancaResponde(409, { detail: "O setor Farmácia está sem responsável vigente." });
    render(<PainelEmTempoRealPage />);
    const bloco = (await screen.findByText("Críticos")).closest("[data-bloco-do-painel]") as HTMLElement;
    fireEvent.click(within(bloco).getByRole("button", { name: "Cobrar Rodrigo" }));
    expect(await within(bloco).findByText("O setor Farmácia está sem responsável vigente.")).toBeTruthy();
    expect(within(bloco).getByRole("button", { name: "Cobrar Rodrigo" }).getAttribute("aria-disabled")).toBeNull();
  });

  it("depois de reenviada, a cobrança diz a quem foi e o Cobrar fica travado", async () => {
    cobrancaResponde(200, { destinatario: "Rodrigo Sales", entregue: true });
    render(<PainelEmTempoRealPage />);
    const bloco = (await screen.findByText("Críticos")).closest("[data-bloco-do-painel]") as HTMLElement;
    fireEvent.click(within(bloco).getByRole("button", { name: "Cobrar Rodrigo" }));
    expect(await within(bloco).findByText("Acionamento reenviado a Rodrigo Sales")).toBeTruthy();
    const cobrar = within(bloco).getByRole("button", { name: "Cobrar Rodrigo" });
    expect(cobrar.getAttribute("aria-disabled")).toBe("true");
    expect(cobrar.getAttribute("aria-busy")).toBeNull();
    fireEvent.click(cobrar);
    const cobrancas = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).includes("/cobrar-setor"));
    expect(cobrancas).toHaveLength(1);
  });

  it("um número de agora abre a lista dos casos logo abaixo", async () => {
    render(<PainelEmTempoRealPage />);
    await screen.findByText("Críticos");
    const atrasados = screen.getByRole("button", { name: /Atrasados/ });
    expect(atrasados.dataset.tom).toBe("critico");
    fireEvent.click(atrasados);
    expect(atrasados.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("list", { name: "Atrasados" })).toBeTruthy();
  });

  it("Notas externas mostra o Google e o Reclame Aqui com Registrar nova nota", async () => {
    render(<PainelEmTempoRealPage />);
    const bloco = (await screen.findByText("Notas externas")).closest("[data-bloco-do-painel]") as HTMLElement;
    await within(bloco).findByText("7,8 de 10");
    expect(within(bloco).getByText("4,3 de 5")).toBeTruthy();
    expect(within(bloco).getByRole("link", { name: "Registrar nova nota" }).getAttribute("href")).toBe(
      "/ouvidoria/nota-externa"
    );
  });

  it("Por área tem Área, Em aberto, Atrasados, Total em 90 dias e Respondidos, com o atrasado em vermelho", async () => {
    render(<PainelEmTempoRealPage />);
    await screen.findByText("Críticos");
    const bloco = document.querySelector('[data-bloco-do-painel="Por área"]') as HTMLElement;
    const cabecalhos = within(bloco)
      .getAllByRole("columnheader")
      .map((th) => th.textContent);
    expect(cabecalhos).toEqual(["Área", "Em aberto", "Atrasados", "Total em 90 dias", "Respondidos"]);
    const farmacia = within(bloco).getByText("Farmácia").closest("tr") as HTMLElement;
    expect(Array.from(farmacia.querySelectorAll("td")).map((td) => td.textContent)).toEqual(["Farmácia", "3", "2", "14", ""]);
    expect((farmacia.querySelector("[data-atrasados]") as HTMLElement).style.color).toBe("var(--cor-critico-texto)");
  });
});
