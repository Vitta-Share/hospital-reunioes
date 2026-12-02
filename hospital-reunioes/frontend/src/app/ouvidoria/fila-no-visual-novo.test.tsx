/**
 * @vitest-environment jsdom
 */

/**
 * A fila da Ouvidoria no design system (issue #2407, PRD #2342, ADR 0118).
 *
 * Com a chave do visual novo ligada, cada linha abre com o selo de situação,
 * pintado pelo Nível do prazo que o servidor calculou; a gravidade vira
 * etiqueta em tom claro, na mesma coluna para todo perfil; cada grupo abre
 * com o cabeçalho da etapa; e no celular os filtros ficam atrás de um botão.
 * Com a chave desligada, a fila fica como hoje: o retrato de cada perfil foi
 * tirado antes desta fatia.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import OuvidoriaPage from "./page";

const FUSO_DO_PROCESSO = process.env.TZ;
process.env.TZ = "UTC";
afterAll(() => {
  if (FUSO_DO_PROCESSO === undefined) delete process.env.TZ;
  else process.env.TZ = FUSO_DO_PROCESSO;
});

/** Uma terça qualquer, às 10h de Brasília. */
const AGORA = new Date("2026-08-25T13:00:00Z");

const sessao = vi.hoisted(() => ({
  perfilOuvidoria: "ouvidor" as string | null,
  papelOuvidoria: null as string | null,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: {
      id: "p1",
      nome_completo: "Marta Ouvidora",
      email: "marta@hsm",
      perfil_ouvidoria: sessao.perfilOuvidoria,
      papel_ouvidoria: sessao.papelOuvidoria,
    },
    loading: false,
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/ouvidoria",
  useSearchParams: () => new URLSearchParams(),
}));

const BASE = {
  data_abertura: "2026-08-20",
  prazo_resposta: "2026-09-30",
  tipo_manifestacao: "reclamacao",
  sigilo_reforcado: false,
  categoria: "Atendimento",
  setor: "Recepção",
  resumo: "Paciente relata espera acima de duas horas.",
  assunto: "Espera longa na recepção",
  conversa_id: "",
  gravidade: "medio",
  prazo_area_em: null,
  prazo_estourado: false,
  rotulo_prazo: "",
  minutos_uteis_restantes: null,
  tem_novidade: false,
};

function caso(numero: number, status: string, extra: Record<string, unknown> = {}) {
  return {
    ...BASE,
    id: `uuid-${numero}`,
    numero,
    protocolo: `2026-${String(numero).padStart(4, "0")}`,
    status,
    ...extra,
  };
}

/** Uma fila com todos os estados, todas as gravidades e os selos de prazo do servidor. */
const FILA = [
  caso(1, "novo", { gravidade: null, nivel_do_prazo: 2, rotulo_do_selo: "Vence 30/09" }),
  caso(2, "em_classificacao", { gravidade: "critico", tem_novidade: true, nivel_do_prazo: 4, rotulo_do_selo: "Vence hoje" }),
  caso(3, "aguardando_area", {
    gravidade: "alto",
    prazo_area_em: "2026-08-24T20:00:00+00:00",
    prazo_estourado: true,
    rotulo_prazo: "vencido há 1 dia útil",
    minutos_uteis_restantes: 0,
    nivel_do_prazo: 5,
    rotulo_do_selo: "Vencido há 1 dia",
  }),
  caso(4, "aguardando_area", {
    gravidade: "baixo",
    sigilo_reforcado: true,
    prazo_area_em: "2026-08-26T20:00:00+00:00",
    rotulo_prazo: "vence em 1 dia útil",
    minutos_uteis_restantes: 540,
    nivel_do_prazo: 3,
    rotulo_do_selo: "Vence 26/08",
  }),
  caso(5, "aguardando_manifestante", { nivel_do_prazo: 3, rotulo_do_selo: "Aguarda manifestante" }),
  caso(6, "respondido", { tem_novidade: true, nivel_do_prazo: 3, rotulo_do_selo: "Aguarda Ouvidoria" }),
  caso(7, "encerrado", { nivel_do_prazo: 1, rotulo_do_selo: "Encerrado" }),
  // Elogio não vence: o servidor manda nível 0.
  caso(8, "aguardando_area", { tipo_manifestacao: "elogio", gravidade: "baixo", nivel_do_prazo: 0, rotulo_do_selo: "Sem prazo" }),
];

