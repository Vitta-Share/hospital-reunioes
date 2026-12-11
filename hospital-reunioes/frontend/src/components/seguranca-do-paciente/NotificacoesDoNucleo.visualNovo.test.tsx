/**
 * @vitest-environment jsdom
 */

/**
 * Notificações do Núcleo no design system (issue #2409, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a lista vira a fila do `PLATAFORMA.md`
 * 5.1: um cabeçalho por etapa, uma linha por caso, o selo à esquerda pintado
 * pelo Nível do prazo que o servidor manda e o botão de contorno que abre o
 * caso. Com a chave desligada, a lista fica como era.
 *
 * O teste afirma `data-nivel` e `data-etapa`, nunca classe de cor. O jsdom não
 * tem `matchMedia`: a largura da tela é a consulta de mídia dublada.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NotificacoesDoNucleo } from "./NotificacoesDoNucleo";

const empurrar = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: empurrar }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const BASE = {
  origem: "qr",
  leito_ou_atendimento: null,
  setor: "UTI Adulto",
  data_ocorrencia: "2026-11-19",
  turno: null,
  chegou_ao_paciente: null,
  grave_ou_morte: false,
  criado_em: "2026-11-20T10:00:00+00:00",
};

function caso(id: string, estado: string, nivel: number | undefined, rotulo: string | undefined, extra = {}) {
  return {
    ...BASE,
    id,
    protocolo: `NSP-2026-000${id}`,
    estado,
    relato: `Relato do caso ${id}`,
    nivel_do_prazo: nivel,
    rotulo_do_selo: rotulo,
    ...extra,
  };
}

let corpo: unknown;

function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) && (minimo ? largura >= Number(minimo[1]) : true);
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => corpo }) as Response),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  empurrar.mockReset();
});

function cabecalhos(): { titulo: string; etapa: string | null }[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]")).map((cabecalho) => ({
    titulo: cabecalho.textContent ?? "",
    etapa: cabecalho.getAttribute("data-etapa"),
  }));
}

function selos(): { nivel: string | null; rotulo: string }[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-nivel]")).map((selo) => ({
    nivel: selo.getAttribute("data-nivel"),
    rotulo: selo.textContent ?? "",
  }));
}

describe("com a chave do visual novo ligada, no computador (1440 px)", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
  });

  it("agrupa os casos pela etapa, com o cabeçalho pintado pela etapa e não pelo prazo", async () => {
    corpo = {
      notificacoes: [
        caso("1", "encaminhada", 1, "Encaminhada"),
        caso("2", "recebida", 0, "Sem prazo"),
        caso("3", "classificada", 5, "Vencido há 2 dias"),
        caso("4", "em_triagem", 0, "Sem prazo"),
      ],
    };
    render(<NotificacoesDoNucleo />);

    await screen.findByRole("group", { name: "Notificações" });
    expect(cabecalhos()).toEqual([
      { titulo: "2Aguardando triagem", etapa: "aguarda-comecar" },
      { titulo: "1Em andamento", etapa: "em-andamento" },
      { titulo: "1Concluídas", etapa: "encerrado" },
    ]);
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("pinta o selo pelo nivel_do_prazo do servidor, com o rótulo dele, e põe o vencido no topo do grupo", async () => {
    corpo = {
      notificacoes: [
        caso("1", "classificada", 2, "Vence 30/11, 16:00"),
        caso("2", "classificada", 5, "Vencido há 2 dias"),
        caso("3", "em_analise_agregada", 3, "Análise agregada"),
      ],
    };
    render(<NotificacoesDoNucleo />);

    await screen.findByRole("group", { name: "Notificações" });
    expect(selos()).toEqual([
      { nivel: "5", rotulo: "Vencido há 2 dias" },
      { nivel: "3", rotulo: "Análise agregada" },
      { nivel: "2", rotulo: "Vence 30/11, 16:00" },
    ]);
  });

  it("no mesmo nível, o mais atrasado vem primeiro, mesmo que o servidor mande o mais novo antes", async () => {
    const prazo = (vence_em: string) => ({ prazo_mais_proximo: { marco: "analise", rotulo: "Análise", vence_em } });
    corpo = {
      // A ordem do servidor: do caso criado por último ao primeiro.
      notificacoes: [
        caso("1", "classificada", 5, "Vencido há 1 dia", prazo("2026-11-29T12:00:00+00:00")),
        caso("2", "classificada", 2, "Vence 05/12, 16:00", prazo("2026-12-05T16:00:00+00:00")),
        caso("3", "classificada", 5, "Vencido há 10 dias", prazo("2026-11-20T12:00:00+00:00")),
        caso("4", "classificada", 2, "Vence 03/12, 16:00", prazo("2026-12-03T16:00:00+00:00")),
      ],
    };
    render(<NotificacoesDoNucleo />);

    await screen.findByRole("group", { name: "Notificações" });
    expect(selos().map((selo) => selo.rotulo)).toEqual([
      "Vencido há 10 dias",
      "Vencido há 1 dia",
      "Vence 03/12, 16:00",
      "Vence 05/12, 16:00",
    ]);
  });

  it("deixa o selo cinza, Sem prazo, quando o caso não traz o nível", async () => {
    corpo = { notificacoes: [caso("1", "recebida", undefined, undefined)] };
    render(<NotificacoesDoNucleo />);

    await screen.findByRole("group", { name: "Notificações" });
    expect(selos()).toEqual([{ nivel: "0", rotulo: "Sem prazo" }]);
  });

  it("cada linha diz o relato, o protocolo e o setor, e o botão de contorno abre o caso", async () => {
    corpo = {
      notificacoes: [
        caso("1", "recebida", 0, "Sem prazo", { grave_ou_morte: true, origem: "ouvidoria", ouvidoria: { estado: "Respondida" } }),
      ],
    };
    render(<NotificacoesDoNucleo />);

    const linha = (await screen.findByText("Relato do caso 1")).closest("li") as HTMLElement;
    expect(within(linha).getByText("NSP-2026-0001 · UTI Adulto · 19/11/2026 · Veio da Ouvidoria: Respondida")).toBeTruthy();
    expect(within(linha).getByText("Grave ou houve morte")).toBeTruthy();
    const abrir = within(linha).getByRole("button", { name: "Abrir" });
    expect(abrir.getAttribute("data-acao")).toBe("contorno");

    fireEvent.click(abrir);
    expect(empurrar).toHaveBeenCalledWith("/seguranca-do-paciente/notificacoes/1");
  });

  it("a linha leva o status do encaminhamento externo (issue #2533) numa etiqueta do design system", async () => {
    const externo = { id: "e1", rotulo: "Farmácia", sistema: "VigiMed", status: "atrasado", numero: null };
    corpo = { notificacoes: [caso("1", "classificada", 0, "Sem prazo", { encaminhamento_externo: externo })] };
    render(<NotificacoesDoNucleo />);

    const linha = (await screen.findByText("Relato do caso 1")).closest("li") as HTMLElement;
    const status = within(linha).getByTestId("status-da-notificacao-externa");
    expect(status.textContent).toBe("Farmácia (VigiMed): atrasado");
    expect(status.querySelector("[data-tom]")?.getAttribute("data-tom")).toBe("critico");
    expect(status.querySelector(".rounded-full")).toBeNull();
  });
});

describe("com a chave do visual novo ligada, no celular (390 px)", () => {
  it("cada caso vira cartão, sem nada que role de lado", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    corpo = { notificacoes: [caso("1", "recebida", 0, "Sem prazo"), caso("2", "classificada", 4, "Vence hoje")] };
    render(<NotificacoesDoNucleo />);

    await screen.findByRole("group", { name: "Notificações" });
    const formas = Array.from(document.querySelectorAll("li[data-forma]")).map((li) => li.getAttribute("data-forma"));
    expect(formas).toEqual(["cartao", "cartao"]);
  });

  it("o caso grave com o selo mais largo leva a etiqueta numa faixa própria, longe do selo", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(390);
    corpo = { notificacoes: [caso("1", "em_analise_agregada", 5, "Vencido há 12 dias", { grave_ou_morte: true })] };
    render(<NotificacoesDoNucleo />);

    const cartao = (await screen.findByText("Relato do caso 1")).closest("li") as HTMLElement;
    const faixa = within(cartao).getByText("Grave ou houve morte").parentElement as HTMLElement;
    expect(faixa.parentElement).toBe(cartao);
    expect(faixa.style.gridColumn).toBe("1 / -1");
    expect(faixa.style.flexWrap).toBe("wrap");
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a lista fica como era: um cartão por caso, sem selo de nível nem cabeçalho de etapa", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    corpo = { notificacoes: [caso("1", "classificada", 5, "Vencido há 2 dias")] };
    render(<NotificacoesDoNucleo />);

    await screen.findByRole("article", { name: "NSP-2026-0001" });
    expect(document.querySelector("[data-nivel]")).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
  });
});
