/**
 * @vitest-environment jsdom
 */

/**
 * O formulário de notificação de incidente (issue #1987, PRD #1979).
 *
 * Quatro telas e a confirmação, no máximo 7 campos visíveis por tela, o
 * rodapé "Notificar não gera punição" e a linha de orientação em todas. A
 * origem vem da porta (QR, endereço ou botão do módulo), nunca de escolha da
 * pessoa. A régua do que o servidor grava está em
 * `backend/tests/test_seguranca_do_paciente_notificacoes.py`.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormularioDeNotificacao } from "./FormularioDeNotificacao";
import { escolherNaTrilha, passarPelaTrilha, respostaDaTrilha, semPacienteEnvolvido } from "./trilhaDeTeste";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

interface Chamada {
  url: string;
  metodo: string;
  corpo: Record<string, unknown> | null;
  autorizacao: string | null;
}

let chamadas: Chamada[] = [];
/** Quantas vezes a lista de setores ainda falha antes de responder. */
let falhasDosSetores = 0;
let respostaDoEnvio: { status: number; corpo: unknown } = {
  status: 201,
  corpo: { protocolo: "NSP-2026-0007", criado_em: "2026-11-20T10:00:00+00:00" },
};

beforeEach(() => {
  chamadas = [];
  falhasDosSetores = 0;
  respostaDoEnvio = { status: 201, corpo: { protocolo: "NSP-2026-0007", criado_em: "2026-11-20T10:00:00+00:00" } };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const cabecalhos = new Headers(init?.headers);
      chamadas.push({
        url,
        metodo: init?.method ?? "GET",
        corpo: init?.body ? JSON.parse(String(init.body)) : null,
        autorizacao: cabecalhos.get("Authorization"),
      });
      const trilha = respostaDaTrilha(url);
      if (trilha) return trilha;
      if (url === "/api/nsp/publico/setores") {
        if (falhasDosSetores > 0) {
          falhasDosSetores -= 1;
          return { ok: false, status: 503, json: async () => ({ detail: "fora do ar" }) } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ setores: [{ id: "setor-uti", nome: "UTI Adulto" }] }),
        } as Response;
      }
      const { status, corpo } = respostaDoEnvio;
      return { ok: status < 300, status, json: async () => corpo } as Response;
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function botao(nome: string | RegExp) {
  return screen.getByRole("button", { name: nome }) as HTMLButtonElement;
}

function escrever(rotulo: string | RegExp, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
}

function escolher(grupo: string | RegExp, opcao: string) {
  fireEvent.click(within(screen.getByRole("group", { name: grupo })).getByRole("button", { name: opcao }));
}

/** O setor no Select do design system: abre a lista, espera os setores do servidor e escolhe. */
async function escolherSetor(nome: string) {
  const setor = await screen.findByRole("combobox", { name: "Setor" });
  if (setor.getAttribute("aria-expanded") !== "true") fireEvent.click(setor);
  fireEvent.click(await screen.findByRole("option", { name: nome }));
}

/** O que a pessoa vê de campo na tela: cada caixa de texto, data, hora ou
 * lista, e cada grupo de escolhas de um toque. */
function camposVisiveis(): number {
  const formulario = screen.getByRole("form", { name: "Notificação de incidente" });
  return formulario.querySelectorAll("input:not([type=hidden]), textarea, select, [role=combobox], [role=group]").length;
}

/** Na trilha (QR e endereço), a primeira tela são os botões, e o paciente vem com o relato. */
async function preencherAteAIdentificacao(naTrilha = true) {
  if (naTrilha) await passarPelaTrilha();
  escrever("O que aconteceu", "A bomba de infusão alarmou e ninguém ouviu.");
  if (naTrilha) semPacienteEnvolvido();
  fireEvent.click(botao("Continuar"));
  await escolherSetor("UTI Adulto");
  escolher("Turno", "Noite");
  fireEvent.click(botao("Continuar"));
  escolher("O incidente chegou ao paciente?", "Chegou, com dano");
  escolher("Foi grave ou houve morte?", "Sim");
  fireEvent.click(botao("Continuar"));
}

