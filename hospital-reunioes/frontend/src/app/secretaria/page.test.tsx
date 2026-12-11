/**
 * @vitest-environment jsdom
 */

/**
 * O início da Secretária no design system (issue #2415, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, as reuniões agendadas viram a fila do
 * design system: um grupo pela etapa ("Próximas", em andamento), um selo por
 * linha à esquerda, cinza porque a reunião agendada não tem prazo, e o botão
 * de contorno. Com a chave desligada, a tela é a de hoje.
 */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

const navegacao = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navegacao.push, replace: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "tok" } } }) },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "P_SEC", nome_completo: "Ana Souza", access_profile: "secretaria" },
    loading: false,
    error: null,
  }),
}));

import SecretariaHome from "./page";

const REUNIOES = [
  {
    id_reuniao: "R2",
    data: "2026-12-14",
    hora_inicio: "14:00:00",
    hora_fim: "15:00:00",
    tipo: "Diretoria",
    titulo: "Diretoria de dezembro",
    objetivo: null,
    status_ata: "PROGRAMADA",
    facilitador_id: "P_FACIL",
    criada_por: "P_SEC",
    participantes: [],
  },
  {
    id_reuniao: "R1",
    data: "2026-12-10",
    hora_inicio: "09:00:00",
    tipo: "Comitê",
    titulo: "Comitê de qualidade",
    objetivo: null,
    status_ata: "PROGRAMADA",
    facilitador_id: "P_FACIL",
    criada_por: null,
    participantes: [],
  },
];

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

async function abrir() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const corpo = url.startsWith("/api/reunioes/calendario")
        ? REUNIOES
        : [{ id: "P_FACIL", nome_completo: "Carla Mendes" }, { id: "P_SEC", nome_completo: "Ana Souza" }];
      return new Response(JSON.stringify(corpo), { status: 200 });
    }),
  );
  await act(async () => {
    render(
      <ToastProvider>
        <SecretariaHome />
      </ToastProvider>,
    );
  });
  await screen.findByText("Comitê de qualidade");
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  navegacao.push.mockReset();
});

describe("com a chave do visual novo ligada", () => {
  it("as reuniões ficam no grupo Próximas, pela etapa, com um selo cinza por linha", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();

    const grupo = document.querySelector("[data-etapa]") as HTMLElement;
    expect(grupo.getAttribute("data-etapa")).toBe("em-andamento");
    expect(grupo.textContent).toContain("Próximas");
    expect(grupo.textContent).toContain("2");

    const linhas = [...document.querySelectorAll("li")];
    expect(linhas.map((l) => l.querySelectorAll("[data-nivel]").length)).toEqual([1, 1]);
    expect(linhas.map((l) => l.querySelector("[data-nivel]")?.getAttribute("data-nivel"))).toEqual(["0", "0"]);
    expect(linhas[0].textContent).toContain("Comitê de qualidade");
    expect(linhas[0].querySelector("[data-nivel]")?.textContent).toBe("10/12, 09:00");
  });

  it("o botão de contorno da linha leva à edição da reunião", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();

    const linha = screen.getByText("Diretoria de dezembro").closest("li") as HTMLElement;
    const editar = within(linha).getByRole("button", { name: "Editar" });
    expect(editar.getAttribute("data-acao")).toBe("contorno");
    fireEvent.click(editar);
    expect(navegacao.push).toHaveBeenCalledWith("/secretaria/nova?edit=R2");
  });

  it("o cancelamento fica nas outras ações da linha", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    naLargura(1440);
    await abrir();

    fireEvent.click(screen.getByRole("button", { name: "Mais ações: Diretoria de dezembro" }));
    expect(screen.getByRole("button", { name: "Cancelar reunião" })).toBeTruthy();
  });
});

describe("com a chave do visual novo desligada", () => {
  it("a tela é a de hoje", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    naLargura(1440);
    await abrir();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Olá");
    expect(document.querySelector("[data-nivel]")).toBeNull();
    expect(document.querySelector("[data-etapa]")).toBeNull();
  });
});
