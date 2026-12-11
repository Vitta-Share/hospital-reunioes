/**
 * @vitest-environment jsdom
 */

/**
 * A tela Nova reunião da Secretária pré-preenchida pelo link (issue #761).
 *
 * O Calendário deixou de abrir o modal para a Secretária e a traz para cá com a
 * data e a hora do dia ou do slot clicado. A tela lê as duas da URL, ignora
 * valor inválido e não quebra o `?edit=`, que carrega a reunião do banco.
 */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { apareceComoFoiEscrito } from "@/lib/caixa-alta";

import NovaReuniaoSecretaria from "./page";

const url = vi.hoisted(() => ({ params: new URLSearchParams() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => url.params,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "tok" } } }) },
  }),
}));

const REUNIAO_EXISTENTE = {
  id_reuniao: "RD_1",
  titulo: "Diretoria de outubro",
  data: "2026-10-15",
  hora_inicio: "09:00:00",
  hora_fim: null,
  tipo: "Diretoria",
  objetivo: null,
  facilitador_id: "P_FACIL",
  participantes_programada: [],
  local: "Sala 3 do anexo",
};

function montar(query: string) {
  url.params = new URLSearchParams(query);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (endereco: string) => {
      const corpo = endereco.startsWith("/api/reunioes/") ? REUNIAO_EXISTENTE : [];
      return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
    }),
  );
  return render(
    <ToastProvider>
      <NovaReuniaoSecretaria />
    </ToastProvider>,
  );
}

function campoData() {
  return screen.getByLabelText(/^Data/) as HTMLInputElement;
}

function campoInicio() {
  return screen.getByLabelText(/^Início/) as HTMLInputElement;
}

beforeEach(() => {
  url.params = new URLSearchParams();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Nova reunião pré-preenchida pelo link", () => {
  it("abre com a data e a hora que vieram do Calendário", async () => {
    montar("data=2026-11-20&hora=14:30");

    await waitFor(() => expect(campoData().value).toBe("2026-11-20"));
    expect(campoInicio().value).toBe("14:30");
  });

  it("só com a data, o início fica vazio", async () => {
    montar("data=2026-11-20");

    await waitFor(() => expect(campoData().value).toBe("2026-11-20"));
    expect(campoInicio().value).toBe("");
  });

  it.each([
    ["data=20/11/2026&hora=14:30", "", "14:30"],
    ["data=2026-13-45&hora=14:30", "", "14:30"],
    ["data=2026-11-20&hora=25:00", "2026-11-20", ""],
    ["data=2026-11-20&hora=abc", "2026-11-20", ""],
  ])("ignora valor inválido na URL (%s)", async (query, dataEsperada, horaEsperada) => {
    montar(query);

    expect(campoData().value).toBe(dataEsperada);
    expect(campoInicio().value).toBe(horaEsperada);
  });

  it("o ?edit= continua carregando a reunião do banco", async () => {
    montar("edit=RD_1");

    await waitFor(() => expect(campoData().value).toBe("2026-10-15"));
    expect(campoInicio().value).toBe("09:00");
    expect((screen.getByDisplayValue("Diretoria de outubro") as HTMLInputElement).value).toBe("Diretoria de outubro");
  });
});

describe("o local na edição (issue #2458)", () => {
  it("o ?edit= traz o local salvo, mesmo o escrito em Outro", async () => {
    montar("edit=RD_1");
    const campo = (await screen.findByLabelText(/Qual local/)) as HTMLInputElement;
    expect(campo.value).toBe("Sala 3 do anexo");
  });
});

describe("o nome do facilitador aparece como foi escrito (ADR 0080)", () => {
  it("o botão do seletor fica em caixa alta, o nome dentro dele não", async () => {
    url.params = new URLSearchParams("edit=RD_1");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (endereco: string) => {
        const corpo = endereco.startsWith("/api/reunioes/")
          ? REUNIAO_EXISTENTE
          : endereco.includes("access_profile=super_admin")
            ? [{ id: "P_FACIL", nome_completo: "Ana de Souza", cargo: null }]
            : [];
        return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
      }),
    );
    render(
      <ToastProvider>
        <NovaReuniaoSecretaria />
      </ToastProvider>,
    );

    const nome = await screen.findByText("Ana de Souza");
    expect(apareceComoFoiEscrito(nome)).toBe(true);
  });
});

