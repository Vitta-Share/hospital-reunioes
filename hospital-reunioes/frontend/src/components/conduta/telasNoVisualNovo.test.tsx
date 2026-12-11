/**
 * @vitest-environment jsdom
 */

/**
 * As seis telas do Comitê de Conduta iguais ao site de referência (issue
 * #2410, PRD #2342), com a chave do visual novo ligada: a faixa com "Agir
 * certo.", os mesmos quatro cartões de número na mesma ordem, as abas do
 * módulo só das telas que a pessoa abre, a tabela com as colunas da
 * referência, o `data-nivel` do selo, o painel lateral de Minha vez e a ordem
 * no celular. Nenhum teste afirma classe de cor.
 *
 * Sigilo: a API manda só metadados, e mesmo que mandasse mais, a lista não
 * mostra nome nem trecho de relato.
 */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TELAS_PADRAO, type TelasQueAbre } from "@/lib/conduta/modulo";

import { CasosNoVisualNovo } from "./CasosNoVisualNovo";
import { ConfiguracoesNoVisualNovo } from "./ConfiguracoesNoVisualNovo";
import { GuiaNoVisualNovo } from "./GuiaNoVisualNovo";
import { MembrosNoVisualNovo } from "./MembrosDoComite";
import { MinhaVezNoVisualNovo } from "./MinhaVezNoVisualNovo";
import { RecomendacoesNoVisualNovo } from "./RecomendacoesNoVisualNovo";
import { TelasDoComiteProvider } from "./TelasDoComite";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

let busca = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/comite-de-conduta",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(busca),
}));

const TODAS: TelasQueAbre = {
  "minha-vez": true,
  casos: true,
  recomendacoes: true,
  membros: true,
  guia: true,
  configuracoes: true,
};

const RESUMO = {
  esperando_voce: 4,
  esperando_vencidos: 1,
  casos_abertos: 6,
  na_rota_especial: 1,
  recomendacoes_sem_decisao: null,
};

const ITEM_VENCIDO = {
  id: "c1",
  protocolo: "CC-2026-0012",
  etapa: "acompanhamento",
  rito: "completo",
  categoria: "C",
  acao: "Verificar se houve retaliação (60 dias)",
  prazo_em: "2026-11-06",
  prazo_vencido: false,
  faltam_dias: -35,
  nivel_do_prazo: 5,
  rotulo_do_selo: "Vencido há 35 dias",
  // O que a lista nunca mostra, mesmo que chegasse.
  relato: "RELATO SECRETO",
  relator_nome: "Fulano Envolvido",
};

const ITEM_SEM_PRAZO = {
  id: "c2",
  protocolo: "CC-2026-0021",
  etapa: "triagem",
  rito: null,
  categoria: null,
  acao: "Confirmar a triagem",
  prazo_em: null,
  prazo_vencido: false,
  faltam_dias: null,
  nivel_do_prazo: 0,
  rotulo_do_selo: "Sem prazo",
};

let respostas: Record<string, unknown>;
let pedidos: string[];

