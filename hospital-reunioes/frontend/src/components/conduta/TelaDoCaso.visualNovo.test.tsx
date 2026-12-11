/**
 * @vitest-environment jsdom
 */

/**
 * O caso do Comitê no visual novo (issue #2408, PRD #2342), igual ao site de
 * referência: a volta fora do cartão; no cartão, o rito, a categoria, o selo
 * e o "Relato anônimo", o link "Como funciona o rito", o protocolo, "Relato
 * enviado em ... · prazo do rito até ..." e o trilho. Embaixo, as abas
 * encaixadas, abertas na etapa atual, e, na lateral, o quadro "O que fazer
 * agora" e "Outras ações do caso", cada botão só para quem pode.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TelaDoCaso } from "./TelaDoCaso";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }) },
  }),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/comite-de-conduta" }));

const CASO = {
  id: "c1",
  protocolo: "CND-2026-0412",
  etapa: "voto",
  rito: "completo",
  escopo: "dentro",
  categoria: "A",
  destino: null,
  situacao: "em_andamento",
  recebido_em: "2026-10-19T13:00:00+00:00",
  prazo_em: "2026-12-18",
  prazo_vencido: false,
  faltam_dias: 19,
  relato: "O coordenador me humilhou na frente da equipe.",
  relator_nome: null,
  papel: "votante",
  trilho: [
    { nome: "Triagem", estado: "concluida" },
    { nome: "Depoimentos", estado: "concluida" },
    { nome: "Relatório", estado: "concluida" },
    { nome: "Voto e ata", estado: "atual" },
    { nome: "Medida", estado: "pendente" },
    { nome: "Retorno e verificação", estado: "pendente" },
  ],
  o_que_fazer_agora: {
    frase: "Votar",
    botao: "VOTAR",
    como_fazer: ["a", "b", "c"],
    acao: "votar",
    bloqueio: null,
  },
  contestacao: null,
  pode_contestar: false,
  prorrogacao: { justificativa: null, bloqueio: null },
  orientacao: null,
  triagem_em: "2026-10-20T10:00:00+00:00",
  conferida_em: null,
  encerrado_em: null,
  desfecho: null,
  pode_registrar_afastamento: false,
  trilha: null,
  nivel_do_prazo: 2,
  rotulo_do_selo: "No prazo",
};

let corpo: Record<string, unknown> = CASO;
let podeConvidar = false;
let recusa: string | null = null;

beforeEach(() => {
  podeConvidar = false;
  recusa = null;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, opcoes?: RequestInit) => {
      if (opcoes?.method === "POST" && recusa) {
        return { ok: false, status: 409, json: async () => ({ detail: recusa }) } as Response;
      }
      const resposta = url.endsWith("/casos/c1")
        ? corpo
        : url.endsWith("/convites")
          ? { pode_convidar: podeConvidar, convites: [] }
          : {};
      return { ok: true, status: 200, json: async () => resposta } as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function montar(caso: Record<string, unknown>, visualNovo = true) {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", visualNovo ? "1" : "0");
  corpo = caso;
  render(<TelaDoCaso casoId="c1" />);
  await screen.findAllByText(/CND-2026-0412/);
}

function cartao(): HTMLElement {
  return document.querySelector("[data-cartao-do-caso]") as HTMLElement;
}

function outrasAcoes(): HTMLElement {
  return screen.getByRole("region", { name: "Outras ações do caso" });
}

describe("o cartão do caso do Comitê (issue #2408)", () => {
  it("o protocolo como título, as etiquetas e o link do guia do rito, com a volta fora", async () => {
    await montar({ ...CASO, papel: "membro" });

    expect(within(cartao()).getByRole("heading", { level: 1, name: "CND-2026-0412" })).not.toBeNull();
    expect(within(cartao()).getByText("Rito Completo")).not.toBeNull();
    const selo = cartao().querySelector("[data-nivel]") as HTMLElement;
    expect(selo.getAttribute("data-nivel")).toBe("2");
    expect(within(cartao()).getByText("Relato anônimo")).not.toBeNull();
    const guia = within(cartao()).getByRole("link", { name: /Como funciona o rito Completo/ });
    expect(guia.getAttribute("href")).toContain("/comite-de-conduta");
    const volta = screen.getByRole("link", { name: /Voltar aos casos/ });
    expect(cartao().contains(volta)).toBe(false);
    expect(document.querySelector("[data-acao-da-faixa]")).toBeNull();
  });

  it("o detalhe diz quando o relato foi enviado e até quando vai o prazo do rito", async () => {
    await montar(CASO);

    expect(within(cartao()).getByText("Relato enviado em 19/10/2026 · prazo do rito até 18/12/2026")).not.toBeNull();
  });

  it("o trilho vira as etapas, com a atual marcada", async () => {
    await montar(CASO);

    const etapas = Array.from(cartao().querySelectorAll<HTMLElement>("[data-etapa]"));
    expect(etapas.map((e) => e.dataset.etapa)).toEqual(["feita", "feita", "feita", "atual", "pendente", "pendente"]);
    expect(etapas[3].getAttribute("aria-current")).toBe("step");
  });
});

describe("as abas do caso do Comitê (issue #2408)", () => {
  it("seis abas encaixadas, abertas na etapa atual", async () => {
    await montar(CASO);

    const abas = screen.getAllByRole("tab").map((a) => a.textContent);
    expect(abas).toEqual([
      "Triagem",
      "Depoimentos e relatório",
      "Voto e ata",
      "Medida e retorno",
      "Relato original e anexos",
      "Mensagens e trilha",
    ]);
    expect(screen.getByRole("tab", { name: "Voto e ata" }).getAttribute("aria-selected")).toBe("true");
  });

  it("na triagem, abre na aba Triagem", async () => {
    await montar({ ...CASO, etapa: "triagem" });

    expect(screen.getByRole("tab", { name: "Triagem" }).getAttribute("aria-selected")).toBe("true");
  });

  it("o relato original fica na aba dele", async () => {
    await montar(CASO);

    expect(screen.queryByText("O coordenador me humilhou na frente da equipe.")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Relato original e anexos" }));
    expect(screen.getByText("O coordenador me humilhou na frente da equipe.")).not.toBeNull();
  });
});

describe("a lateral do caso do Comitê (issue #2408)", () => {
  it("O que fazer agora traz a frase, a etapa, o prazo grande e um só botão cheio", async () => {
    await montar(CASO);

    const quadro = screen.getByRole("region", { name: "O que fazer agora" });
    expect(within(quadro).getAllByText("Votar")).toHaveLength(2);
    expect(within(quadro).getByText("Etapa: Voto")).not.toBeNull();
    expect(within(quadro).getByText("19 dias")).not.toBeNull();
    expect(within(quadro).getByText("prazo do rito, contado do envio")).not.toBeNull();
    const cheios = Array.from(quadro.querySelectorAll('[data-variante="cheio"]'));
    expect(cheios.map((b) => b.textContent)).toEqual(["Votar"]);
  });

  it("o prazo vencido sai em vermelho, como venceu há N dias", async () => {
    await montar({ ...CASO, faltam_dias: -35, prazo_vencido: true });

    const quadro = screen.getByRole("region", { name: "O que fazer agora" });
    const prazo = within(quadro).getByText("venceu há 35 dias");
    expect(prazo.getAttribute("data-vencido")).toBe("");
  });

  it("Outras ações: só os botões de quem pode", async () => {
    await montar({ ...CASO, papel: null, prorrogacao: null });

    const botoes = within(outrasAcoes()).queryAllByRole("button").map((b) => b.textContent);
    expect(botoes).toEqual(["Declarar impedimento"]);
  });

  it("Outras ações: quem pode tudo vê os seis", async () => {
    podeConvidar = true;
    await montar({
      ...CASO,
      papel: "coordenacao",
      pode_registrar_afastamento: true,
      trilha: { pode_baixar_dossie: true, linha_do_tempo: [], gavetas: [], conferencia: { intacta: true, texto: "ok" } },
    });

    await within(outrasAcoes()).findByRole("button", { name: /Convidar ao caso/ });
    const botoes = within(outrasAcoes()).getAllByRole("button").map((b) => b.textContent);
    expect(botoes).toEqual([
      "Prorrogar o prazo",
      "Convidar ao caso",
      "Sinalizar ao NSP",
      "Pedir afastamento cautelar",
      "Baixar o dossiê do caso",
      "Declarar impedimento",
    ]);
    expect(within(outrasAcoes()).getByRole("button", { name: "Declarar impedimento" }).getAttribute("data-variante")).toBe(
      "destrutivo",
    );
  });

  it("o prazo já prorrogado ou travado não oferece Prorrogar", async () => {
    await montar({ ...CASO, prorrogacao: { justificativa: null, bloqueio: "Só o rito Completo prorroga." } });

    expect(within(outrasAcoes()).queryByRole("button", { name: "Prorrogar o prazo" })).toBeNull();
  });
});

describe("o caso do Comitê com a chave desligada (issue #2408)", () => {
  it("fica como hoje: sem cartão do caso, sem abas, com o trilho de antes", async () => {
    await montar(CASO, false);

    expect(cartao()).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getByRole("list", { name: "Trilho do rito" })).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "CND-2026-0412" })).not.toBeNull();
  });
});

describe("as correções da revisão do caso do Comitê (issue #2408)", () => {
  it("o relato de quem não vê o nome do relator não sai como anônimo", async () => {
    await montar({ ...CASO, papel: "convidado", relator_nome: null });

    expect(within(cartao()).queryByText("Relato anônimo")).toBeNull();
  });

  it("para a fila comum, o relato identificado não sai como anônimo", async () => {
    await montar({ ...CASO, papel: "coordenacao", relator_nome: "Pessoa de Teste" });

    expect(within(cartao()).queryByText("Relato anônimo")).toBeNull();
  });

  it("a recusa do servidor ao prorrogar aparece dentro da folha lateral", async () => {
    recusa = "O prazo já foi prorrogado.";
    await montar({ ...CASO, papel: "coordenacao" });

    fireEvent.click(within(outrasAcoes()).getByRole("button", { name: "Prorrogar o prazo" }));
    const folha = screen.getByRole("dialog");
    fireEvent.change(within(folha).getByRole("textbox"), { target: { value: "Faltam depoimentos." } });
    fireEvent.click(within(folha).getByRole("button", { name: "PRORROGAR POR 30 DIAS" }));

    expect((await within(folha).findByRole("alert")).textContent).toBe("O prazo já foi prorrogado.");
  });

  it("o afastamento já registrado continua ao alcance de quem não pode pedir outro", async () => {
    await montar({
      ...CASO,
      pode_registrar_afastamento: false,
      afastamentos: [
        {
          id: "a1",
          rota: "comum",
          quem: "Pessoa Citada",
          motivo: "Risco à apuração.",
          registrado_em: "2026-10-21T10:00:00+00:00",
          resultado: "afastar",
          entregas: { dp: null, juridico: null },
          parecer: null,
          pode_registrar_entrega: true,
          pode_anexar_parecer: false,
        },
      ],
    });

    expect(within(outrasAcoes()).queryByRole("button", { name: "Pedir afastamento cautelar" })).toBeNull();
    fireEvent.click(within(outrasAcoes()).getByRole("button", { name: "Afastamentos cautelares" }));
    expect(within(screen.getByRole("dialog")).getByText(/Pessoa Citada/)).not.toBeNull();
  });
});