describe("as cinco telas da trilha", () => {
  it("cada tela tem a orientação no topo, o rodapé e no máximo 7 campos", async () => {
    render(<FormularioDeNotificacao porta="endereco" />);

    const telas = [
      ["O que aconteceu", "Toque no que mais parece com o que aconteceu. Se não souber, toque em Não sei."],
      ["Conte o que aconteceu", "Conte com as suas palavras. Você não precisa classificar nada."],
      ["Onde e quando", "Ajude o Núcleo a localizar o incidente."],
      ["O paciente foi atingido", "Diga até onde o incidente chegou."],
      ["Identificação", "Escolha se o Núcleo pode saber quem notificou."],
    ];
    for (const [indice, [titulo, orientacao]] of telas.entries()) {
      expect(screen.getByRole("heading", { name: titulo })).toBeTruthy();
      expect(screen.getByText(orientacao)).toBeTruthy();
      expect(screen.getByText("Notificar não gera punição.")).toBeTruthy();
      expect(screen.getByText(`Tela ${indice + 1} de 5`)).toBeTruthy();
      if (indice === 0) {
        await screen.findByRole("group", { name: "O que mais parece com o que aconteceu?" });
        escolherNaTrilha("O que mais parece com o que aconteceu?", "Queda");
        escolherNaTrilha("Tipo de queda", "Escorregar");
        escolherNaTrilha("Queda envolvendo / local do incidente", "Banheiro");
      }
      if (indice === 1) {
        expect(
          screen.getByText("Não escreva o nome do paciente no relato. Ele vai no campo próprio, logo abaixo.")
        ).toBeTruthy();
        escrever("O que aconteceu", "A bomba de infusão alarmou e ninguém ouviu.");
        escolherNaTrilha("O incidente envolveu um paciente?", "Sim");
        escrever("Leito", "12");
      }
      if (indice === 2) {
        await escolherSetor("UTI Adulto");
        expect((screen.getByLabelText("Data") as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      if (indice === 3) {
        escolher("O incidente chegou ao paciente?", "Chegou, com dano");
        escolher("Foi grave ou houve morte?", "Sim");
      }
      expect(camposVisiveis()).toBeGreaterThan(0);
      expect(camposVisiveis()).toBeLessThanOrEqual(7);
      if (indice < 4) fireEvent.click(botao("Continuar"));
    }
  });

  it("não segue sem o relato nem sem dizer do paciente", async () => {
    render(<FormularioDeNotificacao porta="endereco" />);
    await passarPelaTrilha();

    expect(botao("Continuar").disabled).toBe(true);
    escrever("O que aconteceu", "   ");
    expect(botao("Continuar").disabled).toBe(true);
    escrever("O que aconteceu", "Queda no banheiro.");
    expect(botao("Continuar").disabled).toBe(true);
    escolherNaTrilha("O incidente envolveu um paciente?", "Sim");
    expect(botao("Continuar").disabled).toBe(true);
    escrever("Atendimento", "  ");
    expect(botao("Continuar").disabled).toBe(true);
    escrever("Atendimento", "A-1234");
    expect(botao("Continuar").disabled).toBe(false);
  });

  it("a gravidade só é perguntada quando houve dano ou não sei", async () => {
    render(<FormularioDeNotificacao porta="endereco" />);
    await passarPelaTrilha();
    escrever("O que aconteceu", "Queda no banheiro.");
    semPacienteEnvolvido();
    fireEvent.click(botao("Continuar"));
    await escolherSetor("UTI Adulto");
    escolher("Turno", "Tarde");
    fireEvent.click(botao("Continuar"));

    escolher("O incidente chegou ao paciente?", "Não chegou");
    expect(screen.queryByRole("group", { name: "Foi grave ou houve morte?" })).toBeNull();
    escolher("O incidente chegou ao paciente?", "Não sei");
    expect(screen.getByRole("group", { name: "Foi grave ou houve morte?" })).toBeTruthy();
    expect(botao("Continuar").disabled).toBe(true);
  });
});

describe("a origem vem da porta", () => {
  it("pelo endereço, identificado, manda a origem endereço sem login e mostra o protocolo", async () => {
    render(<FormularioDeNotificacao porta="endereco" />);
    await preencherAteAIdentificacao();

    expect((botao("Com o meu nome") as HTMLButtonElement).getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.getByText("Seu nome aparece só para a Presidência do Núcleo e o Diretor Executivo.")
    ).toBeTruthy();
    escrever("Nome", "Profissional de Teste");
    escrever("E-mail ou telefone", "profissional@hsm.test");
    fireEvent.click(botao("Enviar notificação"));

    await waitFor(() => expect(screen.getByText("NSP-2026-0007")).toBeTruthy());
    const envio = chamadas.find((c) => c.metodo === "POST");
    expect(envio?.url).toBe("/api/nsp/publico/notificacoes");
    expect(envio?.autorizacao).toBeNull();
    expect(envio?.corpo).toMatchObject({
      origem: "endereco",
      anonimo: false,
      nome: "Profissional de Teste",
      contato: "profissional@hsm.test",
      setor_id: "setor-uti",
      turno: "noite",
      chegou_ao_paciente: "com_dano",
      grave_ou_morte: true,
    });
    expect(screen.getByText("Notificar não gera punição.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Acompanhar a notificação" }).getAttribute("href")).toBe(
      "/notificar/acompanhar"
    );
  });

  it("pelo QR, sem se identificar, manda a origem QR e mostra o código uma vez", async () => {
    respostaDoEnvio = {
      status: 201,
      corpo: { protocolo: "NSP-2026-0008", criado_em: "2026-11-20T10:00:00+00:00", codigo_acompanhamento: "ABCDE-FGHJK" },
    };
    render(<FormularioDeNotificacao porta="qr" />);
    await preencherAteAIdentificacao();

    fireEvent.click(botao("Sem me identificar"));
    expect(screen.queryByLabelText("Nome")).toBeNull();
    fireEvent.click(botao("Enviar notificação"));

    await waitFor(() => expect(screen.getByText("ABCDE-FGHJK")).toBeTruthy());
    const envio = chamadas.find((c) => c.metodo === "POST");
    expect(envio?.corpo).toMatchObject({ origem: "qr", anonimo: true });
    expect(envio?.corpo).not.toHaveProperty("nome");
    expect(screen.getByText(/o código aparece só agora/)).toBeTruthy();
  });

  it("pelo módulo, a identificação vem preenchida e o envio vai com a sessão", async () => {
    render(
      <FormularioDeNotificacao
        porta="modulo"
        identificacao={{ nome: "Pessoa de Teste", contato: "pessoa@hsm.test" }}
      />
    );
    await preencherAteAIdentificacao(false);

    expect(screen.getByText(/Pessoa de Teste/)).toBeTruthy();
    expect(screen.getByText(/pessoa@hsm\.test/)).toBeTruthy();
    expect(screen.queryByLabelText("Nome")).toBeNull();
    fireEvent.click(botao("Enviar notificação"));

    await waitFor(() => expect(screen.getByText("NSP-2026-0007")).toBeTruthy());
    const envio = chamadas.find((c) => c.metodo === "POST");
    expect(envio?.url).toBe("/api/nsp/notificacoes");
    expect(envio?.autorizacao).toBe("Bearer token-de-teste");
    expect(envio?.corpo).not.toHaveProperty("origem");
    expect(envio?.corpo).not.toHaveProperty("nome");
  });
});

describe("a recusa do servidor", () => {
  it("sem login, muitos envios da rede pedem para tentar mais tarde e apontam o botão do módulo", async () => {
    respostaDoEnvio = { status: 429, corpo: { error: "Rate limit exceeded" } };
    render(<FormularioDeNotificacao porta="endereco" />);
    await preencherAteAIdentificacao();
    fireEvent.click(botao("Sem me identificar"));
    fireEvent.click(botao("Enviar notificação"));

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    const aviso = screen.getByRole("alert").textContent ?? "";
    // A conta é da rede inteira, e o teto pode ser o da hora: nada de
    // "deste aparelho" nem de "um minuto".
    expect(aviso).toMatch(/muitos envios desta rede/);
    expect(aviso).toMatch(/Tente de novo mais tarde/);
    expect(aviso).toMatch(/Notificar incidente/);
    expect(aviso).not.toMatch(/aparelho|um minuto/);
  });

  it("pelo módulo, a recusa não fala da rede nem de um minuto", async () => {
    respostaDoEnvio = { status: 429, corpo: { error: "Rate limit exceeded" } };
    render(<FormularioDeNotificacao porta="modulo" identificacao={{ nome: "Pessoa de Teste", contato: "p@hsm.test" }} />);
    await preencherAteAIdentificacao(false);
    fireEvent.click(botao("Enviar notificação"));

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    const aviso = screen.getByRole("alert").textContent ?? "";
    expect(aviso).toMatch(/Recebemos muitos envios seus/);
    expect(aviso).toMatch(/Tente de novo mais tarde/);
    expect(aviso).not.toMatch(/aparelho|um minuto|rede/);
  });
});

describe("a lista de setores", () => {
  it("se não carrega, a tela avisa e deixa tentar de novo, sem perder o relato", async () => {
    falhasDosSetores = 1;
    render(<FormularioDeNotificacao porta="endereco" />);
    await passarPelaTrilha();
    escrever("O que aconteceu", "A bomba de infusão alarmou e ninguém ouviu.");
    semPacienteEnvolvido();
    fireEvent.click(botao("Continuar"));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/Não foi possível carregar a lista de setores/)
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Setor" }));
    expect(screen.queryByRole("option", { name: "UTI Adulto" })).toBeNull();

    fireEvent.click(botao("Carregar os setores de novo"));

    await escolherSetor("UTI Adulto");
    expect(screen.queryByRole("alert")).toBeNull();
    escolher("Turno", "Noite");
    expect(botao("Continuar").disabled).toBe(false);
    fireEvent.click(botao("Voltar"));
    expect((screen.getByLabelText("O que aconteceu") as HTMLTextAreaElement).value).toBe(
      "A bomba de infusão alarmou e ninguém ouviu."
    );
  });

  it("se a conexão cai, a tela também avisa", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      })
    );
    // O botão do módulo não carrega a trilha: a primeira tela é o relato.
    render(<FormularioDeNotificacao porta="modulo" />);
    escrever("O que aconteceu", "Queda no banheiro.");
    fireEvent.click(botao("Continuar"));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/Não foi possível carregar a lista de setores/)
    );
  });
});