beforeEach(() => {
  busca = "";
  pedidos = [];
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  naLargura(1440);
  respostas = { "/api/comite-de-conduta/resumo": RESUMO };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      pedidos.push(url);
      const caminho = url.split("?")[0];
      const chave = url in respostas ? url : caminho;
      if (!(chave in respostas)) return new Response("{}", { status: 404 });
      return new Response(JSON.stringify(respostas[chave]), { status: 200 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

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

function comAcesso(telas: TelasQueAbre, filho: ReactNode) {
  return render(<TelasDoComiteProvider telas={telas}>{filho}</TelasDoComiteProvider>);
}

function cartoes(): { rotulo: string; valor: string; tom: string | null }[] {
  return [...document.querySelectorAll("[data-cartao-de-numero]")].map((c) => {
    const partes = c.querySelectorAll("span > span");
    return { rotulo: partes[0]?.textContent ?? "", valor: partes[1]?.textContent ?? "", tom: c.getAttribute("data-tom") };
  });
}

function abas(): string[] {
  const nav = screen.getByRole("navigation", { name: "Telas do Comitê de Conduta" });
  return within(nav)
    .getAllByRole("link")
    .map((link) => link.textContent ?? "");
}

function cabecalhos(tabela: HTMLElement): string[] {
  return within(tabela)
    .getAllByRole("columnheader")
    .map((th) => th.textContent ?? "");
}

describe("o topo comum às seis telas", () => {
  it.each([
    ["Minha vez", () => <MinhaVezNoVisualNovo />, "/api/comite-de-conduta/minha-vez", { itens: [] }],
    ["Casos", () => <CasosNoVisualNovo />, "/api/comite-de-conduta/casos", { casos: [] }],
    ["Recomendações", () => <RecomendacoesNoVisualNovo />, "/api/comite-de-conduta/direcao/recomendacoes", { recomendacoes: [], registra_decisao: false }],
    ["Membros", () => <MembrosNoVisualNovo />, "/api/comite-de-conduta/membros", { data: null, pode_cadastrar: false, membros: [] }],
    ["Guia dos ritos", () => <GuiaNoVisualNovo />, "", null],
    ["Configurações", () => <ConfiguracoesNoVisualNovo />, "/api/comite-de-conduta/configuracoes", { itens: [] }],
  ])("%s abre com a faixa, os quatro cartões na mesma ordem e as abas do módulo", async (titulo, tela, rota, corpo) => {
    if (rota) respostas[rota] = corpo;
    comAcesso(TODAS, tela());

    expect(screen.getByRole("heading", { level: 1, name: titulo })).toBeTruthy();
    expect(document.querySelector("[data-faixa-do-topo]")?.textContent).toContain("Agir certo.");
    await waitFor(() => expect(cartoes()[0]?.valor).toBe("04"));
    expect(cartoes()).toEqual([
      { rotulo: "Esperando você", valor: "04", tom: "critico" },
      { rotulo: "Casos abertos", valor: "06", tom: "neutro" },
      { rotulo: "Na Rota Especial", valor: "01", tom: "neutro" },
      { rotulo: "Recomendações sem decisão", valor: "Sem acesso", tom: "neutro" },
    ]);
    expect(abas().map((a) => a.replace(/\d+$/, ""))).toEqual([
      "Minha vez",
      "Casos",
      "Recomendações",
      "Membros",
      "Guia dos ritos",
      "Configurações",
    ]);
    const atual = screen.getByRole("link", { current: "page" });
    expect(atual.textContent?.startsWith(titulo)).toBe(true);
  });

  it("o contador de Minha vez fica vermelho quando algum venceu, e o de Casos conta os abertos", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [] };
    comAcesso(TODAS, <MinhaVezNoVisualNovo />);

    await waitFor(() => expect(abas()[0]).toBe("Minha vez4"));
    const nav = screen.getByRole("navigation", { name: "Telas do Comitê de Conduta" });
    const [minhaVez, casos] = within(nav).getAllByRole("link");
    expect(minhaVez.querySelector("[data-contador]")?.hasAttribute("data-vencido")).toBe(true);
    expect(casos.querySelector("[data-contador]")?.textContent).toBe("6");
    expect(casos.querySelector("[data-contador]")?.hasAttribute("data-vencido")).toBe(false);
  });

  it("quem não é da Direção não vê Recomendações; quem não abre Membros não vê Membros, nem nas abas nem nos atalhos", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [ITEM_VENCIDO] };
    comAcesso(TELAS_PADRAO, <MinhaVezNoVisualNovo />);

    await screen.findByRole("table", { name: "Esperando você" });
    expect(abas()).not.toContain("Recomendações");
    expect(abas()).not.toContain("Membros");
    expect(abas()).not.toContain("Configurações");
    const atalhos = screen.getByRole("navigation", { name: "Atalhos do Comitê" });
    expect(within(atalhos).getAllByRole("link").map((l) => l.textContent)).toEqual(["Casos", "Guia dos ritos"]);
  });

  it("sem o portão da lista, os cartões mostram '-' e o resumo nem é pedido", async () => {
    respostas["/api/comite-de-conduta/membros"] = { data: null, pode_cadastrar: false, membros: [] };
    comAcesso({ ...TODAS, "minha-vez": false, casos: false, guia: true }, <MembrosNoVisualNovo />);

    await screen.findByText("Ninguém cadastrado no Comitê ainda.");
    expect(cartoes().map((c) => c.valor)).toEqual(["-", "-", "-", "-"]);
    expect(pedidos.some((url) => url.endsWith("/resumo"))).toBe(false);
  });
});

