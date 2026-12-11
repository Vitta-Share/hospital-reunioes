/**
 * @vitest-environment jsdom
 */

/**
 * A tela única da triagem (issue #1992).
 *
 * O relato, as respostas e os anexos à esquerda; a sugestão à direita, marcada
 * como "Sugestão", com a justificativa, a confiança em palavras e os alertas à
 * vista. Nas faixas A e B e na revisão forçada, Confirmar só libera com cada
 * campo marcado, e não há "aceitar tudo"; nas faixas C, D e E é um clique. A
 * notificação para classificar manualmente abre sem sugestão, com os campos em
 * branco. O que o sistema calcula aparece na tela.
 *
 * Desde a issue #2532 a tela mostra o tipo do Notivisa, a sublista, o grau de
 * dano com as palavras do Notivisa e o sistema de destino, e a Presidência os
 * corrige só com as opções da tabela. O evento da lista "possível" mostra o
 * prazo de 72 horas já correndo e só se resolve confirmando ou descartando,
 * com o motivo.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CAMPOS } from "@/lib/seguranca-do-paciente/triagem";

// O texto literal da seção 17 da especificação (tela "Triagem de caso grave"),
// e não a constante: trocar o texto da tela tem que quebrar este teste.
const LINHA_DO_CASO_GRAVE = "Caso grave: confirme cada campo. O prazo legal já está correndo.";
import { TriagemDoCaso } from "./TriagemDoCaso";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({
    participante: { id: "P1", nome_completo: "Pessoa", email: "p@hsm", recursos_nsp: ["triagem"] },
    loading: false,
    error: null,
  }),
}));

const CASO = {
  id: "c1",
  protocolo: "NSP-2026-0007",
  estado: "recebida",
  origem: "qr",
  relato: "A bomba de infusão alarmou e ninguém ouviu.",
  leito_ou_atendimento: "Leito 4",
  setor: "UTI Adulto",
  data_ocorrencia: "2026-11-09",
  turno: "noite",
  chegou_ao_paciente: "sem_dano",
  grave_ou_morte: null,
  criado_em: "2026-11-10T13:00:00+00:00",
  anexos: [],
};

const CLINICO = "Incidentes relacionados a falhas em processo ou procedimento clínico";
const QUEDA = "Queda do paciente";
const TIPOS = [
  {
    nome: CLINICO,
    sublista: [
      { pergunta: "Procedimento / Processo envolvido", opcoes: ["Triagem", "Consulta"], multipla: false },
      { pergunta: "Problema ocorrido", opcoes: ["Incompleto / inadequado", "Não efetuado quando indicado"], multipla: false },
    ],
  },
  {
    nome: QUEDA,
    sublista: [
      { pergunta: "Tipo de queda", opcoes: ["Desmaio", "Escorregar"], multipla: false },
      { pergunta: "Queda envolvendo / local do incidente", opcoes: ["Banheiro", "Cama / leito"], multipla: true },
    ],
  },
];

const SUGESTAO = {
  assunto: "Alarme de bomba de infusão sem resposta",
  natureza: "incidente_sem_dano",
  grau_de_dano: "nenhum",
  notivisa: {
    tipo: CLINICO,
    sublista: { "Procedimento / Processo envolvido": "Triagem", "Problema ocorrido": "Não efetuado quando indicado" },
    destino: "notivisa",
  },
  incidente: "Alarme inoperante",
  evento: { situacao: "nao", item: null, motivo: "Nenhum item da lista." },
  iras: false,
  risco_de_imagem: false,
  protocolo_basico: "nenhum",
  canais: ["NSP"],
  motivo_do_encaminhamento: null,
  faixa: "D",
  revisao: "confirmacao_simples",
  justificativa: "O alarme não foi atendido e o paciente não teve dano.",
  confianca: "media",
  motivo_da_confianca: "O relato não diz quanto tempo durou.",
  alertas: ["Confira se houve outro alarme no mesmo turno."],
  perguntas_de_esclarecimento: ["Quanto tempo o alarme tocou sem resposta?"],
  divergencias: null,
  frequencia: null,
  prioridade: null,
};

const CONTEXTO = {
  recorrencia: 3,
  janela_da_recorrencia_dias: 60,
  parecidos: [
    { id: "p1", protocolo: "NSP-2026-0001", data_ocorrencia: "2026-10-30", estado: "classificada", assunto: "Monitor sem alarme" },
  ],
  anteriores: 2,
  frequencia: "ocasional",
  prioridade: "baixa",
  cortes: { janela_meses: 12, incomum_a_partir: 1, ocasional_a_partir: 2, frequente_a_partir: 4 },
};

function tela(campoACampo: boolean, extra: Record<string, unknown> = {}) {
  return {
    caso: CASO,
    sugestao: SUGESTAO,
    decisao: null,
    pendente: true,
    classificar_manualmente: false,
    motivo_classificar_manualmente: null,
    conferencia: { campo_a_campo: campoACampo, motivos: campoACampo ? ["faixa"] : [], campos: CAMPOS.map((c) => c.campo) },
    contexto: CONTEXTO,
    prazo_provisorio: null,
    opcoes: {
      tipos: TIPOS,
      destinos: ["notivisa", "medicamento", "infeccao", "transfusao", "nenhum"],
      eventos: [{ item: 11, evento: "Óbito associado a queda do paciente durante o atendimento" }],
    },
    ...extra,
  };
}

let resposta: unknown;
const enviados: { url: string; body: unknown }[] = [];

beforeEach(() => {
  enviados.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        enviados.push({ url, body: JSON.parse(String(init.body)) });
        if (url.endsWith("/encaminhamento")) {
          return { ok: true, status: 201, json: async () => ({ estado: "encaminhada", encaminhamento: {} }) } as Response;
        }
        return { ok: true, status: 201, json: async () => ({ estado: "classificada", triagem: SUGESTAO }) } as Response;
      }
      if (url.includes("/contexto")) {
        return { ok: true, status: 200, json: async () => CONTEXTO } as Response;
      }
      return { ok: true, status: 200, json: async () => resposta } as Response;
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a tela de triagem", () => {
  it("mostra o relato à esquerda e a sugestão marcada, com justificativa, confiança e alertas à vista", async () => {
    resposta = tela(false);
    render(<TriagemDoCaso id="c1" />);

    const relato = await screen.findByRole("region", { name: "Relato" });
    expect(within(relato).getByText(CASO.relato)).toBeTruthy();
    const sugestao = screen.getByRole("region", { name: "Sugestão" });
    expect(within(sugestao).getByText(SUGESTAO.justificativa)).toBeTruthy();
    expect(within(sugestao).getByText(/Confiança média/)).toBeTruthy();
    expect(within(sugestao).getByText(SUGESTAO.alertas[0])).toBeTruthy();
    expect(screen.queryByText(LINHA_DO_CASO_GRAVE)).toBeNull();
  });

  it("mostra a recorrência, os casos parecidos, a frequência e a prioridade calculadas", async () => {
    resposta = tela(false);
    render(<TriagemDoCaso id="c1" />);

    const calculo = await screen.findByRole("region", { name: "Calculado pelo sistema" });
    expect(within(calculo).getByText("3ª ocorrência deste tipo neste setor em 60 dias")).toBeTruthy();
    expect(within(calculo).getByText(/Ocasional/)).toBeTruthy();
    expect(within(calculo).getByText(/Prioridade: Baixa/)).toBeTruthy();
    expect(within(calculo).getByRole("link", { name: /NSP-2026-0001/ }).getAttribute("href")).toBe(
      "/seguranca-do-paciente/notificacoes/p1"
    );
  });

  it("nas faixas C, D e E, Confirmar é um clique", async () => {
    resposta = tela(false);
    render(<TriagemDoCaso id="c1" />);

    const confirmar = await screen.findByRole("button", { name: "Confirmar" });
    expect(confirmar.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirmar);

    await screen.findByText(/Triagem confirmada/);
    expect(enviados).toEqual([{ url: "/api/nsp/triagem/c1", body: { conferidos: [] } }]);
    // Os prazos congelados na confirmação ficam na tela do caso (issue #1993).
    expect(screen.getByRole("link", { name: "Ver os prazos do caso" }).getAttribute("href")).toBe(
      "/seguranca-do-paciente/notificacoes/c1"
    );
  });

  it("no caso grave, Confirmar só libera com cada campo marcado, e não há aceitar tudo", async () => {
    resposta = tela(true, { sugestao: { ...SUGESTAO, faixa: "A", grau_de_dano: "obito" } });
    render(<TriagemDoCaso id="c1" />);

    expect(await screen.findByText(LINHA_DO_CASO_GRAVE)).toBeTruthy();
    const confirmar = screen.getByRole("button", { name: "Confirmar" });
    expect(screen.queryByRole("button", { name: /aceitar tudo|marcar todos/i })).toBeNull();

    const caixas = screen.getAllByRole("checkbox", { name: /^Conferi/ });
    expect(caixas).toHaveLength(CAMPOS.length);
    caixas.slice(0, -1).forEach((caixa) => fireEvent.click(caixa));
    expect(confirmar.hasAttribute("disabled")).toBe(true);

    fireEvent.click(caixas[caixas.length - 1]);
    expect(confirmar.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirmar);

    await screen.findByText(/Triagem confirmada/);
    expect((enviados[0].body as { conferidos: string[] }).conferidos.sort()).toEqual(
      CAMPOS.map((c) => c.campo).sort()
    );
  });

  it("mostra o tipo do Notivisa, a sublista, o grau de dano do Notivisa e o destino", async () => {
    resposta = tela(false);
    render(<TriagemDoCaso id="c1" />);

    const sugestao = await screen.findByRole("region", { name: "Sugestão" });
    expect(within(sugestao).getByText(CLINICO)).toBeTruthy();
    expect(within(sugestao).getByText("Procedimento / Processo envolvido: Triagem")).toBeTruthy();
    expect(within(sugestao).getByText("Problema ocorrido: Não efetuado quando indicado")).toBeTruthy();
    expect(within(sugestao).getByText("Nenhum (incidente sem dano)")).toBeTruthy();
    expect(within(sugestao).getByText("Notivisa, formulário do Núcleo")).toBeTruthy();
    expect(within(sugestao).queryByText(/Categoria/)).toBeNull();
    expect(within(sugestao).getByText("Quanto tempo o alarme tocou sem resposta?")).toBeTruthy();
    expect(within(sugestao).getByText("Perguntas para quem investiga")).toBeTruthy();
  });

  it("Ajustar corrige o tipo e a sublista só com as opções da tabela do Notivisa", async () => {
    resposta = tela(false);
    render(<TriagemDoCaso id="c1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Ajustar" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Tipo do Notivisa" }));
    fireEvent.click(screen.getByRole("option", { name: QUEDA }));
    // Trocar o tipo limpa a sublista do tipo anterior e abre a do novo.
    expect(screen.queryByRole("combobox", { name: "Problema ocorrido" })).toBeNull();
    fireEvent.click(screen.getByRole("combobox", { name: "Tipo de queda" }));
    fireEvent.click(screen.getByRole("option", { name: "Escorregar" }));
    const local = screen.getByRole("group", { name: "Queda envolvendo / local do incidente" });
    fireEvent.click(within(local).getByRole("checkbox", { name: "Banheiro" }));
    fireEvent.click(within(local).getByRole("checkbox", { name: "Cama / leito" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar o ajuste" }));

    await screen.findByText(/Triagem confirmada/);
    const { classificacao } = enviados[0].body as { classificacao: Record<string, unknown> };
    expect(classificacao.notivisa).toEqual({
      tipo: QUEDA,
      sublista: { "Tipo de queda": "Escorregar", "Queda envolvendo / local do incidente": ["Banheiro", "Cama / leito"] },
      destino: "notivisa",
    });
    expect(classificacao.natureza).toBe("incidente_sem_dano");
    expect(classificacao).not.toHaveProperty("categoria");
  });

  it("o destino fora do Notivisa vai sem tipo", async () => {
    resposta = tela(false);
    render(<TriagemDoCaso id="c1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Ajustar" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Destino" }));
    fireEvent.click(screen.getByRole("option", { name: "Farmácia, no VigiMed" }));
    expect(screen.queryByRole("combobox", { name: "Tipo do Notivisa" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar o ajuste" }));

    await screen.findByText(/Triagem confirmada/);
    const { classificacao } = enviados[0].body as { classificacao: Record<string, unknown> };
    expect(classificacao.notivisa).toEqual({ tipo: "", sublista: {}, destino: "medicamento" });
  });

  it("o evento possível mostra as 72 horas correndo e só se resolve confirmando ou descartando, com o motivo", async () => {
    resposta = tela(true, {
      sugestao: { ...SUGESTAO, faixa: "A", evento: { situacao: "possivel", item: 11, motivo: "Fronteira." } },
      conferencia: { campo_a_campo: true, motivos: ["evento_possivel"], campos: CAMPOS.map((c) => c.campo) },
      prazo_provisorio: "2026-11-13T01:00:00+00:00",
    });
    render(<TriagemDoCaso id="c1" />);

    expect(await screen.findByText(/O prazo de 72 horas já corre: vence em 12\/11\/2026, 22:00\./)).toBeTruthy();
    // Confirmar como veio não existe: o possível se resolve no ajuste.
    screen.getAllByRole("checkbox", { name: /^Conferi/ }).forEach((caixa) => fireEvent.click(caixa));
    expect(screen.getByRole("button", { name: "Confirmar" }).hasAttribute("disabled")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Evento que nunca deveria ocorrer" }));
    expect(screen.queryByRole("option", { name: "Possível" })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "Não" }));
    screen.getAllByRole("checkbox", { name: /^Conferi/ }).forEach((caixa) => {
      if (!(caixa as HTMLInputElement).checked) fireEvent.click(caixa);
    });
    const confirmar = screen.getByRole("button", { name: "Confirmar o ajuste" });
    expect(confirmar.hasAttribute("disabled")).toBe(true);

    fireEvent.change(screen.getByLabelText("Motivo da decisão sobre o evento"), {
      target: { value: "A fratura não chegou a lesão grave." },
    });
    expect(confirmar.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirmar);

    await screen.findByText(/Triagem confirmada/);
    const { classificacao } = enviados[0].body as { classificacao: Record<string, unknown> };
    expect(classificacao.evento_situacao).toBe("nao");
    expect(classificacao.evento_motivo).toBe("A fratura não chegou a lesão grave.");
  });

  it("a notificação para classificar manualmente abre sem sugestão, com os campos em branco", async () => {
    resposta = tela(false, {
      sugestao: null,
      classificar_manualmente: true,
      motivo_classificar_manualmente: "agente_fora",
      contexto: { ...CONTEXTO, recorrencia: null, parecidos: [], frequencia: null, prioridade: null },
    });
    render(<TriagemDoCaso id="c1" />);

    expect(await screen.findByText(/sem sugestão do agente/i)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Sugestão" })).toBeNull();
    expect((screen.getByLabelText("Assunto") as HTMLInputElement).value).toBe("");
    // O valor vazio mostra o rótulo da opção vazia do Select.
    expect(screen.getByRole("combobox", { name: "Natureza" }).textContent).toBe("Escolha");
    expect(screen.getByRole("combobox", { name: "Destino" }).textContent).toBe("Escolha");
    expect(screen.getByRole("button", { name: "Confirmar a classificação" }).hasAttribute("disabled")).toBe(true);
  });

  it("Encaminhar sem o Núcleo tira o caso da triagem e esconde o Confirmar (issue #1995)", async () => {
    resposta = tela(false);
    render(<TriagemDoCaso id="c1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Encaminhar" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Ouvidoria" }));
    fireEvent.change(screen.getByLabelText("Motivo, em uma frase"), { target: { value: "Reclamação de atendimento." } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar o encaminhamento" }));

    expect(await screen.findByText(/O caso está em Encaminhada/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmar" })).toBeNull();
    expect(enviados[0].url).toBe("/api/nsp/triagem/c1/encaminhamento");
  });

  it("mostra os encaminhamentos já feitos no caso", async () => {
    resposta = tela(false, {
      encaminhamentos: [{ destinos: ["nucleo", "ouvidoria"], motivo: "Também é reclamação.", orientacao: null, autor_id: "P1", criado_em: "2026-11-10T14:00:00+00:00" }],
    });
    render(<TriagemDoCaso id="c1" />);

    const lista = await screen.findByRole("region", { name: "Encaminhamentos" });
    expect(within(lista).getByText(/Núcleo, Ouvidoria/)).toBeTruthy();
    expect(within(lista).getByText(/Também é reclamação\./)).toBeTruthy();
  });

  it("mostra quando o setor clicou em Recebido, com data e hora (issue #1996)", async () => {
    const envio = {
      destino: "seguranca_do_trabalho",
      setor: "Segurança do Trabalho",
      destinatario_nome: "Responsável R1",
      papel: "titular",
      enviado_em: "2026-11-10T13:00:00+00:00",
      reenviado_em: null,
    };
    resposta = tela(false, {
      encaminhamentos: [
        {
          destinos: ["nucleo", "seguranca_do_trabalho"],
          motivo: "Acidente com agulha.",
          orientacao: null,
          criado_em: "2026-11-10T13:00:00+00:00",
          recebimentos: [{ ...envio, recebido_em: "2026-11-10T17:30:00+00:00" }],
        },
        {
          destinos: ["queixa_tecnica"],
          motivo: "Equipo com defeito.",
          orientacao: null,
          criado_em: "2026-11-11T13:00:00+00:00",
          recebimentos: [
            { ...envio, destino: "queixa_tecnica", setor: "Farmácia Hospitalar", destinatario_nome: "Responsável R3", recebido_em: null },
          ],
        },
      ],
    });
    render(<TriagemDoCaso id="c1" />);

    const lista = await screen.findByRole("region", { name: "Encaminhamentos" });
    expect(within(lista).getByText(/Núcleo, Segurança do Trabalho/)).toBeTruthy();
    expect(within(lista).getByText("Segurança do Trabalho, Responsável R1: recebido em 10/11/2026, 14:30.")).toBeTruthy();
    expect(within(lista).getByText("Farmácia Hospitalar, Responsável R3: aguardando o Recebido.")).toBeTruthy();
  });
});