const RESPONSAVEIS = [
  {
    id: "r1",
    setor: "Recepção",
    papel: "titular",
    nome: "Carlos Titular",
    email: "carlos@hsm.br",
    vigencia_inicio: "2020-01-01",
    vigencia_fim: null,
  },
];

function montar(protocolos: unknown[] = FILA) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).includes("/responsaveis")) {
        return { ok: true, status: 200, json: async () => ({ responsaveis: RESPONSAVEIS }) } as Response;
      }
      if (String(url).includes("/cobrar-setor")) {
        return { ok: true, status: 200, json: async () => ({ destinatario: "Carlos Titular", entregue: true }) } as Response;
      }
      return { ok: true, status: 200, json: async () => ({ protocolos }) } as Response;
    })
  );
  return render(<OuvidoriaPage />);
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(AGORA);
  sessao.perfilOuvidoria = "ouvidor";
  sessao.papelOuvidoria = null;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** A linha do protocolo no grupo do estado (o bloco do encerramento repete o respondido). */
async function linhaDe(protocolo: string): Promise<HTMLElement> {
  await screen.findAllByText(protocolo);
  const linhas = document.querySelectorAll<HTMLElement>(`[data-protocolo="${protocolo}"]`);
  if (linhas.length === 0) throw new Error(`sem linha para o protocolo ${protocolo}`);
  return linhas[linhas.length - 1];
}

/** O selo de situação da linha: o primeiro `data-nivel` dentro dela. */
function seloDe(linha: HTMLElement): HTMLElement {
  const selos = linha.querySelectorAll<HTMLElement>("[data-nivel]");
  expect(selos).toHaveLength(1);
  return selos[0];
}

describe("com a chave ligada, o selo pinta pelo Nível do prazo do servidor", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("cada linha tem um selo só, com o nível e o rótulo que o servidor mandou", async () => {
    montar();
    const esperado: Record<string, [string, string]> = {
      "2026-0001": ["2", "Vence 30/09"],
      "2026-0002": ["4", "Vence hoje"],
      "2026-0003": ["5", "Vencido há 1 dia"],
      "2026-0004": ["3", "Vence 26/08"],
      "2026-0005": ["3", "Aguarda manifestante"],
      "2026-0006": ["3", "Aguarda Ouvidoria"],
      "2026-0007": ["1", "Encerrado"],
      "2026-0008": ["0", "Sem prazo"],
    };
    for (const [protocolo, [nivel, rotulo]] of Object.entries(esperado)) {
      const selo = seloDe(await linhaDe(protocolo));
      expect(selo.dataset.nivel, protocolo).toBe(nivel);
      expect(selo.textContent, protocolo).toBe(rotulo);
    }
  });

  it("caso sem nível do servidor fica no selo cinza, sem prazo", async () => {
    const semNivel = caso(9, "aguardando_area", { prazo_estourado: true, rotulo_prazo: "vencido há 3 dias úteis" });
    montar([semNivel]);
    const selo = seloDe(await linhaDe("2026-0009"));
    expect(selo.dataset.nivel).toBe("0");
    expect(selo.textContent).toBe("Sem prazo");
  });

  it("todos os selos da tela têm a mesma largura", async () => {
    montar();
    await linhaDe("2026-0008");
    const larguras = new Set(
      Array.from(document.querySelectorAll<HTMLElement>("[data-protocolo] [data-nivel]")).map((s) => s.style.width)
    );
    expect(larguras.size).toBe(1);
    expect([...larguras][0]).toMatch(/^\d+px$/);
  });
});