describe("Minha vez", () => {
  it("a tabela tem as colunas da referência, o selo pelo nível do servidor e só metadados", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [ITEM_VENCIDO, ITEM_SEM_PRAZO] };
    comAcesso(TODAS, <MinhaVezNoVisualNovo />);

    const tabela = await screen.findByRole("table", { name: "Esperando você" });
    expect(cabecalhos(tabela)).toEqual(["Protocolo", "Rito", "Etapa e categoria", "Prazo do rito", "Ação"]);
    const [, vencida, semPrazo] = within(tabela).getAllByRole("row");
    expect(vencida.querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("5");
    expect(within(vencida).getByText("até 06/11/2026")).toBeTruthy();
    expect(within(vencida).getByText("Completo")).toBeTruthy();
    expect(within(vencida).getByText("Acompanhamento")).toBeTruthy();
    expect(within(vencida).getByText("Integridade nos negócios")).toBeTruthy();
    const acao = within(vencida).getByRole("link", { name: "Verificar se houve retaliação (60 dias)" });
    expect(acao.getAttribute("href")).toBe("/comite-de-conduta/casos/c1");
    expect(acao.getAttribute("data-variante")).toBe("contorno");

    // Sem prazo, o selo fica cinza (nível 0) e não há "até".
    expect(semPrazo.querySelector("[data-nivel]")?.getAttribute("data-nivel")).toBe("0");
    expect(within(semPrazo).queryByText(/^até /)).toBeNull();

    expect(document.body.textContent).not.toContain("RELATO SECRETO");
    expect(document.body.textContent).not.toContain("Fulano Envolvido");
    expect(screen.getByText(/A lista mostra só o protocolo, o rito, a etapa e o prazo/)).toBeTruthy();
  });

  it("a frase da faixa conta o que espera e o que venceu", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [ITEM_VENCIDO, ITEM_SEM_PRAZO] };
    comAcesso(TODAS, <MinhaVezNoVisualNovo />);

    expect(await screen.findByText("2 casos esperam uma ação sua. Um passou do prazo do rito.")).toBeTruthy();
    const daFaixa = screen.getAllByRole("link", { name: "Guia dos ritos" }).filter((l) => l.closest("[data-acoes-da-faixa]"));
    expect(daFaixa).toHaveLength(1);
  });

  it("duas colunas: a tabela, depois O que fazer agora com o caso que vence antes, depois os Atalhos", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [ITEM_VENCIDO, ITEM_SEM_PRAZO] };
    comAcesso(TODAS, <MinhaVezNoVisualNovo />);

    const tabela = await screen.findByRole("table", { name: "Esperando você" });
    const painel = screen.getByRole("region", { name: "O que fazer agora" });
    const atalhos = screen.getByRole("region", { name: "Atalhos" });
    expect(tabela.compareDocumentPosition(painel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(painel.compareDocumentPosition(atalhos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector("[data-duas-colunas]")?.contains(painel)).toBe(true);

    expect(within(painel).getByText("Verificar se houve retaliação (60 dias)")).toBeTruthy();
    expect(within(painel).getByText("CC-2026-0012 · Completo · Acompanhamento")).toBeTruthy();
    const prazo = painel.querySelector("[data-prazo-grande]")!;
    expect(prazo.textContent).toBe("venceu há 35 dias");
    expect(prazo.hasAttribute("data-vencido")).toBe(true);
    expect(within(painel).getByText("o prazo do rito já passou")).toBeTruthy();
    expect(within(painel).getByRole("link", { name: "Abrir o mais urgente" }).getAttribute("href")).toBe(
      "/comite-de-conduta/casos/c1",
    );
  });

  it("no celular, a tabela vira cartões, na mesma ordem: lista, O que fazer agora, Atalhos", async () => {
    naLargura(390);
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [ITEM_VENCIDO] };
    comAcesso(TODAS, <MinhaVezNoVisualNovo />);

    const lista = await screen.findByRole("list", { name: "Esperando você" });
    expect(screen.queryByRole("table")).toBeNull();
    const painel = screen.getByRole("region", { name: "O que fazer agora" });
    expect(lista.compareDocumentPosition(painel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("com o Termo pendente, só o cartão do Termo: sem cartões de número e sem casos", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [], termo_pendente: true };
    comAcesso(TODAS, <MinhaVezNoVisualNovo />);

    expect(await screen.findByRole("heading", { name: "Assine o Termo de sigilo para ver os casos" })).toBeTruthy();
    expect(screen.getByText("Falta o seu Termo de sigilo. Sem ele, o Comitê não mostra nenhum caso.")).toBeTruthy();
    expect(screen.getByText("Termo pendente")).toBeTruthy();
    expect(document.querySelectorAll("[data-cartao-de-numero]")).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "Ler o Guia dos ritos" }).getAttribute("href")).toBe("/comite-de-conduta/guia");
  });

  it("vazio: o cartão diz que nada espera, e O que fazer agora não aparece", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [] };
    comAcesso(TODAS, <MinhaVezNoVisualNovo />);

    expect(await screen.findByText(/Nada espera você\. Quando um caso chegar/)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "O que fazer agora" })).toBeNull();
    expect(screen.getByText("Nenhum caso espera você agora.")).toBeTruthy();
  });
});