describe("a trilha do QR (issue #2530)", () => {
  const BOTOES = "O que mais parece com o que aconteceu?";

  it("mostra os botões e, em cada um, só as perguntas dele, com Não sei", async () => {
    render(<FormularioDeNotificacao porta="qr" />);
    await screen.findByRole("group", { name: BOTOES });

    expect(screen.queryByRole("group", { name: "Tipo de queda" })).toBeNull();
    escolherNaTrilha(BOTOES, "Queda");
    const tipo = screen.getByRole("group", { name: "Tipo de queda" });
    expect(within(tipo).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Desmaio",
      "Escorregar",
      "Perda do equilíbrio",
      "Tropeçar",
      "Não sei",
    ]);
    expect(screen.getByRole("group", { name: "Queda envolvendo / local do incidente" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Problema ocorrido (opcional)" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Qual foi o mecanismo do acidente?" })).toBeNull();

    escolherNaTrilha(BOTOES, "Choque, queimadura ou corte");
    expect(screen.queryByRole("group", { name: "Tipo de queda" })).toBeNull();
    escolherNaTrilha("Qual foi o mecanismo do acidente?", "Mecanismo de lesão por eletricidade");
    expect(screen.getByRole("group", { name: "Detalhe de: Mecanismo de lesão por eletricidade" })).toBeTruthy();

    escolherNaTrilha(BOTOES, /^Medicamento/);
    expect(screen.getAllByRole("group")).toHaveLength(1);
    expect(botao("Continuar").disabled).toBe(false);
  });

  it("não segue sem responder as perguntas obrigatórias do botão, e Não sei conta", async () => {
    render(<FormularioDeNotificacao porta="qr" />);
    await screen.findByRole("group", { name: BOTOES });

    expect(botao("Continuar").disabled).toBe(true);
    escolherNaTrilha(BOTOES, "Queda");
    escolherNaTrilha("Tipo de queda", "Não sei");
    expect(botao("Continuar").disabled).toBe(true);
    escolherNaTrilha("Queda envolvendo / local do incidente", "Não sei");
    expect(botao("Continuar").disabled).toBe(false);
  });

  it("o envio leva o botão, as respostas, o paciente, o que foi feito, e a data, o plantão e a hora de agora", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 9, 14, 25) });
    try {
      render(<FormularioDeNotificacao porta="qr" />);
      await passarPelaTrilha();
      escrever("O que aconteceu", "Escorregou no banheiro.");
      escolherNaTrilha("O incidente envolveu um paciente?", "Sim");
      escrever("Nome do paciente", "Paciente Ficticio");
      fireEvent.click(botao("Continuar"));
      await escolherSetor("UTI Adulto");
      expect((screen.getByLabelText("Data") as HTMLInputElement).value).toBe("2026-12-09");
      const turno = within(screen.getByRole("group", { name: "Turno" }));
      expect(turno.getByRole("button", { name: "Tarde" }).getAttribute("aria-pressed")).toBe("true");
      expect((screen.getByLabelText(/Hora aproximada/) as HTMLInputElement).value).toBe("14:25");
      fireEvent.click(botao("Continuar"));
      escolher("O incidente chegou ao paciente?", "Não chegou");
      escrever("O que foi feito na hora (opcional)", "Chamamos o plantonista.");
      fireEvent.click(botao("Continuar"));
      fireEvent.click(botao("Sem me identificar"));
      fireEvent.click(botao("Enviar notificação"));
      await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST")).toBe(true));
    } finally {
      vi.useRealTimers();
    }

    const envio = chamadas.find((c) => c.metodo === "POST");
    expect(envio?.corpo).toMatchObject({
      origem: "qr",
      botao: "queda",
      respostas: { "Tipo de queda": ["Escorregar"], "Queda envolvendo / local do incidente": ["Banheiro"] },
      envolveu_paciente: true,
      paciente: { nome: "Paciente Ficticio", leito: null, atendimento: null },
      leito_ou_atendimento: null,
      data_ocorrencia: "2026-12-09",
      turno: "tarde",
      hora_aproximada: "14:25",
      feito_na_hora: "Chamamos o plantonista.",
    });
    expect(String(envio?.corpo?.relato)).not.toContain("Paciente Ficticio");
  });

  it("a opção never event mostra o aviso das 72 horas antes do envio", async () => {
    render(<FormularioDeNotificacao porta="qr" />);
    await screen.findByRole("group", { name: BOTOES });
    escolherNaTrilha(BOTOES, "Queda");
    escolherNaTrilha("Tipo de queda", "Escorregar");
    escolherNaTrilha("Queda envolvendo / local do incidente", "Banheiro");
    escolherNaTrilha(
      "Problema ocorrido (opcional)",
      "Óbito associado à queda do paciente durante prestação de cuidados / atendimento (Never event)"
    );
    fireEvent.click(botao("Continuar"));
    escrever("O que aconteceu", "Queda com óbito.");
    semPacienteEnvolvido();
    fireEvent.click(botao("Continuar"));
    await escolherSetor("UTI Adulto");
    fireEvent.click(botao("Continuar"));
    escolher("O incidente chegou ao paciente?", "Chegou, com dano");
    escolher("Foi grave ou houve morte?", "Sim");
    fireEvent.click(botao("Continuar"));

    expect(screen.getByText(/O Núcleo tem 72 horas para notificar/)).toBeTruthy();
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);
  });

  it("a opção never event de dentro da sublista também mostra o aviso, e sem never event não há aviso", async () => {
    render(<FormularioDeNotificacao porta="qr" />);
    await screen.findByRole("group", { name: BOTOES });
    escolherNaTrilha(BOTOES, "Choque, queimadura ou corte");
    escolherNaTrilha("Qual foi o mecanismo do acidente?", "Mecanismo de lesão por eletricidade");
    fireEvent.click(botao("Continuar"));
    escrever("O que aconteceu", "Choque no desfibrilador.");
    semPacienteEnvolvido();
    fireEvent.click(botao("Continuar"));
    await escolherSetor("UTI Adulto");
    fireEvent.click(botao("Continuar"));
    escolher("O incidente chegou ao paciente?", "Não chegou");
    fireEvent.click(botao("Continuar"));
    expect(screen.queryByText(/72 horas/)).toBeNull();

    for (let i = 0; i < 4; i++) fireEvent.click(botao("Voltar"));
    escolherNaTrilha(
      "Detalhe de: Mecanismo de lesão por eletricidade",
      "Óbito ou lesão grave de paciente associados a choque elétrico (Never event)"
    );
    for (let i = 0; i < 4; i++) fireEvent.click(botao("Continuar"));
    expect(screen.getByText(/O Núcleo tem 72 horas para notificar/)).toBeTruthy();
  });
});
