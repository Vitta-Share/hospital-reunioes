/**
 * @vitest-environment jsdom
 */

/**
 * A aba Organograma do Super admin (issue #2607, ADR 0126).
 *
 * A tela mostra a árvore com os Líderes (com cargo, nunca o papel de acesso),
 * os Setores fora do organograma, a marca e o registro; manda cada mudança à
 * rota certa e mostra o motivo da recusa do backend. O gate (403) mora no
 * backend e no layout do Admin.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

import OrganogramaPage from "./page";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ token: "token-de-teste", loading: false }),
}));

type Chamada = {
  endereco: string;
  metodo: string;
  corpo: Record<string, unknown> | null;
};

const ARVORE = {
  setores: [
    {
      id: "dir",
      nome: "Diretoria",
      ativo: true,
      responde_a_id: null,
      visao_liberada: false,
      no_organograma: true,
      pessoas_lotadas: 0,
      lideres: [],
    },
    {
      id: "enf",
      nome: "Enfermagem",
      ativo: true,
      responde_a_id: "dir",
      visao_liberada: true,
      no_organograma: true,
      pessoas_lotadas: 1,
      lideres: [
        { id: "P1", nome_completo: "Bruno Reis", cargo: "Enfermeiro chefe" },
      ],
    },
    {
      id: "farm",
      nome: "Farmácia",
      ativo: true,
      responde_a_id: null,
      visao_liberada: false,
      no_organograma: false,
      pessoas_lotadas: 0,
      lideres: [],
    },
  ],
  marcados: [],
};

const REGISTRO = [
  {
    id: 2,
    created_at: "2026-12-02T10:00:00Z",
    tipo: "setor_movido",
    alvo: "enf",
    antes: { responde_a_id: null },
    depois: { responde_a_id: "dir" },
    autor_nome: "Ana Admin",
    alvo_nome: "Enfermagem",
    nomes: { dir: "Diretoria" },
  },
];

const PREVIA = {
  unidades: [
    {
      chave: "RAIZ",
      nome: "DIRETORIA",
      responde_a: null,
      setor_id: "dir",
      setor_nome: "Diretoria",
      sugestoes: [],
      visao_liberada: true,
      lideres: [{ id: "P1", nome_completo: "Bruno Reis" }],
      lideres_sem_cadastro: ["Pessoa Fantasma"],
    },
    {
      chave: "POSTO",
      nome: "Posto de Enfermagem 1",
      responde_a: "RAIZ",
      setor_id: null,
      setor_nome: null,
      sugestoes: [{ id: "enf", nome: "Enfermagem" }],
      visao_liberada: false,
      lideres: [],
      lideres_sem_cadastro: [],
    },
  ],
  trocas: [
    {
      participante_id: "P2",
      nome_completo: "Caio Melo",
      de: "Enfermagem",
      para: "Diretoria",
    },
  ],
  pessoas_sem_casamento: ["Zé Ninguém"],
  pessoas_repetidas: ["Dora Lima"],
  setores_fora: [{ id: "farm", nome: "Farmácia" }],
};

function corpoDaChamada(
  body: BodyInit | null | undefined,
): Record<string, unknown> | null {
  if (!body) return null;
  if (body instanceof FormData) {
    const campos: Record<string, unknown> = {};
    body.forEach((valor, chave) => {
      campos[chave] =
        typeof valor === "string" ? JSON.parse(valor) : (valor as File).name;
    });
    return campos;
  }
  return JSON.parse(String(body));
}

const LARA = { id: "L01", nome_completo: "Lara Líder", cargo: "Diretora" };
const ANA = { id: "A01", nome_completo: "Ana UTI", cargo: "Enfermeira" };

const RESUMO_DA_LARA = {
  pessoa: LARA,
  ve_hospital_inteiro: false,
  tem_equipe: true,
  setores: [
    {
      id: "dir",
      nome: "Diretoria",
      responde_a_id: null,
      lideres: [LARA],
      pessoas: [],
    },
    {
      id: "uti",
      nome: "UTI",
      responde_a_id: "dir",
      lideres: [],
      pessoas: [ANA],
    },
  ],
  contagens: { pendencias: 2, rotinas: 1, definicoes_processo: 3 },
};

function montar(
  recusa?: { endereco: string; detail: string },
  respostas: Record<string, unknown> = {},
) {
  const chamadas: Chamada[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (endereco: string, init?: RequestInit) => {
      const metodo = init?.method ?? "GET";
      chamadas.push({ endereco, metodo, corpo: corpoDaChamada(init?.body) });
      if (recusa && endereco === recusa.endereco && metodo !== "GET") {
        return {
          ok: false,
          status: 422,
          json: async () => ({ detail: recusa.detail }),
        } as unknown as Response;
      }
      const corpo =
        endereco in respostas
          ? respostas[endereco]
          : endereco === "/api/admin/organograma"
            ? ARVORE
            : endereco === "/api/admin/organograma/registro"
              ? REGISTRO
              : endereco === "/api/admin/organograma/importacao/previa"
                ? PREVIA
              : { ok: true };
      return {
        ok: true,
        status: 200,
        json: async () => corpo,
      } as unknown as Response;
    }),
  );
  render(
    <ToastProvider>
      <OrganogramaPage />
    </ToastProvider>,
  );
  return chamadas;
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("aba Organograma", () => {
  it("mostra a árvore com o Líder e o cargo, e a Farmácia fora do organograma", async () => {
    montar();

    const enfermagem = await screen.findByRole("article", {
      name: "Enfermagem",
    });
    expect(
      within(enfermagem).getByText("Bruno Reis, Enfermeiro chefe"),
    ).toBeTruthy();
    expect(within(enfermagem).getByText("Visão liberada")).toBeTruthy();
    const fora = screen
      .getByRole("heading", { name: "Fora do organograma" })
      .closest("section") as HTMLElement;
    expect(
      within(fora).getByRole("article", { name: "Farmácia" }),
    ).toBeTruthy();
    expect(
      within(fora).queryByRole("article", { name: "Enfermagem" }),
    ).toBeNull();
  });

  it("o registro diz quem, o que e o antes e o depois em palavras", async () => {
    montar();

    expect(
      await screen.findByText("Mudou o Setor de cima: Enfermagem"),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /Ana Admin em .*Antes: nenhum \(topo\)\.\s*Depois: Diretoria\./,
      ),
    ).toBeTruthy();
  });

  it("liberar esta e as de baixo manda a subárvore", async () => {
    const chamadas = montar();

    const diretoria = await screen.findByRole("article", { name: "Diretoria" });
    fireEvent.click(
      within(diretoria).getByRole("button", {
        name: "Liberar esta e as de baixo",
      }),
    );

    await waitFor(() =>
      expect(chamadas).toContainEqual({
        endereco: "/api/admin/organograma/setores/dir/visao",
        metodo: "PUT",
        corpo: { liberada: true, com_os_de_baixo: true },
      }),
    );
  });

  it("tirar Líder chama a rota do Líder no Setor", async () => {
    const chamadas = montar();

    const enfermagem = await screen.findByRole("article", {
      name: "Enfermagem",
    });
    fireEvent.click(within(enfermagem).getByRole("button", { name: "Tirar" }));

    await waitFor(() =>
      expect(chamadas).toContainEqual({
        endereco: "/api/admin/organograma/setores/enf/lideres/P1",
        metodo: "DELETE",
        corpo: null,
      }),
    );
  });

  it("mostra o motivo da recusa do backend", async () => {
    montar({
      endereco: "/api/admin/organograma/setores/dir/desativar",
      detail:
        "Este Setor tem Setor ativo abaixo dele. Mova ou desative os de baixo antes.",
    });

    const diretoria = await screen.findByRole("article", { name: "Diretoria" });
    fireEvent.click(
      within(diretoria).getByRole("button", { name: "Desativar" }),
    );

    expect(
      await screen.findByText(
        "Este Setor tem Setor ativo abaixo dele. Mova ou desative os de baixo antes.",
      ),
    ).toBeTruthy();
  });

  it("a prévia lista quem aparece em mais de uma unidade e não troca de Setor", async () => {
    montar();

    const arquivo = new File(["xlsx"], "organograma.xlsx");
    fireEvent.change(await screen.findByLabelText("Planilha do organograma"), {
      target: { files: [arquivo] },
    });

    const previa = (
      await screen.findByRole("heading", { name: "Prévia da importação" })
    ).closest("section") as HTMLElement;
    const bloco = within(previa)
      .getByRole("heading", {
        name: "Pessoas em mais de uma unidade (não trocam de Setor)",
      })
      .closest("div") as HTMLElement;
    expect(
      within(bloco)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Dora Lima"]);
  });

  it("importar mostra a prévia sem gravar e o Gravar manda as escolhas", async () => {
    const chamadas = montar();

    const arquivo = new File(["xlsx"], "organograma.xlsx");
    fireEvent.change(await screen.findByLabelText("Planilha do organograma"), {
      target: { files: [arquivo] },
    });

    const previa = (
      await screen.findByRole("heading", { name: "Prévia da importação" })
    ).closest("section") as HTMLElement;
    expect(
      chamadas.filter((c) => c.endereco.includes("/importacao/gravar")),
    ).toEqual([]);
    expect(within(previa).getByText("Casa com Diretoria")).toBeTruthy();
    expect(
      within(previa).getByText(
        "Líder sem cadastro, fica de fora: Pessoa Fantasma",
      ),
    ).toBeTruthy();
    expect(
      within(previa).getByText("Caio Melo, de Enfermagem para Diretoria"),
    ).toBeTruthy();
    expect(within(previa).getByText("Zé Ninguém")).toBeTruthy();
    expect(within(previa).getByText("Farmácia")).toBeTruthy();

    const gravar = within(previa).getByRole("button", {
      name: "Gravar",
    }) as HTMLButtonElement;
    expect(gravar.disabled).toBe(true);
    fireEvent.click(within(previa).getByLabelText("Casar com Enfermagem"));
    fireEvent.click(
      within(previa).getByLabelText("Visão liberada em DIRETORIA"),
    );
    fireEvent.click(gravar);

    await waitFor(() =>
      expect(chamadas).toContainEqual({
        endereco: "/api/admin/organograma/importacao/gravar",
        metodo: "POST",
        corpo: {
          arquivo: "organograma.xlsx",
          escolhas: {
            casar: { POSTO: "enf" },
            visao: { RAIZ: false, POSTO: false },
          },
        },
      }),
    );
  });

  describe("Ver como", () => {
    async function verComo(resumo: unknown, pessoa = LARA) {
      const chamadas = montar(undefined, {
        "/api/admin/organograma/pessoas?q=La": [pessoa],
        [`/api/admin/organograma/pessoas/${pessoa.id}/ver-como`]: resumo,
      });
      const secao = (
        await screen.findByRole("heading", { name: "Ver como" })
      ).closest("section") as HTMLElement;
      fireEvent.change(
        within(secao).getByRole("searchbox", { name: "Ver como a pessoa" }),
        {
          target: { value: "La" },
        },
      );
      fireEvent.click(
        await within(secao).findByRole("button", {
          name: pessoaComCargo(pessoa),
        }),
      );
      return { chamadas, secao };
    }

    function pessoaComCargo(p: { nome_completo: string; cargo: string }) {
      return `${p.nome_completo}, ${p.cargo}`;
    }

    it("mostra os Setores, a Equipe com cargo e Setor e as contagens da pessoa", async () => {
      const { chamadas, secao } = await verComo(RESUMO_DA_LARA);

      expect(
        await within(secao).findByText("Ana UTI, Enfermeira (UTI)"),
      ).toBeTruthy();
      expect(
        within(secao).getByText("Setores da Equipe: Diretoria, UTI"),
      ).toBeTruthy();
      expect(within(secao).getByText("2 Pendências")).toBeTruthy();
      expect(within(secao).getByText("1 Rotina")).toBeTruthy();
      expect(within(secao).getByText("3 Definições de processo")).toBeTruthy();
      expect(
        within(secao).getByText("Não tem a marca do hospital inteiro."),
      ).toBeTruthy();
      expect(chamadas.map((c) => c.endereco)).toContain(
        "/api/admin/organograma/pessoas/L01/ver-como",
      );
    });

    it("diz que a pessoa sem Setor liberado não tem Equipe", async () => {
      const { secao } = await verComo(
        { ...RESUMO_DA_LARA, pessoa: ANA, tem_equipe: false, setores: [] },
        ANA,
      );

      expect(
        await within(secao).findByText("Ana UTI não tem Equipe."),
      ).toBeTruthy();
    });

    it("diz quando a pessoa não tem acesso às Reuniões", async () => {
      const { secao } = await verComo({ ...RESUMO_DA_LARA, contagens: null });

      expect(
        await within(secao).findByText(
          "Sem acesso às Reuniões: não vê Pendências, Rotinas nem Definições de processo.",
        ),
      ).toBeTruthy();
    });
  });

  it("os textos da tela não têm travessão nem meia-risca", () => {
    const fonte = readFileSync(join(__dirname, "page.tsx"), "utf-8");

    expect(fonte).not.toMatch(/[–—]/);
  });
});