const CASO = {
  id: "k1",
  protocolo: "CC-2026-0030",
  etapa: "apuracao",
  rito: "rapido",
  categoria: "A",
  situacao: "em_andamento",
  prazo_em: "2026-12-20",
  prazo_vencido: false,
  faltam_dias: 9,
  nivel_do_prazo: 2,
  rotulo_do_selo: "No prazo",
  rota: "comum",
};

describe("Casos", () => {
  const LISTA = [
    { ...CASO, id: "k3", protocolo: "CC-2026-0033", prazo_em: "2027-01-10" },
    { ...CASO, id: "k1" },
    { ...CASO, id: "k2", protocolo: "CC-2026-0031", prazo_em: "2026-12-01", nivel_do_prazo: 5, rotulo_do_selo: "Vencido há 10 dias", prazo_vencido: true },
    { ...CASO, id: "k4", protocolo: "CC-2026-0034", rota: "especial", rito: "especial", prazo_em: "2027-02-01" },
    { ...CASO, id: "k5", protocolo: "CC-2026-0001", situacao: "encerrado", encerrado_em: `${new Date().getFullYear()}-03-01T10:00:00Z`, nivel_do_prazo: 1, rotulo_do_selo: "Concluído" },
  ];

  it("a tabela da referência, só os abertos, do prazo que vence antes, com Abrir cheio só na primeira linha", async () => {
    respostas["/api/comite-de-conduta/casos"] = { casos: LISTA };
    comAcesso(TODAS, <CasosNoVisualNovo />);

    const tabela = await screen.findByRole("table", { name: "Casos" });
    expect(cabecalhos(tabela)).toEqual(["Protocolo", "Rito", "Etapa e categoria", "Prazo do rito", "Ação"]);
    const linhas = within(tabela).getAllByRole("row").slice(1);
    expect(linhas.map((l) => l.querySelector("td")?.textContent?.slice(0, 12))).toEqual([
      "CC-2026-0031",
      "CC-2026-0030",
      "CC-2026-0033",
      "CC-2026-0034",
    ]);
    const botoes = linhas.map((l) => within(l).getByRole("link", { name: /Abrir o caso/ }));
    expect(botoes.map((b) => b.getAttribute("data-variante"))).toEqual(["cheio", "contorno", "contorno", "contorno"]);
    expect(within(linhas[3]).getByText("Rota Especial")).toBeTruthy();
    expect(screen.getByText(/nunca pelo texto do relato/)).toBeTruthy();
    expect(screen.getByText(/4 casos abertos, 1 com o prazo do rito vencido\. 1 arquivado neste ano\./)).toBeTruthy();
  });

  it("os filtros Situação e Rito ficam à vista no computador e o rito vem do endereço", async () => {
    busca = "rito=especial";
    respostas["/api/comite-de-conduta/casos"] = { casos: LISTA };
    comAcesso(TODAS, <CasosNoVisualNovo />);

    const tabela = await screen.findByRole("table", { name: "Casos" });
    expect(within(tabela).getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Situação:\s*Abertos/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Rito:\s*Especial/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
  });

  it("escolher Arquivados mostra o encerrado; filtro sem caso diz como sair dele", async () => {
    respostas["/api/comite-de-conduta/casos"] = { casos: LISTA };
    comAcesso(TODAS, <CasosNoVisualNovo />);
    await screen.findByRole("table", { name: "Casos" });

    fireEvent.click(screen.getByRole("button", { name: /Situação:/ }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Abertos" }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Arquivados" }));
    const tabela = screen.getByRole("table", { name: "Casos" });
    expect(within(tabela).getAllByRole("row").slice(1).map((l) => l.querySelector("td")?.textContent?.slice(0, 12))).toEqual([
      "CC-2026-0001",
    ]);

    fireEvent.click(screen.getByRole("button", { name: /Rito:/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Encaminhamento" }));
    expect(screen.getByText("Nenhum caso com esse filtro. Troque a situação ou o rito acima.")).toBeTruthy();
  });

  it("no celular, os filtros ficam atrás do botão Filtros e a tabela vira cartões", async () => {
    naLargura(390);
    respostas["/api/comite-de-conduta/casos"] = { casos: LISTA };
    comAcesso(TODAS, <CasosNoVisualNovo />);

    await screen.findByRole("list", { name: "Casos" });
    expect(screen.queryByRole("button", { name: /Situação:/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("button", { name: /Situação:/ })).toBeTruthy();
  });

  it("o cartão dos pedidos de afastamento aparece só quando há pedido", async () => {
    respostas["/api/comite-de-conduta/casos"] = { casos: LISTA };
    respostas["/api/comite-de-conduta/afastamentos/pedidos"] = {
      pedidos: [{ id: "a1", caso_id: "k4", registrado_em: "2026-12-08T12:00:00Z", resultado: null, parecer_anexado: false }],
    };
    comAcesso(TODAS, <CasosNoVisualNovo />);

    const cartao = await screen.findByRole("region", { name: "Pedidos de afastamento cautelar" });
    expect(within(cartao).getByText("1 aguarda o parecer")).toBeTruthy();
    expect(within(cartao).getByText("O afastamento é remunerado, não é punição, e nunca recai sobre quem relatou.")).toBeTruthy();
    expect(within(cartao).getByRole("button", { name: "Abrir o pedido" })).toBeTruthy();
  });
});

describe("Recomendações", () => {
  it("a tabela sem a medida recomendada, com a situação e a ação de quem registra", async () => {
    respostas["/api/comite-de-conduta/direcao/recomendacoes"] = {
      registra_decisao: true,
      recomendacoes: [
        { id: "r1", protocolo: "CC-2026-0009", categoria: "A", enviado_a_direcao_em: "2026-12-01T12:00:00Z", decisao: null, comunicada: false },
        { id: "r2", protocolo: "CC-2026-0004", categoria: "B", enviado_a_direcao_em: "2026-11-20T12:00:00Z", decisao: "Aplicada", comunicada: false },
        { id: "r3", protocolo: "CC-2026-0001", categoria: null, enviado_a_direcao_em: "2026-10-20T12:00:00Z", decisao: "Aplicada", comunicada: true },
      ],
    };
    comAcesso(TODAS, <RecomendacoesNoVisualNovo />);

    const tabela = await screen.findByRole("table", { name: "Recomendações do Comitê" });
    expect(cabecalhos(tabela)).toEqual(["Protocolo", "Enviada em", "Situação", "Ação"]);
    const linhas = within(tabela).getAllByRole("row").slice(1);
    expect(linhas.map((l) => l.querySelector("[data-tom]")?.textContent)).toEqual([
      "Aguardando decisão",
      "Falta comunicar",
      "Medida comunicada",
    ]);
    expect(linhas.map((l) => l.querySelector("[data-tom]")?.getAttribute("data-tom"))).toEqual([
      "atencao",
      "informacao",
      "sucesso",
    ]);
    expect(linhas.map((l) => within(l).getByRole("link").textContent)).toEqual(["Decidir", "Anexar a comunicação", "Ler"]);
    expect(within(linhas[0]).getByText("Conduta e relações")).toBeTruthy();
    expect(within(linhas[0]).getByText("01/12/2026")).toBeTruthy();
    expect(screen.getByText("1 Recomendação espera a decisão da Direção e 1 espera a comunicação da medida.")).toBeTruthy();
  });

  it("o Presidente, que só lê, tem Ler em todas", async () => {
    respostas["/api/comite-de-conduta/direcao/recomendacoes"] = {
      registra_decisao: false,
      recomendacoes: [{ id: "r1", protocolo: "CC-2026-0009", categoria: "A", enviado_a_direcao_em: null, decisao: null, comunicada: false }],
    };
    comAcesso(TODAS, <RecomendacoesNoVisualNovo />);

    const tabela = await screen.findByRole("table", { name: "Recomendações do Comitê" });
    expect(within(tabela).getByRole("link").textContent).toBe("Ler");
  });
});

describe("Membros", () => {
  const MEMBROS = {
    data: null,
    pode_cadastrar: false,
    membros: [
      { id: "m1", participante_id: "P1", nome: "Pessoa A", papel: "coordenacao", cadeira: "Coordenação", e_diretor: true, vigencia_inicio: "2026-02-02", vigencia_fim: "2028-02-02", encerrada_em: null, termo_assinado: true, termo: "assinado", situacao: "vigente" },
      { id: "m2", participante_id: "P2", nome: "Pessoa B", papel: "suplente", cadeira: "Suplente", e_diretor: false, vigencia_inicio: "2026-10-20", vigencia_fim: "2028-10-19", encerrada_em: null, termo_assinado: false, termo: "aguardando_assinatura", situacao: "vigente" },
    ],
  };

  it("controle encaixado de hoje e da data, a tabela da referência e o Registro em linha do tempo", async () => {
    respostas["/api/comite-de-conduta/membros"] = MEMBROS;
    respostas["/api/comite-de-conduta/membros/registro"] = {
      registro: [{ acao: "inclusao", pessoa: "Pessoa B", autor: "Pessoa A", detalhe: "", registrado_em: "2026-11-01T12:00:00Z" }],
    };
    comAcesso(TODAS, <MembrosNoVisualNovo />);

    const tabela = await screen.findByRole("table", { name: "Membros do Comitê de Conduta" });
    expect(cabecalhos(tabela)).toEqual(["Membro", "Cadeira", "Vigência", "Termo de sigilo", "Ação"]);
    expect(within(tabela).getByText("Diretor: fica fora da Rota Especial")).toBeTruthy();
    expect(within(tabela).getByText("Aguarda ClickSign").getAttribute("data-tom")).toBe("atencao");
    expect(screen.getByText("2 membros com Participação vigente. 1 ainda sem o Termo assinado.")).toBeTruthy();

    const controle = screen.getByRole("tablist", { name: "Composição" });
    const [hoje, naData] = within(controle).getAllByRole("tab");
    expect(hoje.getAttribute("aria-selected")).toBe("true");
    expect(naData.textContent).toMatch(/^Composição em \d{2}\/\d{2}\/\d{4}$/);
    fireEvent.click(naData);
    await waitFor(() => expect(pedidos.some((url) => url.includes("/membros?data="))).toBe(true));

    const registro = await screen.findByRole("list", { name: "Registro das mudanças" });
    expect(registro.hasAttribute("data-linha-do-tempo")).toBe(true);
    expect(within(registro).getByText(/Pessoa B: Entrou no Comitê/)).toBeTruthy();
  });

  it("Ver abre a gaveta do membro", async () => {
    respostas["/api/comite-de-conduta/membros"] = MEMBROS;
    respostas["/api/comite-de-conduta/membros/registro"] = { registro: [] };
    comAcesso(TODAS, <MembrosNoVisualNovo />);

    fireEvent.click(await screen.findByRole("button", { name: "Ver Pessoa B" }));
    const gaveta = await screen.findByRole("dialog", { name: "Pessoa B" });
    expect(within(gaveta).getByText("Suplente")).toBeTruthy();
  });

  it("Incluir membro só para quem cadastra", async () => {
    respostas["/api/comite-de-conduta/membros"] = { ...MEMBROS, pode_cadastrar: true };
    respostas["/api/comite-de-conduta/membros/registro"] = { registro: [] };
    comAcesso(TODAS, <MembrosNoVisualNovo />);

    expect(await screen.findByRole("button", { name: "Incluir membro" })).toBeTruthy();
  });
});

describe("Guia dos ritos e Configurações", () => {
  it("o Guia é uma grade de quatro cartões, cada um com o link para os casos do rito", () => {
    comAcesso(TODAS, <GuiaNoVisualNovo />);

    const grade = document.querySelector("[data-grade-dos-ritos]")!;
    const ritos = [...grade.children];
    expect(ritos.map((r) => r.getAttribute("data-rito"))).toEqual(["encaminhamento", "rapido", "completo", "especial"]);
    const rapido = ritos[1] as HTMLElement;
    expect(within(rapido).getByText("20 dias corridos")).toBeTruthy();
    expect(within(rapido).getByText("Quem faz:")).toBeTruthy();
    expect(within(rapido).getByRole("link", { name: /Ver os casos deste rito/ }).getAttribute("href")).toBe(
      "/comite-de-conduta/casos?rito=rapido",
    );
    expect(screen.getByText("O prazo de todo rito conta do envio do relato, não da triagem.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir para Minha vez" }).getAttribute("href")).toBe("/comite-de-conduta");
  });

  it("Configurações: um cartão por texto com a versão, e Editar diz a versão que nasce", async () => {
    respostas["/api/comite-de-conduta/configuracoes"] = {
      itens: [
        {
          chave: "entrada",
          rotulo: "Entrada da página pública",
          grupo: "Telas públicas",
          publico: true,
          versoes: [
            { id: "v3", versao: 3, texto: "Texto de agora", autor: "Pessoa A", criado_em: "2026-11-01T12:00:00Z" },
            { id: "v2", versao: 2, texto: "Texto de antes", autor: "Pessoa A", criado_em: "2026-10-01T12:00:00Z" },
          ],
        },
      ],
    };
    respostas["/api/comite-de-conduta/codigo-de-conduta"] = {
      versoes: [
        { id: "c2", versao: 2, vigente_desde: "2026-08-01", nome_arquivo: "c.pdf", tamanho_bytes: 1, autor: "Pessoa A", criado_em: "2026-08-01T12:00:00Z" },
        { id: "c1", versao: 1, vigente_desde: "2025-08-01", nome_arquivo: "c.pdf", tamanho_bytes: 1, autor: "Pessoa A", criado_em: "2025-08-01T12:00:00Z" },
      ],
    };
    comAcesso(TODAS, <ConfiguracoesNoVisualNovo />);

    const cartao = await screen.findByRole("region", { name: "Entrada da página pública" });
    expect(cartao.closest("[data-grade-dos-textos]")).toBeTruthy();
    expect(within(cartao).getByText("versão 3")).toBeTruthy();
    expect(within(cartao).getByText("Texto de agora")).toBeTruthy();
    fireEvent.click(within(cartao).getByRole("button", { name: "Versões anteriores" }));
    expect(within(cartao).getByText("Texto de antes")).toBeTruthy();
    fireEvent.click(within(cartao).getByRole("button", { name: "Editar" }));
    const folha = await screen.findByRole("dialog", { name: "Editar: Entrada da página pública" });
    expect(within(folha).getByText("Ao salvar, nasce a versão 4. A versão 3 fica no histórico.")).toBeTruthy();

    const codigo = await screen.findByRole("region", { name: "Código de Conduta" });
    expect(within(codigo).getByRole("button", { name: "Publicar nova versão" })).toBeTruthy();
    const versoes = codigo.querySelectorAll("[data-versao-do-codigo]");
    expect([...versoes].map((v) => v.querySelector("[data-tom]")?.textContent)).toEqual(["Vigente", "Arquivada"]);
  });
});

describe("com a chave desligada, as seis páginas ficam como hoje", () => {
  it.each([
    ["Minha vez", () => import("@/app/comite-de-conduta/(comite)/page")],
    ["Casos", () => import("@/app/comite-de-conduta/(comite)/casos/page")],
    ["Recomendações do Comitê", () => import("@/app/comite-de-conduta/recomendacoes/page")],
    ["Membros", () => import("@/app/comite-de-conduta/membros/page")],
    ["Guia do rito", () => import("@/app/comite-de-conduta/guia/page")],
    ["Configurações", () => import("@/app/comite-de-conduta/configuracoes/page")],
  ])("%s, sem a faixa, os cartões e as abas do módulo", async (titulo, pagina) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    const { default: Pagina } = await pagina();
    render(<Pagina />);

    expect(screen.getByRole("heading", { level: 1, name: titulo })).toBeTruthy();
    expect(document.querySelector("[data-faixa-do-topo]")).toBeNull();
    expect(document.querySelector("[data-cartao-de-numero]")).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Telas do Comitê de Conduta" })).toBeNull();
  });

  it("e com a chave ligada, a mesma página abre a tela nova", async () => {
    respostas["/api/comite-de-conduta/minha-vez"] = { itens: [] };
    const { default: Pagina } = await import("@/app/comite-de-conduta/(comite)/page");
    render(<Pagina />);

    expect(document.querySelector("[data-faixa-do-topo]")).toBeTruthy();
  });
});
