/**
 * @vitest-environment jsdom
 */

/**
 * A fiação do contador de novidades na casca do app (issue #487, PRD #470).
 *
 * Este arquivo existe por causa de um teste vácuo por AUSÊNCIA, achado na
 * review: as peças do contador tinham teste (a régua, o hook, o distintivo em
 * cada menu), e mesmo assim dava para apagar a chamada do hook e as três
 * passagens de prop daqui que a suíte inteira do frontend continuava verde. O
 * distintivo estaria morto em produção sem um vermelho sequer, porque nenhum
 * teste montava a casca de verdade: o único que a tocava (`app/ouvidoria/
 * layout.test.tsx`) mocka o `AppShell` inteiro.
 *
 * O que se prova aqui é só a ligação: um perfil da Ouvidoria, uma resposta do
 * servidor com um total, e o número aparecendo nas TRÊS superfícies de menu que
 * a casca monta (o menu lateral do desktop, a gaveta do celular e a barra
 * inferior), com UMA ida ao servidor para as três.
 *
 * `Header` e `Footer` entram dublados porque são vizinhos de layout e não fazem
 * parte da fiação: montá-los de verdade traria os `fetch` das notificações para
 * dentro deste teste. O `MobileDrawer` também, e por um motivo que muda o que o
 * teste alcança: fechado ele existe no DOM mas com a gaveta invisível, e o
 * dublê a deixa sempre montada, que é o estado em que o ouvidor a olha.
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { CSS_DO_ORCAMENTO } from "@/lib/ouvidoria/atalhos";
import { AppShell } from "./AppShell";
import { esquecerNovidades } from "@/hooks/useNovidadesOuvidoria";
import { esquecerContadoresDoMenu } from "@/hooks/useContadoresDoMenu";

const rota = vi.hoisted(() => ({ atual: "/dashboard" }));
const sessao = vi.hoisted(() => ({
  participante: null as CurrentParticipante | null,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => rota.atual,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: sessao.participante,
    loading: false,
    error: null,
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "tok-123" } },
      }),
    },
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <header />,
}));

vi.mock("@/components/layout/Footer", () => ({
  Footer: () => <footer />,
}));

vi.mock("@/components/layout/MobileDrawer", () => ({
  MobileDrawer: ({
    children,
    open,
  }: {
    children: React.ReactNode;
    open: boolean;
  }) => <div data-gaveta={open ? "aberta" : "fechada"}>{children}</div>,
}));

let buscar: ReturnType<typeof vi.fn>;

function resposta(corpo: unknown) {
  return { ok: true, status: 200, json: async () => corpo } as Response;
}

beforeEach(() => {
  esquecerNovidades();
  buscar = vi.fn(async () => resposta({ total: 7, degradado: [] }));
  vi.stubGlobal("fetch", buscar);
});

afterEach(() => {
  cleanup();
  esquecerNovidades();
  vi.unstubAllGlobals();
  sessao.participante = null;
  rota.atual = "/dashboard";
});

/**
 * Monta a casca fora do `act` e devolve o DOM do PRIMEIRO commit, antes de
 * qualquer passive effect.
 *
 * O `render` do testing-library só devolve a tela depois dos efeitos, e é
 * exatamente entre o commit e o primeiro efeito que o vazamento desta rodada
 * acontecia: o `useState` semeia com o valor guardado no módulo, e a guarda de
 * perfil mora no efeito. Um quadro é pouco tempo, mas é tempo suficiente para
 * pintar o número no DOM e no `aria-label` de quem não podia vê-lo.
 */
function primeiroQuadroDaCasca(): HTMLElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const raiz = createRoot(container);
  // O React marca o ambiente de teste para exigir `act`; aqui a montagem é
  // deliberadamente crua, para o DOM poder ser lido antes dos efeitos.
  const ambiente = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const eraAmbienteDeAct = ambiente.IS_REACT_ACT_ENVIRONMENT;
  ambiente.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    flushSync(() => {
      raiz.render(
        <AppShell userName="Sofia Secretaria">
          <p>conteúdo</p>
        </AppShell>
      );
    });
  } finally {
    ambiente.IS_REACT_ACT_ENVIRONMENT = eraAmbienteDeAct;
  }
  return container;
}

