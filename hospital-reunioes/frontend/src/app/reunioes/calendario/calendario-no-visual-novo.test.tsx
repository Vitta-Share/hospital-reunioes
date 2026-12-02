/**
 * @vitest-environment jsdom
 */

/**
 * O Calendário de Reuniões no design system (issue #2413, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a tela abre com a faixa do topo, troca
 * Mês, Semana e Lista no controle encaixado, pinta cada evento pelo papel de
 * quem vê (`data-papel`), dá horas à Semana e, no celular, abre em Lista, com
 * os filtros atrás do botão "Filtros". A Lista usa a linha do design system:
 * selo pelo Nível do prazo do servidor (`data-nivel`), cinza quando a reunião
 * não tem prazo, e grupos pela etapa da ata (`data-etapa`).
 *
 * Com a chave desligada, a tela fica como hoje: o retrato foi gravado antes de
 * qualquer mudança.
 */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

import CalendarioPage from "./page";

const perfil = vi.hoisted(() => ({
  participante: null as Record<string, unknown> | null,
}));
const navegacao = vi.hoisted(() => ({ empurrou: [] as string[] }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: (url: string) => navegacao.empurrou.push(url), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({ participante: perfil.participante, loading: false, error: null }),
}));

vi.mock("@/hooks/useFacilitadores", () => ({
  useFacilitadores: () => ({ facilitadores: [{ id: "P_EU", nome_completo: "Renata Alves" }], loading: false }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "tok" } } }) },
  }),
}));

const EU = { id: "P_EU", nome_completo: "Renata Alves", email: "r@hsm.com", access_profile: "regular" };

// Terça, 10 de novembro de 2026, 9h.
const HOJE = new Date(2026, 10, 10, 9, 0, 0);

interface Evento {
  id_reuniao: string;
  data: string;
  hora_inicio: string | null;
  tipo: string | null;
  titulo: string | null;
  objetivo: string | null;
  status_ata: string;
  facilitador_id: string | null;
  id_grupo_recorrencia?: string | null;
  nome_grupo_recorrencia?: string | null;
  participantes: { id: string; nome: string; cargo: string }[];
  nivel_do_prazo?: number;
  rotulo_do_selo?: string;
}

function evento(id: string, campos: Partial<Evento>): Evento {
  return {
    id_reuniao: id,
    data: "2026-11-12",
    hora_inicio: "10:00:00",
    tipo: "Gerencial",
    titulo: `Reunião ${id}`,
    objetivo: null,
    status_ata: "PROGRAMADA",
    facilitador_id: "P_OUTRO",
    participantes: [
      { id: "P_EU", nome: "Renata Alves", cargo: "Diretora" },
      { id: "P_OUTRO", nome: "Fernanda Lima", cargo: "Coordenadora" },
    ],
    ...campos,
  };
}

// Uma de cada papel: conduzo no futuro, participo no futuro, ata parada no
// passado e reunião encerrada no passado.
const EVENTOS: Evento[] = [
  evento("CONDUZ", { data: "2026-11-12", hora_inicio: "14:00:00", facilitador_id: "P_EU", titulo: "Comissão de Farmácia" }),
  evento("PARTICIPA", { data: "2026-11-13", hora_inicio: "09:30:00", titulo: "Reunião de Hotelaria" }),
  evento("PARADA", {
    data: "2026-11-05",
    hora_inicio: "15:00:00",
    status_ata: "AGUARDANDO_ASSINATURA",
    facilitador_id: "P_EU",
    titulo: "Comissão de Controle de Infecção",
  }),
  evento("ENCERRADA", { data: "2026-11-03", hora_inicio: "07:30:00", status_ata: "ASSINADA", titulo: "Passagem de plantão" }),
];

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
function naLargura(largura: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+(?:\.\d+)?)px/.exec(consulta);
      const minimo = /min-width:\s*(\d+(?:\.\d+)?)px/.exec(consulta);
      const matches =
        (maximo ? largura <= Number(maximo[1]) : true) && (minimo ? largura >= Number(minimo[1]) : true);
      return { matches, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    }),
  );
}

async function montar(eventos: Evento[] = EVENTOS) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (endereco: string) => {
      const corpo = String(endereco).startsWith("/api/reunioes/calendario") ? eventos : [];
      return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
    }),
  );
  const tela = render(
    <ToastProvider>
      <CalendarioPage />
    </ToastProvider>,
  );
  // O fetch dos eventos resolve depois de montar.
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return tela;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(HOJE);
  navegacao.empurrou = [];
  perfil.participante = EU;
  naLargura(1440);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("com a chave desligada", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
  });

  it("o mês fica como hoje", async () => {
    const { container } = await montar();
    await screen.findByText("Comissão de Farmácia");

    expect(container.innerHTML).toMatchSnapshot();
  });

  it("a semana fica como hoje", async () => {
    const { container } = await montar();
    fireEvent.click(screen.getByRole("button", { name: /Semanal/ }));
    await screen.findByText("Comissão de Farmácia");

    expect(container.innerHTML).toMatchSnapshot();
  });

  it("no celular continua abrindo no mês, sem a faixa", async () => {
    naLargura(390);
    const { container } = await montar();

    expect(screen.getByTestId("dia-2026-11-20")).toBeTruthy();
    expect(container.querySelector("[data-faixa-do-topo]")).toBeNull();
  });
});

/** O evento do calendário pelo título, no mês ou na semana. */
function eventoNaGrade(titulo: string): HTMLElement {
  const link = screen.getByText(titulo).closest("a");
  if (!link) throw new Error(`sem link para ${titulo}`);
  return link;
}

describe("com a chave ligada, no computador", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("abre com a faixa do topo e uma só ação cheia, Agendar reunião", async () => {
    const { container } = await montar();

    const faixa = container.querySelector("[data-faixa-do-topo]") as HTMLElement;
    expect(faixa).toBeTruthy();
    expect(within(faixa).getByRole("heading", { level: 1, name: "Calendário" })).toBeTruthy();
    const cheios = Array.from(container.querySelectorAll("[data-variante='cheio']"));
    expect(cheios.map((b) => b.textContent?.trim())).toEqual(["Agendar reunião"]);
    expect(within(faixa).getByRole("button", { name: /Importar transcrição/ }).getAttribute("data-variante")).toBe(
      "contorno",
    );
  });

  it("no mês, cada evento leva o papel de quem vê", async () => {
    await montar();
    await screen.findByText("Comissão de Farmácia");

    expect(eventoNaGrade("Comissão de Farmácia").getAttribute("data-papel")).toBe("conduz");
    expect(eventoNaGrade("Reunião de Hotelaria").getAttribute("data-papel")).toBe("participa");
    expect(eventoNaGrade("Comissão de Controle de Infecção").getAttribute("data-papel")).toBe("precisa");
    expect(eventoNaGrade("Passagem de plantão").getAttribute("data-papel")).toBe("encerrada");
  });

  it("a legenda mostra os quatro papéis, com o texto de cada um", async () => {
    await montar();

    const legenda = screen.getByRole("list", { name: "Legenda do calendário" });
    const papeis = Array.from(legenda.querySelectorAll("[data-papel]")).map((i) => [
      i.getAttribute("data-papel"),
      i.closest("li")?.textContent?.trim(),
    ]);
    expect(papeis).toEqual([
      ["conduz", "Você conduz"],
      ["participa", "Você participa"],
      ["precisa", "Ata parada"],
      ["encerrada", "Já aconteceu"],
    ]);
  });
});