/** Finge uma tela de 390 px: toda consulta `max-width` de 767 px para cima casa. */
function telaDoCelular() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /max-width:\s*(\d+)px/.exec(consulta);
      return {
        matches: maximo ? 390 <= Number(maximo[1]) : false,
        media: consulta,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        onchange: null,
        dispatchEvent: () => false,
      };
    })
  );
}

/** A coluna da gravidade da linha e o tom da etiqueta dentro dela. */
function gravidadeDe(linha: HTMLElement): { tom: string | undefined; texto: string | null; indice: number } {
  const coluna = linha.querySelector<HTMLElement>('[data-coluna="gravidade"]');
  if (!coluna) throw new Error("linha sem a coluna da gravidade");
  const etiqueta = coluna.querySelector<HTMLElement>("[data-tom]");
  // A posição da coluna entre os filhos da linha: o "mesmo lugar" de todo perfil.
  const indice = Array.from(linha.children).indexOf(coluna);
  return { tom: etiqueta?.dataset.tom, texto: etiqueta?.textContent ?? null, indice };
}

describe("com a chave ligada, os grupos pintam pela etapa", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("cada grupo abre com o cabeçalho da etapa do estado", async () => {
    montar();
    await linhaDe("2026-0008");
    const etapa = (nome: string) =>
      screen.getByRole("region", { name: nome }).querySelector<HTMLElement>("[data-etapa]")?.dataset.etapa;
    expect(etapa("Nova")).toBe("aguarda-comecar");
    expect(etapa("Em classificação")).toBe("aguarda-comecar");
    expect(etapa("Aguardando área")).toBe("em-andamento");
    expect(etapa("Aguardando manifestante")).toBe("em-andamento");
    expect(etapa("Respondida")).toBe("pronto-para-concluir");
    expect(etapa("Encerrada")).toBe("encerrado");
    expect(etapa("Aguardando seu encerramento")).toBe("pronto-para-concluir");
  });

  it("os grupos de quem responde pelo setor também pintam pela etapa", async () => {
    sessao.perfilOuvidoria = null;
    sessao.papelOuvidoria = "responsavel";
    montar([
      caso(3, "aguardando_area", { pode_responder: true, nivel_do_prazo: 5, rotulo_do_selo: "Vencido há 1 dia" }),
      caso(6, "respondido", { nivel_do_prazo: 3, rotulo_do_selo: "Aguarda Ouvidoria" }),
    ]);
    await linhaDe("2026-0006");
    const etapa = (nome: string) =>
      screen.getByRole("region", { name: nome }).querySelector<HTMLElement>("[data-etapa]")?.dataset.etapa;
    expect(etapa("A responder")).toBe("aguarda-comecar");
    expect(etapa("Respondidos pelo setor")).toBe("encerrado");
  });
});