/** Os itens Ouvidoria de todos os menus que a casca montou. */
function itensDaOuvidoria(): HTMLElement[] {
  return screen
    .getAllByRole("navigation")
    .map((menu) =>
      within(menu)
        .getAllByRole("link")
        .find((link) => link.textContent?.includes("Ouvidoria"))
    )
    .filter((item): item is HTMLElement => item !== undefined);
}

function comAppShell() {
  return render(
    <AppShell userName="Marta Ouvidora">
      <p>conteúdo</p>
    </AppShell>
  );
}

describe("AppShell liga o contador de novidades aos menus", () => {
  it("o total do servidor chega às três superfícies de menu", async () => {
    sessao.participante = {
      id: "p1",
      nome_completo: "Marta Ouvidora",
      email: "marta@hsm",
      access_profile: null,
      perfil_ouvidoria: "ouvidor",
    };

    comAppShell();

    await waitFor(() => {
      const itens = itensDaOuvidoria();
      // Menu lateral do desktop, gaveta do celular e barra inferior.
      expect(itens).toHaveLength(3);
      for (const item of itens) {
        expect(within(item).getByRole("status").textContent).toBe("7");
      }
    });
    expect(buscar).toHaveBeenCalledWith(
      "/api/ouvidoria/novidades",
      expect.anything()
    );
    // Uma pergunta ao servidor para os três menus: a casca busca, os menus
    // recebem. Três buscas seriam três vezes o custo pela mesma resposta.
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it("a contagem de quem saiu não chega ao primeiro quadro de quem entrou", async () => {
    // A troca de conta na mesma aba: o logout do app é navegação do cliente,
    // então o módulo do contador sobrevive ao próximo login.
    sessao.participante = {
      id: "p1",
      nome_completo: "Marta Ouvidora",
      email: "marta@hsm",
      access_profile: null,
      perfil_ouvidoria: "ouvidor",
    };
    comAppShell();
    await waitFor(() =>
      expect(itensDaOuvidoria()[0].querySelector("[role=status]")?.textContent).toBe("7")
    );
    cleanup();

    sessao.participante = {
      id: "p2",
      nome_completo: "Sofia Secretaria",
      email: "sofia@hsm",
      access_profile: "secretaria",
      perfil_ouvidoria: null,
    };
    const quadro = primeiroQuadroDaCasca();

    expect(quadro.querySelectorAll("[role=status]")).toHaveLength(0);
    expect(quadro.textContent).not.toContain("7 novidades na Ouvidoria");
  });

  it("sem Perfil da Ouvidoria, nenhum menu ganha distintivo e nada é perguntado", async () => {
    sessao.participante = {
      id: "p2",
      nome_completo: "Sofia Secretaria",
      email: "sofia@hsm",
      access_profile: "secretaria",
      perfil_ouvidoria: null,
    };

    comAppShell();

    await waitFor(() => expect(screen.getAllByRole("navigation").length).toBeGreaterThan(0));
    for (const item of itensDaOuvidoria()) {
      expect(within(item).queryByRole("status")).toBeNull();
    }
    expect(buscar).not.toHaveBeenCalled();
  });
});

/**
 * O padding do `main` entra no orçamento de largura da barra de atalhos da
 * Ouvidoria (issue #489): ele come 32px de cada lado antes de a barra ter onde
 * caber, e a conta de `lib/ouvidoria/atalhos` o desconta da linha.
 *
 * A amarração existe porque aquela conta já errou por copiar número à mão. O
 * valor lá é derivado da classe declarada aqui: trocar o padding da casca sem
 * refazer o orçamento fica vermelho neste teste.
 */
describe("o padding do main é o que o orçamento da Ouvidoria supõe", () => {
  it("o main usa a classe que `lib/ouvidoria/atalhos` desconta", async () => {
    sessao.participante = {
      id: "p3",
      nome_completo: "Marta Ouvidora",
      email: "marta@hsm",
      access_profile: null,
      perfil_ouvidoria: "ouvidor",
    };

    const { container } = comAppShell();

    const main = container.querySelector("main");
    expect(main).not.toBeNull();
    expect(main!.className.split(/\s+/)).toContain(CSS_DO_ORCAMENTO.paddingDoMain);
  });
});

/**
 * O "Menu" da barra inferior do visual novo abre a gaveta do celular, que é o
 * menu completo (issue #2403, PLATAFORMA.md 3.3). O dublê da gaveta mostra o
 * `open` que a casca passa.
 */
describe("o Menu da barra inferior abre o menu completo", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("tocar em Menu abre a gaveta", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    sessao.participante = {
      id: "p4",
      nome_completo: "Fulana de Tal",
      email: "fulana@hsm",
      access_profile: "regular",
    };

    const { container } = comAppShell();
    const gaveta = container.querySelector("[data-gaveta]")!;
    expect(gaveta.getAttribute("data-gaveta")).toBe("fechada");

    // A busca parte do container: a montagem fora do `act`, mais acima, deixa
    // uma casca dela no documento.
    const barra = within(container as HTMLElement).getByRole("navigation", {
      name: "Navegação principal",
    });
    fireEvent.click(within(barra).getByRole("button", { name: "Menu" }));

    expect(gaveta.getAttribute("data-gaveta")).toBe("aberta");
  });
});

