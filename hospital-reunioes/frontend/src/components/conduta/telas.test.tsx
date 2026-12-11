/**
 * @vitest-environment jsdom
 */

/**
 * As telas do Comitê de Conduta (issue #1824): MINHA VEZ, Casos e a tela do
 * caso, com a caixa "O QUE FAZER AGORA".
 *
 * Quem decide o que cada pessoa pode fazer é o servidor (a caixa vem pronta,
 * com o motivo do botão bloqueado). O que se trava aqui é o que a tela mostra
 * e o que ela pede ao servidor.
 *
 * jsdom não mede largura. O que segura a tela a 375 px é não ter largura fixa
 * nenhuma e empilhar botões e filtros no celular (`w-full sm:w-auto`,
 * `grid-cols-1 sm:grid-cols-2`).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CasosDoComite } from "./CasosDoComite";
import { MinhaVez } from "./MinhaVez";
import { OQueFazerAgora } from "./OQueFazerAgora";
import { TelaDoCaso } from "./TelaDoCaso";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/comite-de-conduta" }));

let respostas: Record<string, unknown>;
let chamadas: { url: string; method: string; body: unknown }[];

beforeEach(() => {
  chamadas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null });
      const chave = Object.keys(respostas).find((k) => url.endsWith(k)) ?? "";
      return { ok: true, status: 200, json: async () => respostas[chave] ?? {} } as Response;
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ITEM = {
  id: "c1",
  protocolo: "CC-AB12-CD34",
  etapa: "triagem",
  rito: null,
  acao: "Confirmar a triagem",
  prazo_em: null,
  prazo_vencido: false,
  faltam_dias: null,
};

describe("MINHA VEZ", () => {
  it("vazia, diz que nada depende da pessoa", async () => {
    respostas = { "/minha-vez": { itens: [] } };
    render(<MinhaVez />);

    expect(await screen.findByText("Nada depende de você agora.")).toBeTruthy();
  });

  it("sem o Termo assinado, diz que falta assinar e não oferece caso (issue #1823)", async () => {
    respostas = { "/minha-vez": { itens: [], termo_pendente: true } };
    render(<MinhaVez />);

    expect(await screen.findByText("Falta assinar o Termo de Confidencialidade e Posse.")).toBeTruthy();
    expect(screen.getByText(/chegou no seu e-mail profissional pela ClickSign/)).toBeTruthy();
    expect(screen.queryByText("Nada depende de você agora.")).toBeNull();
    expect(screen.queryByRole("link", { name: "ABRIR O MAIS URGENTE" })).toBeNull();
  });

  it("mostra protocolo, etapa, ação e prazo, na ordem do servidor", async () => {
    respostas = {
      "/minha-vez": {
        itens: [
          { ...ITEM, id: "c2", protocolo: "CC-ZZZZ-0001", etapa: "encaminhamento", acao: "Enviar a orientação", faltam_dias: 2 },
          { ...ITEM, faltam_dias: 12, etapa: "apuracao", acao: "Conferir a triagem" },
        ],
      },
    };
    render(<MinhaVez />);

    const lista = await screen.findByRole("list", { name: "O que depende de você" });
    const linhas = within(lista).getAllByRole("listitem");
    expect(linhas.map((l) => l.textContent)).toEqual([
      "CC-ZZZZ-0001Faltam 2 diasEncaminhamentoEnviar a orientação",
      "CC-AB12-CD34Faltam 12 diasApuraçãoConferir a triagem",
    ]);
    expect(screen.getByRole("link", { name: "ABRIR O MAIS URGENTE" }).getAttribute("href")).toBe(
      "/comite-de-conduta/casos/c2"
    );
  });
});

describe("Casos", () => {
  it("filtra por situação e por rito no servidor", async () => {
    respostas = { "/casos": { casos: [] }, "?situacao=encerrado": { casos: [] }, "&rito=completo": { casos: [] } };
    render(<CasosDoComite />);
    await screen.findByText("Nenhum caso com esse filtro.");

    fireEvent.click(screen.getByRole("combobox", { name: "Situação" }));
    fireEvent.click(screen.getByRole("option", { name: "Encerrado" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Rito" }));
    fireEvent.click(screen.getByRole("option", { name: "Completo" }));

    await waitFor(() =>
      expect(chamadas.at(-1)?.url).toBe("/api/comite-de-conduta/casos?situacao=encerrado&rito=completo")
    );
  });

  it("cada caso mostra protocolo, rito, etapa e prazo, e marca o vencido", async () => {
    respostas = {
      "/casos": {
        casos: [
          { id: "c1", protocolo: "CC-AB12-CD34", etapa: "apuracao", rito: "rapido", categoria: "A", situacao: "em_andamento", prazo_em: "2026-11-01", prazo_vencido: true, faltam_dias: -3 },
        ],
      },
    };
    render(<CasosDoComite />);

    const caso = await screen.findByRole("link", { name: /CC-AB12-CD34/ });
    expect(caso.textContent).toBe("CC-AB12-CD34Venceu há 3 diasRápido, apuraçãoPrazo vencido registrado");
  });

  it("o caso sinalizado pela Ouvidoria diz a origem, e o do canal não (issue #1849)", async () => {
    const base = { etapa: "triagem", rito: null, categoria: null, situacao: "em_triagem", prazo_em: null, prazo_vencido: false, faltam_dias: null };
    respostas = {
      "/casos": {
        casos: [
          { ...base, id: "c1", protocolo: "CC-AB12-CD34", origem: "ouvidoria" },
          { ...base, id: "c2", protocolo: "CC-EF56-GH78", origem: "canal" },
        ],
      },
    };
    render(<CasosDoComite />);

    const daOuvidoria = await screen.findByRole("link", { name: /CC-AB12-CD34/ });
    expect(daOuvidoria.textContent).toContain("Origem: Ouvidoria");
    expect(screen.getByRole("link", { name: /CC-EF56-GH78/ }).textContent).not.toContain("Origem");
  });
});

describe("a caixa O QUE FAZER AGORA", () => {
  const CAIXA = {
    frase: "Leia o resumo. Confirme se o caso é do canal e qual o rito.",
    botao: "CONFIRMAR TRIAGEM",
    como_fazer: ["Leia o relato original", "Confira cada sugestão", "Se faltar informação, pergunte ao denunciante"],
    acao: "confirmar_triagem",
    bloqueio: null,
  };

  it("mostra a frase, o botão e o Como fazer em três linhas ao toque", () => {
    const aoAgir = vi.fn();
    render(<OQueFazerAgora caixa={CAIXA} aoAgir={aoAgir} />);

    expect(screen.getByText(CAIXA.frase)).toBeTruthy();
    expect(screen.queryByText("Confira cada sugestão")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Como fazer" }));
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(CAIXA.como_fazer);

    fireEvent.click(screen.getByRole("button", { name: "CONFIRMAR TRIAGEM" }));
    expect(aoAgir).toHaveBeenCalledWith("confirmar_triagem");
  });

  it("botão bloqueado fica desligado e mostra o motivo numa linha", () => {
    const aoAgir = vi.fn();
    render(<OQueFazerAgora caixa={{ ...CAIXA, bloqueio: "Só a coordenação confirma a triagem." }} aoAgir={aoAgir} />);

    const botao = screen.getByRole("button", { name: "CONFIRMAR TRIAGEM" }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(screen.getByText("Só a coordenação confirma a triagem.")).toBeTruthy();
  });
});

const CASO = {
  id: "c1",
  protocolo: "CC-AB12-CD34",
  etapa: "encaminhamento",
  rito: "encaminhamento",
  escopo: "fora",
  categoria: "F",
  destino: "dp",
  situacao: "em_andamento",
  prazo_em: "2026-11-27",
  prazo_vencido: false,
  faltam_dias: 4,
  relato: "Meu banco de horas está errado há três meses.",
  papel: "coordenacao",
  trilho: [
    { nome: "Triagem", estado: "atual" },
    { nome: "Encaminhado", estado: "pendente" },
  ],
  o_que_fazer_agora: {
    frase: "Este relato parece não ser do canal. Confira e envie a orientação.",
    botao: "ENVIAR ORIENTAÇÃO",
    como_fazer: ["a", "b", "c"],
    acao: "enviar_orientacao",
    bloqueio: null,
  },
  contestacao: null,
  pode_contestar: false,
  prorrogacao: null,
  orientacao: "Seu relato foi lido pelo Comitê. O assunto não é tratado neste canal. Procure o Departamento Pessoal.",
  triagem_em: "2026-11-20T10:00:00+00:00",
  conferida_em: "2026-11-20T11:00:00+00:00",
  encerrado_em: null,
  desfecho: null,
};

describe("a tela do caso", () => {
  it("mostra o trilho, o prazo, a resposta padrão e o relato", async () => {
    respostas = { "/casos/c1": CASO };
    render(<TelaDoCaso casoId="c1" />);

    expect((await screen.findByLabelText("Prazo")).textContent).toBe("Faltam 4 dias");
    const trilho = screen.getByRole("list", { name: "Trilho do rito" });
    expect(within(trilho).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Triagem", "Encaminhado"]);
    expect(within(screen.getByRole("region", { name: "Orientação" })).getByText(CASO.orientacao)).toBeTruthy();
    expect(screen.getByText(CASO.relato)).toBeTruthy();
  });

  it("quem relatou com identificação aparece pelo nome junto do relato, e o anônimo não (#1843)", async () => {
    respostas = { "/casos/c1": { ...CASO, relator_nome: "Joana Prudente" } };
    render(<TelaDoCaso casoId="c1" />);

    const relato = await screen.findByRole("region", { name: "Relato original" });
    expect(within(relato).getByText("Relatou com identificação: Joana Prudente")).toBeTruthy();

    cleanup();
    respostas = { "/casos/c1": { ...CASO, relator_nome: null } };
    render(<TelaDoCaso casoId="c1" />);
    const anonimo = await screen.findByRole("region", { name: "Relato original" });
    expect(within(anonimo).queryByText(/Relatou com identificação/)).toBeNull();
  });

  it("o caso vindo da Ouvidoria mostra os Dados mínimos e, com o aceite, o contato (#2371)", async () => {
    respostas = {
      "/casos/c1": {
        ...CASO,
        relator_nome: "Joana Prudente",
        relator_contato: "joana@exemplo.com, 31988887777",
        dados_da_ouvidoria: {
          preenchidos: { profissional: "Técnica de enfermagem", setor: "Enfermaria do 4o andar" },
          nao_informados: { data: "Não lembra o dia." },
        },
      },
    };
    render(<TelaDoCaso casoId="c1" />);

    const relato = await screen.findByRole("region", { name: "Relato original" });
    expect(within(relato).getByText(/Contato: joana@exemplo.com, 31988887777/)).toBeTruthy();
    const dados = within(relato).getByLabelText("Dados mínimos da Ouvidoria");
    expect(dados.textContent).toContain("Profissional citado: Técnica de enfermagem");
    expect(dados.textContent).toContain("Data ou período: Não informado pelo manifestante (Não lembra o dia.)");

    cleanup();
    respostas = { "/casos/c1": { ...CASO, relator_contato: null, dados_da_ouvidoria: null } };
    render(<TelaDoCaso casoId="c1" />);
    const semAceite = await screen.findByRole("region", { name: "Relato original" });
    expect(within(semAceite).queryByText(/Contato:/)).toBeNull();
  });

  it("declarado o impedimento, o caso sai da tela e ela leva de volta aos casos (#1828)", async () => {
    respostas = { "/casos/c1": CASO, "/casos/c1/impedimento": { caso: {} } };
    render(<TelaDoCaso casoId="c1" />);

    fireEvent.click(await screen.findByRole("button", { name: "DECLARAR IMPEDIMENTO" }));
    fireEvent.click(screen.getByLabelText("Relação pessoal"));
    fireEvent.click(screen.getByRole("button", { name: "CONFIRMAR IMPEDIMENTO" }));

    const aviso = await screen.findByRole("status");
    expect(aviso.textContent).toContain("Você se declarou impedido neste caso e não tem mais acesso a ele.");
    expect(screen.queryByText(CASO.relato)).toBeNull();
    expect(within(aviso).getByRole("link", { name: "Voltar aos casos" }).getAttribute("href")).toBe(
      "/comite-de-conduta/casos"
    );
  });

  it("no Encaminhamento, um clique envia a orientação e encerra", async () => {
    respostas = { "/casos/c1": CASO, "/casos/c1/encaminhamento": { caso: {} } };
    render(<TelaDoCaso casoId="c1" />);

    fireEvent.click(await screen.findByRole("button", { name: "ENVIAR ORIENTAÇÃO" }));

    await waitFor(() =>
      expect(chamadas.some((c) => c.method === "POST" && c.url === "/api/comite-de-conduta/casos/c1/encaminhamento")).toBe(true)
    );
  });

  it("a coordenação confirma a triagem pelo formulário", async () => {
    respostas = {
      "/casos/c1": {
        ...CASO,
        etapa: "triagem",
        rito: null,
        triagem_em: null,
        orientacao: null,
        o_que_fazer_agora: { ...CASO.o_que_fazer_agora, botao: "CONFIRMAR TRIAGEM", acao: "confirmar_triagem" },
      },
      "/casos/c1/triagem": { caso: {} },
    };
    render(<TelaDoCaso casoId="c1" />);

    fireEvent.click(await screen.findByRole("button", { name: "CONFIRMAR TRIAGEM" }));
    const formulario = screen.getByRole("form", { name: "Confirmar a triagem" });
    fireEvent.click(within(formulario).getByLabelText("Dentro do canal"));
    fireEvent.click(within(formulario).getByRole("combobox", { name: "Categoria" }));
    fireEvent.click(within(formulario).getByRole("option", { name: "A. Conduta e relações" }));
    fireEvent.click(within(formulario).getByRole("combobox", { name: "Rito" }));
    fireEvent.click(within(formulario).getByRole("option", { name: "Completo (30 dias corridos, prorrogável uma vez)" }));
    fireEvent.click(within(formulario).getByRole("button", { name: "CONFIRMAR TRIAGEM" }));

    await waitFor(() =>
      expect(chamadas.find((c) => c.url.endsWith("/casos/c1/triagem"))?.body).toEqual({
        escopo: "dentro",
        categoria: "A",
        rito: "completo",
        destino: null,
      })
    );
  });

  it("o Completo mostra a prorrogação bloqueada com o motivo", async () => {
    respostas = {
      "/casos/c1": {
        ...CASO,
        rito: "completo",
        etapa: "apuracao",
        prorrogacao: { justificativa: null, bloqueio: "Só a coordenação prorroga o prazo." },
      },
    };
    render(<TelaDoCaso casoId="c1" />);

    const botao = (await screen.findByRole("button", { name: "PRORROGAR PRAZO" })) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(screen.getByText("Só a coordenação prorroga o prazo.")).toBeTruthy();
  });

  it("na Apuração, ADICIONAR PESSOA A OUVIR abre o cartão novo, e a tela mostra os depoimentos", async () => {
    respostas = {
      "/casos/c1": {
        ...CASO,
        rito: "rapido",
        etapa: "apuracao",
        orientacao: null,
        o_que_fazer_agora: {
          ...CASO.o_que_fazer_agora,
          botao: "ADICIONAR PESSOA A OUVIR",
          acao: "adicionar_pessoa",
          bloqueio: null,
        },
        depoimentos: [],
        avanco_da_apuracao: null,
      },
    };
    render(<TelaDoCaso casoId="c1" />);

    fireEvent.click(await screen.findByRole("button", { name: "ADICIONAR PESSOA A OUVIR" }));

    expect(screen.getByRole("form", { name: "Adicionar pessoa a ouvir" })).toBeTruthy();
  });

  it("no Voto, VOTAR da caixa abre o formulário do voto (#1833)", async () => {
    respostas = {
      "/casos/c1": {
        ...CASO,
        rito: "rapido",
        etapa: "voto",
        orientacao: null,
        o_que_fazer_agora: {
          frase: "Leia o dossiê e vote. Seu voto fica oculto até todos votarem.",
          botao: "VOTAR",
          como_fazer: ["a", "b", "c"],
          acao: "votar",
          bloqueio: null,
        },
        votacao: {
          rodada: 1,
          votantes: 3,
          votaram: 0,
          meu_voto: null,
          pode_votar: true,
          bloqueio_do_voto: null,
          reuniao_curta_convocada: false,
          rodadas: [],
          resultado: null,
          concluida: null,
          pode_concluir: false,
          bloqueio_da_conclusao: "Só a coordenação conclui a votação.",
        },
        trava: { itens: [], preenchida_em: null, pode_preencher: true, ciencia: [] },
      },
    };
    render(<TelaDoCaso casoId="c1" />);

    const caixa = await screen.findByRole("region", { name: "O que fazer agora" });
    expect(screen.queryByRole("form", { name: "Seu voto" })).toBeNull();
    fireEvent.click(within(caixa).getByRole("button", { name: "VOTAR" }));

    const voto = screen.getByRole("form", { name: "Seu voto" });
    expect(within(voto).getByLabelText("Procedente")).toBeTruthy();
  });
});

describe("Sinalizar ao NSP (issue #1850)", () => {
  const NOTA = "Risco de queda no corredor da ala B: piso molhado sem sinalização à noite.";
  const PENDENTE = { texto: NOTA, escrita_em: "2026-11-20T10:00:00+00:00", enviada_em: null };

  it("o membro escreve a nota e a tela a manda ao servidor", async () => {
    respostas = { "/casos/c1": { ...CASO, papel: "membro", notas_ao_nsp: [] }, "/casos/c1/nota-ao-nsp": { caso: {} } };
    render(<TelaDoCaso casoId="c1" />);

    const lateral = await screen.findByRole("region", { name: "Sinalizar ao NSP" });
    fireEvent.click(within(lateral).getByRole("button", { name: "SINALIZAR AO NSP" }));
    fireEvent.change(within(lateral).getByLabelText("Nota ao Núcleo"), { target: { value: NOTA } });
    fireEvent.click(within(lateral).getByRole("button", { name: "SALVAR A NOTA" }));

    await waitFor(() =>
      expect(chamadas.find((c) => c.method === "POST" && c.url === "/api/comite-de-conduta/casos/c1/nota-ao-nsp")?.body).toEqual({
        texto: NOTA,
      })
    );
  });

  it("para o membro, o envio fica bloqueado com o motivo", async () => {
    respostas = { "/casos/c1": { ...CASO, papel: "membro", notas_ao_nsp: [PENDENTE] } };
    render(<TelaDoCaso casoId="c1" />);

    const lateral = await screen.findByRole("region", { name: "Sinalizar ao NSP" });
    expect(within(lateral).getByText(NOTA)).toBeTruthy();
    const enviar = within(lateral).getByRole("button", { name: "ENVIAR AO NSP" }) as HTMLButtonElement;
    expect(enviar.disabled).toBe(true);
    expect(within(lateral).getByText("Só a coordenação envia a nota ao Núcleo.")).toBeTruthy();
  });

  it("a coordenação envia a nota que espera", async () => {
    respostas = {
      "/casos/c1": { ...CASO, papel: "coordenacao", notas_ao_nsp: [PENDENTE] },
      "/casos/c1/nota-ao-nsp/envio": { caso: {} },
    };
    render(<TelaDoCaso casoId="c1" />);

    const lateral = await screen.findByRole("region", { name: "Sinalizar ao NSP" });
    fireEvent.click(within(lateral).getByRole("button", { name: "ENVIAR AO NSP" }));

    await waitFor(() =>
      expect(
        chamadas.some((c) => c.method === "POST" && c.url === "/api/comite-de-conduta/casos/c1/nota-ao-nsp/envio")
      ).toBe(true)
    );
  });

  it("a nota enviada mostra a data do envio", async () => {
    respostas = {
      "/casos/c1": { ...CASO, notas_ao_nsp: [{ ...PENDENTE, enviada_em: "2026-11-21T13:00:00+00:00" }] },
    };
    render(<TelaDoCaso casoId="c1" />);

    const lateral = await screen.findByRole("region", { name: "Sinalizar ao NSP" });
    expect(within(lateral).getByText("Enviada ao Núcleo em 21/11/2026")).toBeTruthy();
    expect(within(lateral).queryByRole("button", { name: "ENVIAR AO NSP" })).toBeNull();
  });
});

describe("Convidar para o caso (issue #1825)", () => {
  it("a coordenação convida o apurador pelo e-mail", async () => {
    respostas = { "/casos/c1": CASO, "/casos/c1/convites": { pode_convidar: true, convites: [] } };
    render(<TelaDoCaso casoId="c1" />);

    const convite = await screen.findByRole("region", { name: "Convidar para o caso" });
    fireEvent.click(within(convite).getByLabelText("Apurador designado"));
    fireEvent.change(within(convite).getByLabelText("E-mail"), { target: { value: "ana@hsm.com.br" } });
    fireEvent.change(within(convite).getByLabelText(/Nome completo/), { target: { value: "Ana Apuradora" } });
    fireEvent.click(within(convite).getByRole("button", { name: "CONVIDAR" }));

    await waitFor(() =>
      expect(chamadas.find((c) => c.method === "POST" && c.url === "/api/comite-de-conduta/casos/c1/convites")?.body).toEqual({
        email: "ana@hsm.com.br",
        nome: "Ana Apuradora",
        motivo: "apurador",
      })
    );
  });

  it("mostra cada convidado e em que pé está o termo", async () => {
    respostas = {
      "/casos/c1": CASO,
      "/casos/c1/convites": {
        pode_convidar: true,
        convites: [
          { participante_id: "A1", nome: "Ana Apuradora", motivo: "apurador", papel: "Apurador designado", termo: "assinado" },
          { participante_id: "B1", nome: "Beto da CIPA", motivo: "cipa", papel: "Membro da CIPA", termo: "aguardando_assinatura" },
        ],
      },
    };
    render(<TelaDoCaso casoId="c1" />);

    const lista = await screen.findByRole("list", { name: "Convidados" });
    expect(within(lista).getAllByRole("listitem").map((l) => l.textContent)).toEqual([
      "Ana Apuradora, Apurador designadoTermo assinado",
      "Beto da CIPA, Membro da CIPAEsperando a assinatura do termo",
    ]);
  });

  it("quem não pode convidar não vê o convite", async () => {
    respostas = { "/casos/c1": CASO, "/casos/c1/convites": { pode_convidar: false, convites: [] } };
    render(<TelaDoCaso casoId="c1" />);

    await screen.findByText(CASO.relato);
    await waitFor(() => expect(chamadas.some((c) => c.url.endsWith("/casos/c1/convites"))).toBe(true));
    expect(screen.queryByRole("region", { name: "Convidar para o caso" })).toBeNull();
  });
});

const PASTAS = [resolve(process.cwd(), "src/components/conduta"), resolve(process.cwd(), "src/app/comite-de-conduta")];

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(nome) && !nome.includes(".test.") ? [caminho] : [];
  });
}

describe("as telas a 375 px", () => {
  it("o detector acha os arquivos das telas (piso)", () => {
    expect(PASTAS.flatMap(arquivos).length).toBeGreaterThanOrEqual(9);
  });

  it("nenhuma largura fixa, que quebraria a tela a 375 px", () => {
    for (const caminho of PASTAS.flatMap(arquivos)) {
      expect(readFileSync(caminho, "utf8"), caminho).not.toMatch(/\b(?:min-)?w-\[\d+px\]|\bw-(?:9[6-9]|[1-9]\d{2,})\b/);
    }
  });

  it("sem travessão nem meia-risca", () => {
    for (const caminho of PASTAS.flatMap(arquivos)) {
      const texto = readFileSync(caminho, "utf8");
      expect(texto.includes(String.fromCharCode(0x2014)), caminho).toBe(false);
      expect(texto.includes(String.fromCharCode(0x2013)), caminho).toBe(false);
    }
  });
});