describe("o setor da reunião (issue #1861)", () => {
  type Chamada = { endereco: string; metodo: string; corpo: unknown };

  function montarAgendamento() {
    // O jsdom não implementa `scrollIntoView`, que o `Select` da casa chama ao abrir.
    Element.prototype.scrollIntoView = vi.fn();
    url.params = new URLSearchParams("data=2026-11-20");
    const chamadas: Chamada[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (endereco: string, init?: RequestInit) => {
        chamadas.push({
          endereco,
          metodo: init?.method ?? "GET",
          corpo: init?.body ? JSON.parse(String(init.body)) : null,
        });
        const corpo =
          endereco === "/api/participantes/setores"
            ? ["Faturamento", "UTI Adulto"]
            : endereco.includes("access_profile=super_admin")
              ? [{ id: "P_FACIL", nome_completo: "Ana de Souza", cargo: null }]
              : endereco === "/api/reunioes/agendar"
                ? { id_reuniao: "RD_NOVA" }
                : [];
        return { ok: true, status: 200, json: async () => corpo } as unknown as Response;
      }),
    );
    render(
      <ToastProvider>
        <NovaReuniaoSecretaria />
      </ToastProvider>,
    );
    return chamadas;
  }

  async function preencherTituloEFacilitador() {
    fireEvent.change(screen.getByPlaceholderText(/Reunião de Diretoria/), {
      target: { value: "Reunião da UTI" },
    });
    fireEvent.click(await screen.findByText("Selecione um facilitador"));
    fireEvent.click(await screen.findByText("Ana de Souza"));
  }

  async function escolherLocal(nome: string) {
    fireEvent.click(screen.getByLabelText(/^Local/));
    fireEvent.click(await screen.findByRole("option", { name: nome }));
  }

  async function escolherSetor() {
    fireEvent.click(screen.getByLabelText(/^Setor/));
    fireEvent.click(await screen.findByRole("option", { name: "Faturamento" }));
  }

  const agendamentos = (chamadas: Chamada[]) =>
    chamadas.filter((c) => c.endereco === "/api/reunioes/agendar" && c.metodo === "POST");

  it("a Secretária escolhe o setor e ele vai no agendamento", async () => {
    const chamadas = montarAgendamento();
    await preencherTituloEFacilitador();

    fireEvent.click(screen.getByLabelText(/^Setor/));
    fireEvent.click(await screen.findByRole("option", { name: "UTI Adulto" }));
    await escolherLocal("Auditório");
    fireEvent.click(screen.getByRole("button", { name: /Agendar reunião/ }));

    await waitFor(() => expect(agendamentos(chamadas)).toHaveLength(1));
    expect(agendamentos(chamadas)[0].corpo).toMatchObject({ setor: "UTI Adulto" });
  });

  it("sem setor, a tela recusa e não agenda", async () => {
    const chamadas = montarAgendamento();
    await preencherTituloEFacilitador();

    fireEvent.click(screen.getByRole("button", { name: /Agendar reunião/ }));

    expect(await screen.findByText(/Escolha o setor da reunião/)).toBeTruthy();
    expect(agendamentos(chamadas)).toHaveLength(0);
  });

  describe("o local da reunião (issue #2458)", () => {
    it("a Secretária escolhe o local e ele vai no agendamento", async () => {
      const chamadas = montarAgendamento();
      await preencherTituloEFacilitador();
      await escolherSetor();

      await escolherLocal("Sala de reuniões da Diretoria");
      fireEvent.click(screen.getByRole("button", { name: /Agendar reunião/ }));

      await waitFor(() => expect(agendamentos(chamadas)).toHaveLength(1));
      expect(agendamentos(chamadas)[0].corpo).toMatchObject({ local: "Sala de reuniões da Diretoria" });
    });

    it("em Outro, ela escreve o local e é ele que vai", async () => {
      const chamadas = montarAgendamento();
      await preencherTituloEFacilitador();
      await escolherSetor();

      await escolherLocal("Outro");
      fireEvent.change(screen.getByLabelText(/Qual local/), { target: { value: " Sala 3 do anexo " } });
      fireEvent.click(screen.getByRole("button", { name: /Agendar reunião/ }));

      await waitFor(() => expect(agendamentos(chamadas)).toHaveLength(1));
      expect(agendamentos(chamadas)[0].corpo).toMatchObject({ local: "Sala 3 do anexo" });
    });

    it("sem local, a tela recusa e não agenda", async () => {
      const chamadas = montarAgendamento();
      await preencherTituloEFacilitador();
      await escolherSetor();

      fireEvent.click(screen.getByRole("button", { name: /Agendar reunião/ }));

      expect(await screen.findByText(/Escolha o local da reunião/)).toBeTruthy();
      expect(agendamentos(chamadas)).toHaveLength(0);
    });

    it("em Outro sem texto, a tela recusa e não agenda", async () => {
      const chamadas = montarAgendamento();
      await preencherTituloEFacilitador();
      await escolherSetor();

      await escolherLocal("Outro");
      fireEvent.click(screen.getByRole("button", { name: /Agendar reunião/ }));

      expect(await screen.findByText(/Escolha o local da reunião/)).toBeTruthy();
      expect(agendamentos(chamadas)).toHaveLength(0);
    });
  });
});