describe("com a chave ligada, a gravidade é etiqueta em tom claro, no mesmo lugar para todo perfil", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("cada gravidade tem o seu tom claro, e o caso sem gravidade fica neutro", async () => {
    montar();
    expect(gravidadeDe(await linhaDe("2026-0002"))).toMatchObject({ tom: "critico", texto: "Crítico" });
    expect(gravidadeDe(await linhaDe("2026-0003"))).toMatchObject({ tom: "alerta", texto: "Alto" });
    expect(gravidadeDe(await linhaDe("2026-0005"))).toMatchObject({ tom: "atencao", texto: "Médio" });
    expect(gravidadeDe(await linhaDe("2026-0004"))).toMatchObject({ tom: "neutro", texto: "Baixo" });
    expect(gravidadeDe(await linhaDe("2026-0001"))).toMatchObject({ tom: "neutro", texto: "A classificar" });
  });

  it("a coluna da gravidade fica no mesmo lugar da linha para o ouvidor, o setor e quem só vê o índice", async () => {
    const posicoes: number[] = [];
    const perfis: [string | null, string | null][] = [
      ["ouvidor", null],
      [null, "responsavel"],
      [null, null],
    ];
    for (const [perfil, papel] of perfis) {
      sessao.perfilOuvidoria = perfil;
      sessao.papelOuvidoria = papel;
      montar([caso(3, "aguardando_area", { gravidade: "alto", pode_responder: papel === "responsavel" })]);
      const { indice, tom } = gravidadeDe(await linhaDe("2026-0003"));
      expect(tom, `${perfil ?? papel ?? "índice"}`).toBe("alerta");
      posicoes.push(indice);
      cleanup();
    }
    expect(new Set(posicoes).size).toBe(1);
  });

  it("à direita da gravidade só há lugares de largura fixa, iguais para todo perfil e com ou sem ação", async () => {
    const direitas: Record<string, string[]> = {};
    const perfis: [string, string | null, string | null][] = [
      ["ouvidor", "ouvidor", null],
      ["setor", null, "responsavel"],
      ["índice", null, null],
    ];
    for (const [nome, perfil, papel] of perfis) {
      sessao.perfilOuvidoria = perfil;
      sessao.papelOuvidoria = papel;
      montar([
        caso(3, "aguardando_area", { gravidade: "alto", pode_responder: papel === "responsavel" }),
        caso(6, "respondido", { gravidade: "alto" }),
      ]);
      direitas[`${nome} a responder`] = larguraADireitaDaGravidade(await linhaDe("2026-0003"));
      direitas[`${nome} respondido`] = larguraADireitaDaGravidade(await linhaDe("2026-0006"));
      cleanup();
    }
    const valores = Object.values(direitas);
    // Toda peça à direita tem largura escrita: nenhuma depende do rótulo.
    for (const [onde, larguras] of Object.entries(direitas)) {
      expect(larguras.length, onde).toBeGreaterThan(0);
      expect(larguras.every((l) => l !== ""), onde).toBe(true);
    }
    expect(new Set(valores.map((v) => v.join("|"))).size, JSON.stringify(direitas)).toBe(1);
  });
});

/**
 * A largura de cada peça à direita da coluna da gravidade, na ordem. Como o
 * título é o único que estica, a coluna fica no mesmo lugar quando essa lista
 * é a mesma. O aviso da cobrança vai para a fileira de baixo e não conta.
 */
function larguraADireitaDaGravidade(linha: HTMLElement): string[] {
  const filhos = Array.from(linha.children) as HTMLElement[];
  const coluna = filhos.findIndex((f) => f.dataset.coluna === "gravidade");
  return filhos
    .slice(coluna + 1)
    .filter((f) => f.getAttribute("role") !== "status")
    .map((f) => f.style.width);
}

