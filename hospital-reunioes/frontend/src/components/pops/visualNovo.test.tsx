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
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { Pop } from "@/types";

import { BibliotecaPops, type BibliotecaItem } from "./BibliotecaPops";
import { ModuloDosPops } from "./ModuloDosPops";
import { PopsManager } from "./PopsManager";
import { SetoresManager } from "./SetoresManager";
import { UsuariosPopsManager } from "./UsuariosPopsManager";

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
let biblioteca: BibliotecaItem[] = [];

function publicado(parcial: Partial<BibliotecaItem> & { pop_id: string }): BibliotecaItem {
  return {
    codigo: "HSM_TI-001",
    nome: "Gestão de acesso MV",
    setor_id: "s-ti",
    setor_nome: "Tecnologia da Informação",
    setor_sigla: "TI",
    numero_versao: "1.0",
    criticidade: "ALTA",
    periodicidade_revisao: "1_ano",
    elaborador_nome: "Lucas",
    revisor_nome: "Ana",
    validador_nome: "Pedro",
    criado_em: null,
    elaboracao_concluida_em: null,
    revisao_aprovada_em: null,
    validacao_aprovada_em: null,
    publicado_em: "2026-11-30T12:00:00Z",
    ...parcial,
  };
}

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
  biblioteca = [
    publicado({ pop_id: "a" }),
    publicado({ pop_id: "b", codigo: "HSM_FAT-001", nome: "Faturamento", setor_id: "s-fat", setor_nome: "Faturamento", setor_sigla: "FAT" }),
    publicado({ pop_id: "c", codigo: "HSM_TI-002", nome: "Backup diário" }),
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body =
        url === "/api/pops"
          ? pops
          : url === "/api/pops/biblioteca"
            ? biblioteca
            : url === "/api/pops/setores"
              ? [{ id: "s-ti", nome: "Tecnologia da Informação", sigla: "TI" }]
              : url.startsWith("/api/pops/admin/usuarios")
                ? [
                    { id: "u1", nome_completo: "Ana", email: "ana@hsm.com", perfil_pop: "gerente", auth_user_id: "x", ativo: true },
                    { id: "u2", nome_completo: "Bia", email: "bia@hsm.com", perfil_pop: "coordenador", auth_user_id: null, ativo: true },
                  ]
                : [];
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

  it("o selo pinta pelo nivel_do_prazo quando o servidor manda", async () => {
    pops = [pop({ id: "a", nivel_do_prazo: 5 })];
    montarGestao();
    const tabela = await screen.findByRole("table", { name: "POPs do meu escopo" });
    expect(tabela.querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("5");
  });

  it("todos os selos da tela têm a mesma largura", async () => {
    montarGestao();
    const tabela = await screen.findByRole("table", { name: "POPs do meu escopo" });
    const larguras = [...tabela.querySelectorAll<HTMLElement>("[data-nivel]")].map((s) => s.style.width);
    expect(larguras).toHaveLength(2);
    expect(larguras[0]).not.toBe("");
    expect(new Set(larguras).size).toBe(1);
  });

  it("o botão da linha é de contorno e leva à etapa da pessoa", async () => {
    montarGestao();
    const tabela = await screen.findByRole("table", { name: "POPs do meu escopo" });
    const elaborar = within(tabela).getByRole("button", { name: "Elaborar" });
    expect(elaborar.className).toContain("border-[color:var(--cor-acao)]");
    fireEvent.click(elaborar);
    expect(push).toHaveBeenCalledWith("/pops/a/elaboracao");
  });

  it("nada tem ponta totalmente redonda", async () => {
    const { container } = montarGestao();
    await screen.findByRole("table", { name: "POPs do meu escopo" });
    expect(container.querySelector(".rounded-full")).toBeNull();
  });

  it("em 390 px cada POP vira cartão, sem tabela que role de lado, e os filtros ficam atrás do botão Filtros", async () => {
    naLargura(390);
    montarGestao();
    const lista = await screen.findByRole("list", { name: "POPs do meu escopo" });
    expect(screen.queryByRole("table")).toBeNull();
    expect(within(lista).getAllByRole("listitem")).toHaveLength(2);
    expect(lista.querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("0");

    expect(screen.queryByRole("group", { name: "Filtrar pela etapa" })).toBeNull();
    const filtros = screen.getByRole("button", { name: "Filtros" });
    fireEvent.click(filtros);
    expect(filtros.getAttribute("aria-expanded")).toBe("true");
    const grupo = screen.getByRole("group", { name: "Filtrar pela etapa" });
    fireEvent.click(within(grupo).getByRole("button", { name: "Publicado" }));
    expect(within(lista).getAllByRole("listitem")).toHaveLength(1);
  });
});

describe("Gestão de POPs com a chave desligada", () => {
  it("fica como hoje: a tabela antiga, os filtros à mostra e nenhum selo", async () => {
    visualNovo = false;
    naLargura(390);
    montarGestao();
    expect(await screen.findByText("Gestão de acesso MV")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
    expect(screen.getByRole("button", { name: "Todos" })).toBeTruthy();
    expect(document.querySelector("[data-nivel]")).toBeNull();
    expect(screen.getByRole("table")).toBeTruthy();
  });
});

function montarBiblioteca() {
  return render(
    <ToastProvider>
      <BibliotecaPops />
    </ToastProvider>,
  );
}

describe("Biblioteca no visual novo", () => {
  it("os grupos por Setor ficam neutros, com o contador de POPs", async () => {
    montarBiblioteca();
    await screen.findByRole("table", { name: "Faturamento · FAT" });
    const cabecalhos = [...document.querySelectorAll<HTMLElement>("[data-etapa]")];
    expect(cabecalhos.map((c) => c.getAttribute("data-etapa"))).toEqual(["neutro", "neutro"]);
    expect(cabecalhos.map((c) => c.textContent)).toEqual(["1Faturamento · FAT", "2Tecnologia da Informação · TI"]);
  });

  it("cada linha começa pelo selo, cinza porque o POP não tem prazo, e todos com a mesma largura", async () => {
    biblioteca[2] = { ...biblioteca[2], nivel_do_prazo: 1 };
    montarBiblioteca();
    const tabela = await screen.findByRole("table", { name: "Tecnologia da Informação · TI" });
    const linhas = within(tabela).getAllByRole("row").slice(1);
    const selos = linhas.map((l) => within(l).getAllByRole("cell")[0].querySelector<HTMLElement>("[data-nivel]"));
    expect(selos.map((s) => s?.getAttribute("data-nivel"))).toEqual(["0", "1"]);
    expect(selos.map((s) => s?.textContent)).toEqual(["Publicado", "Publicado"]);
    const larguras = [...document.querySelectorAll<HTMLElement>("[data-nivel]")].map((s) => s.style.width);
    expect(larguras).toHaveLength(3);
    expect(new Set(larguras).size).toBe(1);
  });

  it("a ficha abre pelo botão de contorno da linha", async () => {
    montarBiblioteca();
    const tabela = await screen.findByRole("table", { name: "Faturamento · FAT" });
    const ficha = within(tabela).getByRole("button", { name: "Ficha" });
    expect(ficha.className).toContain("border-[color:var(--cor-acao)]");
    fireEvent.click(ficha);
    expect(await screen.findByText("Datas de cada etapa")).toBeTruthy();
  });

  it("em 390 px cada POP vira cartão e nada tem ponta totalmente redonda", async () => {
    naLargura(390);
    const { container } = montarBiblioteca();
    await screen.findByRole("list", { name: "Faturamento · FAT" });
    expect(screen.queryByRole("table")).toBeNull();
    expect(container.querySelector(".rounded-full")).toBeNull();
  });
});

describe("Biblioteca com a chave desligada", () => {
  it("fica como hoje: o título do Setor e a tabela antiga, sem selo nem cabeçalho de grupo", async () => {
    visualNovo = false;
    montarBiblioteca();
    expect(await screen.findByRole("heading", { name: "Faturamento · FAT" })).toBeTruthy();
    expect(document.querySelector("[data-etapa]")).toBeNull();
    expect(document.querySelector("[data-nivel]")).toBeNull();
  });
});

describe("Setores e Acesso ao POPs no visual novo", () => {
  it("em 390 px os Setores viram cartão, com o Editar na largura toda", async () => {
    naLargura(390);
    const { container } = render(
      <ToastProvider>
        <SetoresManager />
      </ToastProvider>,
    );
    const lista = await screen.findByRole("list", { name: "Setores" });
    expect(screen.queryByRole("table")).toBeNull();
    expect(within(lista).getByRole("button", { name: "Editar" })).toBeTruthy();
    expect(container.querySelector(".rounded-full")).toBeNull();
  });

  it("no Acesso, quem tem login não ganha marca e só a exceção vira etiqueta", async () => {
    const { container } = render(
      <ToastProvider>
        <UsuariosPopsManager />
      </ToastProvider>,
    );
    const tabela = await screen.findByRole("table", { name: "Acesso ao POPs" });
    const [ana, bia] = within(tabela).getAllByRole("row").slice(1);
    expect(within(ana).getByText("Ativo").closest("[data-tom]")).toBeNull();
    expect(within(bia).getByText("Sem login").closest("[data-tom]")?.getAttribute("data-tom")).toBe("atencao");
    expect(within(bia).getByRole("button", { name: "Revogar" })).toBeTruthy();
    expect(container.querySelector(".rounded-full")).toBeNull();
  });
});

describe("Ponta redonda nas telas de elaboração e de leitura da Versão", () => {
  const CSS = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

  /** O corpo da regra com o seletor dado, ou nulo. */
  function regra(seletor: string): string | null {
    const i = CSS.indexOf(`${seletor} {`);
    if (i < 0) return null;
    return CSS.slice(i, CSS.indexOf("}", i));
  }

  it("as telas do módulo levam a marca dos POPs", () => {
    const { container } = render(
      <ModuloDosPops>
        <span className="rounded-full">Em revisão</span>
      </ModuloDosPops>,
    );
    expect(container.querySelector('[data-modulo="pops"] .rounded-full')).toBeTruthy();
  });

  it("com a chave ligada, o rounded-full do módulo ganha o raio de 8 px, menos o avatar", () => {
    const corpo = regra(':root[data-visual="hsm"] [data-modulo="pops"] .rounded-full:not([role="img"])');
    expect(corpo).toContain("border-radius: var(--raio-pequeno)");
  });
});