/**
 * A casca do visual novo (issue #2462): o Super admin tem um menu só, também
 * nas telas da Administração, e os contadores do menu chegam ao menu do
 * computador e à gaveta com uma ida só ao servidor.
 */
describe("a casca do visual novo", () => {
  const SUPER_ADMIN: CurrentParticipante = {
    id: "p9",
    nome_completo: "Marcos Teixeira",
    email: "marcos@hsm",
    access_profile: "super_admin",
  };

  function comCascaDoAdmin() {
    return render(
      <AppShell userName="Marcos Teixeira" variant="admin">
        <p>conteúdo</p>
      </AppShell>
    );
  }

  beforeEach(() => {
    esquecerContadoresDoMenu();
    buscar = vi.fn(async (url: string) =>
      url === "/api/inicio/contadores-do-menu"
        ? resposta({ pendencias_atrasadas: 3, rotinas: 2, pops: 0, ouvidoria: 0, nsp: 0 })
        : resposta({ total: 0, degradado: [] })
    );
    vi.stubGlobal("fetch", buscar);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    esquecerContadoresDoMenu();
  });

  it("nas telas /admin o AdminSidebar não aparece: a Administração é uma seção do menu", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/admin/usuarios";

    comCascaDoAdmin();

    expect(screen.queryByRole("link", { name: /Taxonomia|Setores/ })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Administração" })).toHaveLength(2);
  });

  it("os contadores chegam ao menu e à gaveta com uma ida só ao servidor", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    sessao.participante = SUPER_ADMIN;

    comCascaDoAdmin();

    await waitFor(() => {
      expect(screen.getAllByLabelText("3 atrasadas")).toHaveLength(2);
    });
    const idas = buscar.mock.calls.filter(([url]) => url === "/api/inicio/contadores-do-menu");
    expect(idas).toHaveLength(1);
  });

  it("com a chave desligada, o AdminSidebar continua nas telas de Admin e não há contador", async () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    sessao.participante = SUPER_ADMIN;
    rota.atual = "/admin/usuarios";

    comCascaDoAdmin();

    expect(screen.getAllByRole("link", { name: /Setores/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Administração" })).toBeNull();
    await waitFor(() => expect(buscar).not.toHaveBeenCalledWith("/api/inicio/contadores-do-menu", expect.anything()));
  });
});