describe("com a chave ligada, a linha segue a lista de revisão do design system", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  });

  it("a ação da linha é de contorno, e a única ação cheia da tela é a Nova manifestação", async () => {
    montar();
    await linhaDe("2026-0008");
    const acoes = Array.from(document.querySelectorAll<HTMLElement>("[data-protocolo] [data-variante]"));
    expect(acoes.length).toBeGreaterThan(0);
    expect(acoes.every((a) => a.dataset.variante === "contorno")).toBe(true);
    const cheias = Array.from(document.querySelectorAll<HTMLElement>('[data-variante="cheio"]'));
    expect(cheias.map((b) => b.textContent)).toEqual(["Nova manifestação"]);
  });

  it("nenhuma classe do visual antigo na tela: sem cor escrita, sem negrito, sem ponta redonda, sem rolagem lateral", async () => {
    montar();
    await linhaDe("2026-0008");
    const antigas =
      /(?:^|\s)(?:[a-z:]*(?:bg|text|border|divide)-(?:red|amber|emerald|sky|violet|slate|white)(?:-\d+)?(?:\/\d+)?|font-(?:medium|semibold|bold)|rounded-(?:full|xl|2xl)|overflow-x-(?:auto|scroll))(?=\s|$)/;
    const achados = Array.from(document.body.querySelectorAll<HTMLElement>("[class]"))
      .map((no) => no.getAttribute("class") ?? "")
      .filter((classe) => antigas.test(classe));
    expect(achados).toEqual([]);
  });

  it("no celular a linha vira cartão e os filtros ficam atrás do botão Filtros", async () => {
    telaDoCelular();
    montar();
    const linha = await linhaDe("2026-0003");
    expect(linha.dataset.forma).toBe("cartao");
    expect(screen.queryByRole("button", { name: /Arquivados/ })).toBeNull();
    const filtros = screen.getByRole("button", { name: /Filtros/ });
    expect(filtros.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(filtros);
    expect(filtros.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: /Arquivados/ })).toBeTruthy();
  });

  it("no cartão, a primeira fileira leva só o selo e o ⋯, e a gravidade desce para a largura toda", async () => {
    // A caixa do cartão em 390 px tem 284 px: selo de 152, vão de 12 e "⋯" de
    // 48 cabem; com a etiqueta da gravidade e mais um vão, não.
    telaDoCelular();
    montar();
    for (const protocolo of ["2026-0001", "2026-0002", "2026-0003"]) {
      const linha = await linhaDe(protocolo);
      expect(linha.style.gridTemplateColumns, protocolo).toBe("minmax(0, 1fr) auto");
      const filhos = Array.from(linha.children) as HTMLElement[];
      const naPrimeira = filhos.filter((f) => f.style.gridRow === "1");
      // O selo, e o "⋯" quando o caso tem mais ações.
      expect(naPrimeira.length, protocolo).toBeGreaterThanOrEqual(1);
      expect(naPrimeira.length, protocolo).toBeLessThanOrEqual(2);
      expect(naPrimeira[0].querySelector("[data-nivel]"), protocolo).toBeTruthy();
      if (naPrimeira[1]) expect(naPrimeira[1].querySelector("button[aria-haspopup]"), protocolo).toBeTruthy();
      const gravidade = linha.querySelector<HTMLElement>('[data-coluna="gravidade"]')!;
      expect(gravidade.style.gridColumn, protocolo).toBe("1 / -1");
      expect(gravidade.style.gridRow, protocolo).not.toBe("1");
    }
  });

  it("depois de cobrar, o Cobrar para de girar e fica desabilitado, com o aviso embaixo", async () => {
    montar();
    const linha = await linhaDe("2026-0003");
    fireEvent.click(within(linha).getByRole("button", { name: "Cobrar" }));
    await within(linha).findByRole("status");
    await vi.waitFor(() => expect(within(linha).getByRole("status").textContent).toMatch(/Carlos Titular/));
    const cobrar = within(linha).getByRole("button", { name: "Cobrar" });
    expect(cobrar.getAttribute("aria-busy")).toBeNull();
    expect(cobrar.querySelector("[data-giro]")).toBeNull();
    expect(cobrar.getAttribute("aria-disabled")).toBe("true");
  });

  it("no computador os filtros ficam à vista, sem o botão Filtros", async () => {
    montar();
    const linha = await linhaDe("2026-0003");
    expect(linha.dataset.forma).toBe("linha");
    expect(screen.queryByRole("button", { name: /Filtros/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Arquivados/ })).toBeTruthy();
  });
});

describe("com a chave desligada, a fila fica como hoje", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
  });

  it("retrato da fila do ouvidor", async () => {
    const { container } = montar();
    await screen.findByText("2026-0008");
    await screen.findAllByText("Carlos Titular");
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("retrato da fila de quem responde pelo setor", async () => {
    sessao.perfilOuvidoria = null;
    sessao.papelOuvidoria = "responsavel";
    const { container } = montar([
      caso(3, "aguardando_area", { pode_responder: true, nivel_do_prazo: 5, rotulo_do_selo: "Vencido há 1 dia" }),
      caso(6, "respondido", { nivel_do_prazo: 3, rotulo_do_selo: "Aguarda Ouvidoria" }),
    ]);
    await screen.findByText("2026-0006");
    expect(container.innerHTML).toMatchSnapshot();
  });
});
