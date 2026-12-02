/**
 * @vitest-environment jsdom
 */

/**
 * A página da Reunião no cabeçalho do caso do design system (issue #2408, PRD
 * #2342): com a chave ligada, a faixa traz a volta, o título como foi escrito,
 * o selo cinza (a Reunião não tem prazo) e a linha de etapas da Ata no lugar
 * da linha do tempo. Com a chave desligada, a página de hoje. O teste confere
 * `data-nivel` e `data-etapa`, nunca a classe de cor.
 */

import { cleanup, render, screen, within } from "@testing-library/react";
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

vi.mock("@/components/reunioes/SignatariosCard", () => ({ SignatariosCard: () => null }));
vi.mock("@/components/seguranca-do-paciente/AtaDoNucleo", () => ({ AtaDoNucleo: () => null }));

function reuniao(status_ata: string) {
  return {
    id_reuniao: "REU_TESTE",
    data: "2026-11-04",
    tipo: "Diretoria",
    titulo: null,
    objetivo: null,
    status_ata,
    total_acoes: 0,
    acoes_concluidas: 0,
    hora_inicio: null,
    hora_fim: null,
    json_ata: status_ata === "ERRO" ? { error: "Falha na IA" } : null,
    url_pdf_preliminar: null,
    url_pdf_assinado: null,
    url_transcricao: null,
    envelope_key_clicksign: null,
    data_assinatura: null,
    fonte: "UPLOAD",
    metodo_geracao: "TRANSCRICAO",
    created_at: "2026-11-04T10:00:00Z",
    facilitador_id: "P_FACIL",
    participantes_programada: [],
  };
}

function servir(status_ata: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/reunioes/REU_TESTE" && (init?.method ?? "GET") === "GET") {
        return { ok: true, status: 200, json: async () => reuniao(status_ata) } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => [] } as unknown as Response;
    }),
  );
}

function montar() {
  return render(
    <ToastProvider>
      <ReuniaoDetailPage />
    </ToastProvider>,
  );
}

function faixa(): HTMLElement {
  return document.querySelector("[data-faixa-do-caso]") as HTMLElement;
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

describe("a página da Reunião no visual novo (issue #2408)", () => {
  it("abre na faixa com a volta, o título como foi escrito e o selo cinza", async () => {
    servir("ERRO");
    montar();
    await screen.findByText("REU_TESTE");

    const titulo = within(faixa()).getByRole("heading", { level: 1 });
    expect(titulo.textContent).toMatch(/^Diretoria, /);
    expect(titulo.style.textTransform).toBe("none");
    expect(within(faixa()).getByRole("link", { name: /Reuniões/ })).not.toBeNull();
    const selos = faixa().querySelectorAll("[data-nivel]");
    expect(selos).toHaveLength(1);
    expect(selos[0].getAttribute("data-nivel")).toBe("0");
    expect(selos[0].textContent).toBe("Com erro");
  });

  it("a linha de etapas da Ata marca onde ela está", async () => {
    servir("ERRO");
    montar();
    await screen.findByText("REU_TESTE");

    const etapas = Array.from(document.querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(etapas.map((li) => li.dataset.etapa)).toEqual(["feita", "atual", "pendente", "pendente", "pendente", "pendente"]);
  });

  it("a reunião programada abre no mesmo cabeçalho", async () => {
    servir("PROGRAMADA");
    montar();
    await screen.findByText("REU_TESTE");

    expect(faixa().querySelector("[data-nivel]")?.textContent).toBe("Programada");
    expect(document.querySelector('[data-etapa="atual"]')?.textContent).toContain("Programada");
    expect(within(faixa()).getByRole("button", { name: /Desmarcar/ }).getAttribute("data-acao-da-faixa")).toBe("apoio");
  });
});

describe("a página da Reunião com a chave desligada (issue #2408)", () => {
  it("fica como hoje: sem faixa e sem etapas", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    servir("ERRO");
    montar();
    await screen.findByText("REU_TESTE");

    expect(faixa()).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
  });
});
