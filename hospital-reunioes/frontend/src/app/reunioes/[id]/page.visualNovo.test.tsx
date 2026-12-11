/**
 * @vitest-environment jsdom
 */

/**
 * A página da Reunião no visual novo (issue #2408, PRD #2342), igual ao site
 * de referência: a volta fora do cartão; no cartão, a etiqueta do estado, o
 * título como foi escrito, "<dia>, <data>, <hora> · Você conduz esta Reunião"
 * e as etapas da Ata, com "PDF da Ata" à direita só quando há Ata. Embaixo, as
 * abas de linha e, na lateral, o quadro "O que fazer agora" do estado e "Sobre
 * a Reunião". Com a chave desligada, a página de hoje.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

import ReuniaoDetailPage from "./page";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "REU_TESTE" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "P_FACIL", nome_completo: "Facilitador", email: "f@hsm.com", access_profile: "regular" },
    loading: false,
    error: null,
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "tok" } } }) },
  }),
}));

vi.mock("@/components/reunioes/SignatariosCard", () => ({ SignatariosCard: () => <div data-testid="signatarios" /> }));
vi.mock("@/components/seguranca-do-paciente/AtaDoNucleo", () => ({ AtaDoNucleo: () => null }));

const PARTICIPANTES = [
  { id: "P_FACIL", nome: "Ana Lima", cargo: "Diretora", email: "ana@hsm.com" },
  { id: "P_OUTRA", nome: "Maria Souza", cargo: "Gerente", email: "maria@hsm.com" },
];

function reuniao(status_ata: string, extra: Record<string, unknown> = {}) {
  return {
    id_reuniao: "REU_TESTE",
    data: "2026-11-04",
    tipo: "Diretoria",
    titulo: "Diretoria de novembro",
    objetivo: "Orçamento 2027\nEscala de fim de ano",
    status_ata,
    total_acoes: 3,
    acoes_concluidas: 1,
    hora_inicio: "14:00",
    hora_fim: null,
    json_ata:
      status_ata === "ERRO"
        ? { error: "Falha na IA" }
        : status_ata === "PROGRAMADA" || status_ata === "PROCESSANDO"
          ? null
          : { resumo_executivo: "A Diretoria fechou o orçamento.", participantes: [], quadro_atribuicoes: [] },
    url_pdf_preliminar: null,
    url_pdf_assinado: null,
    url_transcricao: null,
    envelope_key_clicksign: status_ata === "AGUARDANDO_ASSINATURA" ? "env-1" : null,
    data_assinatura: null,
    fonte: "UPLOAD",
    metodo_geracao: "TRANSCRICAO",
    created_at: "2026-11-04T10:00:00Z",
    facilitador_id: "P_FACIL",
    participantes_programada: PARTICIPANTES,
    ...extra,
  };
}

function servir(status_ata: string, extra: Record<string, unknown> = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/reunioes/REU_TESTE" && (init?.method ?? "GET") === "GET") {
        return { ok: true, status: 200, json: async () => reuniao(status_ata, extra) } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => [] } as unknown as Response;
    }),
  );
}

async function montar() {
  render(
    <ToastProvider>
      <ReuniaoDetailPage />
    </ToastProvider>,
  );
  await screen.findAllByRole("heading", { level: 1 });
}

function cartao(): HTMLElement {
  return document.querySelector("[data-cartao-do-caso]") as HTMLElement;
}

function quadro(): HTMLElement {
  return screen.getByRole("region", { name: "O que fazer agora" });
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("o cartão da Reunião (issue #2408)", () => {
  it("a etiqueta do estado, o título como foi escrito e a volta fora do cartão", async () => {
    servir("PROGRAMADA");
    await montar();

    expect(within(cartao()).getByText("Programada", { selector: "[data-tom]" })).not.toBeNull();
    const titulo = within(cartao()).getByRole("heading", { level: 1 });
    expect(titulo.textContent).toBe("Diretoria de novembro");
    expect(titulo.style.textTransform).toBe("none");
    const volta = screen.getByRole("link", { name: /Reuniões/ });
    expect(cartao().contains(volta)).toBe(false);
    expect(within(cartao()).queryByRole("button", { name: /Desmarcar/ })).toBeNull();
    expect(document.querySelector("[data-acao-da-faixa]")).toBeNull();
  });

  it("o detalhe diz o dia, a hora e quem conduz", async () => {
    servir("PROGRAMADA");
    await montar();

    expect(within(cartao()).getByText("Quarta-feira, 04 de novembro de 2026, 14:00 · Você conduz esta Reunião")).not.toBeNull();
  });

  it("quando outra pessoa conduz, o detalhe diz o nome dela", async () => {
    servir("PROGRAMADA", { facilitador_id: "P_OUTRA" });
    await montar();

    expect(within(cartao()).getByText(/· Conduz: Maria Souza$/)).not.toBeNull();
  });

  it("as seis etapas pela Transcrição, a atual marcada", async () => {
    servir("ERRO");
    await montar();

    const etapas = Array.from(cartao().querySelectorAll<HTMLElement>("[data-etapa]"));
    const rotulos = ["Programada", "Processando", "Resolução de nomes", "Validação", "Assinaturas", "Assinada"];
    expect(etapas).toHaveLength(rotulos.length);
    rotulos.forEach((rotulo, i) => expect(etapas[i].textContent).toContain(rotulo));
    expect(etapas.map((li) => li.dataset.etapa)).toEqual(["feita", "atual", "pendente", "pendente", "pendente", "pendente"]);
  });

  it("a Ata Guiada tem a etiqueta e o caminho dela", async () => {
    servir("AGUARDANDO_VALIDACAO", { metodo_geracao: "GUIADA" });
    await montar();

    expect(within(cartao()).getByText("Ata Guiada", { selector: "[data-tom]" })).not.toBeNull();
    const etapas = Array.from(cartao().querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(etapas).toHaveLength(4);
  });

  it("com Ata, o PDF da Ata fica à direita, de contorno", async () => {
    servir("AGUARDANDO_VALIDACAO", { url_pdf_preliminar: "https://pdf.exemplo/ata.pdf" });
    await montar();

    const pdf = within(cartao()).getByRole("link", { name: /PDF da Ata/ });
    expect(pdf.getAttribute("href")).toBe("https://pdf.exemplo/ata.pdf");
    expect(pdf.getAttribute("data-variante")).toBe("contorno");
  });
});

describe("a Reunião programada (issue #2408)", () => {
  it("abas Pauta e Participantes, com a pauta numerada e o incluir item", async () => {
    servir("PROGRAMADA");
    await montar();

    expect(screen.getAllByRole("tab").map((a) => a.textContent)).toEqual(["Pauta", "Participantes"]);
    const pauta = screen.getByRole("list", { name: "Pauta" });
    expect(within(pauta).getAllByRole("listitem").map((li) => li.lastElementChild?.textContent)).toEqual([
      "Orçamento 2027",
      "Escala de fim de ano",
    ]);
    const incluir = screen.getByRole("button", { name: /Incluir item na pauta/ });
    expect(incluir.getAttribute("data-variante")).toBe("contorno");

    fireEvent.click(screen.getByRole("tab", { name: "Participantes" }));
    expect(screen.getByText("Maria Souza")).not.toBeNull();
  });

  it("O que fazer agora: começar a Ata Guiada cheio, e o desmarcar em vermelho", async () => {
    servir("PROGRAMADA");
    await montar();

    const botoes = within(quadro()).getAllByRole("button");
    expect(botoes.map((b) => b.textContent)).toEqual([
      "Começar a Ata Guiada",
      "Enviar a Transcrição",
      "Editar a Reunião",
      "Desmarcar",
    ]);
    expect(botoes.map((b) => b.getAttribute("data-variante"))).toEqual(["cheio", "contorno", "contorno", "destrutivo"]);
  });

  it("no dia, o quadro diz Hoje, às HH:MM", async () => {
    const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    servir("PROGRAMADA", { data: hoje });
    await montar();

    expect(within(quadro()).getByText("Hoje, às 14:00")).not.toBeNull();
  });

  it("Sobre a Reunião: quando, facilitador, participantes e pendências", async () => {
    servir("PROGRAMADA");
    await montar();

    const sobre = screen.getByRole("region", { name: "Sobre a Reunião" });
    const rotulos = Array.from(sobre.querySelectorAll("dt")).map((dt) => dt.textContent);
    expect(rotulos).toEqual(["Quando", "Facilitador", "Participantes", "Pendências"]);
    expect(within(sobre).getByText("Ana Lima")).not.toBeNull();
    expect(within(sobre).getByText("2 pessoas")).not.toBeNull();
  });
});

describe("a Reunião com Ata (issue #2408)", () => {
  it("abas Resumo, Pauta e discussão, Quadro de atribuições e Participantes", async () => {
    servir("AGUARDANDO_VALIDACAO");
    await montar();

    expect(screen.getAllByRole("tab").map((a) => a.textContent)).toEqual([
      "Resumo",
      "Pauta e discussão",
      "Quadro de atribuições",
      "Participantes",
    ]);
    expect(screen.getByRole("tab", { name: "Resumo" }).getAttribute("aria-selected")).toBe("true");
  });

  it("na validação, o quadro traz enviar para assinatura cheio", async () => {
    servir("AGUARDANDO_VALIDACAO");
    await montar();

    const botoes = within(quadro()).getAllByRole("button");
    expect(botoes.map((b) => b.textContent)).toEqual([
      "Enviar para assinatura",
      "Finalizar sem assinatura",
      "Solicitar correção",
    ]);
    expect(botoes[0].getAttribute("data-variante")).toBe("cheio");
  });

  it("na assinatura, a aba Signatários aparece e abre", async () => {
    servir("AGUARDANDO_ASSINATURA");
    await montar();

    expect(screen.getByRole("tab", { name: "Signatários" }).getAttribute("aria-selected")).toBe("true");
  });

  it("com a Ata assinada, a aba Signatários continua e mostra quem assinou", async () => {
    servir("ASSINADA", { envelope_key_clicksign: "env-1" });
    await montar();

    const aba = screen.getByRole("tab", { name: "Signatários" });
    expect(aba.getAttribute("aria-selected")).toBe("false");
    fireEvent.click(aba);
    expect(screen.getByTestId("signatarios")).not.toBeNull();
  });

  it("com nomes a resolver, a aba Resolução de nomes aparece e abre", async () => {
    servir("AGUARDANDO_RESOLUCAO", { participantes_nao_reconhecidos: [{ nome: "Zé", cargo: "?" }] });
    await montar();

    expect(screen.getByRole("tab", { name: "Resolução de nomes" }).getAttribute("aria-selected")).toBe("true");
  });
});

describe("a página da Reunião com a chave desligada (issue #2408)", () => {
  it("fica como hoje: sem cartão, sem etapas e sem abas", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    servir("ERRO");
    await montar();

    expect(cartao()).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
  });
});
