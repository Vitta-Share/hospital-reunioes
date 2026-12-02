/**
 * @vitest-environment jsdom
 */

/**
 * POPs no design system (issue #2412, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, a Gestão e a Biblioteca usam a tabela do
 * design system com o selo de situação na primeira coluna; os grupos por
 * Setor da Biblioteca ficam neutros. O módulo não tem prazo: o selo fica
 * cinza (nível 0), a menos que o servidor mande o `nivel_do_prazo`. Com a
 * chave desligada, as telas ficam como hoje.
 *
 * O jsdom não tem `matchMedia` nem layout: a largura da tela é a consulta de
 * mídia dublada, e "não rola de lado" é não sobrar tabela larga na árvore.
 * A cor é conferida pelo `data-nivel` e pelo `data-etapa`, nunca pela classe.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { Pop } from "@/types";

import { PopsManager } from "./PopsManager";

let visualNovo = true;

vi.mock("@/hooks/useVisualNovo", () => ({
  useVisualNovo: () => visualNovo,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "tok", userId: "U_1", userEmail: null, loading: false }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "P_LUCAS", nome_completo: "Lucas", email: "lucas@hsm.com", perfil_pop: "superadmin" },
    loading: false,
  }),
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function pop(parcial: Partial<Pop> & { id: string }): Pop {
  return {
    codigo: "HSM_TI-001",
    nome: "Gestão de acesso MV",
    setor_id: "s-ti",
    setor_nome: "Tecnologia da Informação",
    setor_sigla: "TI",
    criticidade: "MEDIA",
    base_normativa: null,
    periodicidade_revisao: "1_ano",
    prazo_elaboracao_dias: 15,
    prazo_revisao_dias: 30,
    elaborador_id: "P_LUCAS",
    revisor_id: "P_REV",
    validador_id: "P_VAL",
    criado_por: "P_SUPER",
    created_at: null,
    versao: { id: `v-${parcial.id}`, numero_versao: "1.0", estado: "EM_ELABORACAO" },
    ...parcial,
  } as Pop;
}

let pops: unknown[] = [];

/** A tela com a largura dada: o `matchMedia` que o jsdom não tem, dublado. */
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
  visualNovo = true;
  naLargura(1440);
  pops = [
    pop({ id: "a", codigo: "HSM_TI-001", nome: "Gestão de acesso MV" }),
    pop({
      id: "b",
      codigo: "HSM_TI-002",
      nome: "Backup diário",
      versao: { id: "v-b", numero_versao: "2.0", estado: "PUBLICADO" },
    }),
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = url === "/api/pops" ? pops : [];
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

function montarGestao() {
  return render(
    <ToastProvider>
      <PopsManager />
    </ToastProvider>,
  );
}

describe("Gestão de POPs no visual novo", () => {
  it("cada linha começa pelo selo de situação, cinza quando o POP não tem prazo", async () => {
    montarGestao();
    const tabela = await screen.findByRole("table", { name: "POPs do meu escopo" });
    const linhas = within(tabela).getAllByRole("row").slice(1);
    expect(linhas).toHaveLength(2);

    const primeira = within(linhas[0]).getAllByRole("cell")[0];
    const selo = primeira.querySelector("[data-nivel]");
    expect(selo?.getAttribute("data-nivel")).toBe("0");
    expect(selo?.textContent).toBe("Em elaboração");

    const segunda = within(linhas[1]).getAllByRole("cell")[0];
    expect(segunda.querySelector("[data-nivel]")?.textContent).toBe("Publicado");
  });
});
