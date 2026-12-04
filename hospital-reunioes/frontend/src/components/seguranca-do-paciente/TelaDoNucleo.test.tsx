/**
 * @vitest-environment jsdom
 */

/**
 * A faixa do Termo de Adesão nas telas bloqueadas (issue #1768, PRD #1764).
 *
 * Quem está no Núcleo e ainda não assinou o Termo vê, na tela que não abre, a
 * faixa "Assine o Termo de Adesão para liberar este acesso" com o botão que
 * abre o documento pendente. O servidor é um dublê da rota `/api/nsp/meu-termo`.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";

import { TelaDoNucleo } from "./TelaDoNucleo";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

const sessao = vi.hoisted(() => ({ participante: null as CurrentParticipante | null }));
const rota = vi.hoisted(() => ({ atual: "/seguranca-do-paciente/documentos" }));

vi.mock("next/navigation", () => ({ usePathname: () => rota.atual }));

vi.mock("@/hooks/useCurrentParticipante", () => ({
  useCurrentParticipante: () => ({ participante: sessao.participante, loading: false, error: null }),
}));

const FAIXA = "Assine o Termo de Adesão para liberar este acesso";
const DOCUMENTO = "https://storage.test/nsp-documentos/termos/envio-1.pdf?token=t";

let meuTermo: { pendente: boolean; documento_url: string | null };
let urls: string[] = [];

beforeEach(() => {
  urls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(meuTermo));
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rota.atual = "/seguranca-do-paciente/documentos";
  sessao.participante = null;
});

function entrar(recursos: string[]) {
  sessao.participante = { id: "P4", nome_completo: "Pessoa de Teste", email: "p@hsm", recursos_nsp: recursos };
}

function tela() {
  return render(
    <TelaDoNucleo titulo="Documentos" orientacao="Os documentos." recurso="documentos">
      <p>Conteúdo liberado</p>
    </TelaDoNucleo>
  );
}

describe("a faixa do Termo de Adesão", () => {
  it("o membro sem Termo vê a faixa com o botão que abre o documento pendente", async () => {
    entrar(["ver_modulo", "painel", "calendario", "agenda"]);
    meuTermo = { pendente: true, documento_url: DOCUMENTO };

    tela();

    expect(await screen.findByText(FAIXA)).toBeTruthy();
    const botao = screen.getByRole("link", { name: "Abrir o Termo de Adesão" });
    expect(botao.getAttribute("href")).toBe(DOCUMENTO);
    expect(botao.getAttribute("target")).toBe("_blank");
    expect(screen.queryByText("Conteúdo liberado")).toBeNull();
  });

  it("sem o documento gerado ainda, a faixa diz para falar com a Presidência", async () => {
    entrar(["ver_modulo", "painel"]);
    meuTermo = { pendente: true, documento_url: null };

    tela();

    expect(await screen.findByText(FAIXA)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Abrir o Termo de Adesão" })).toBeNull();
    expect(screen.getByText(/Fale com a Presidência do Núcleo/)).toBeTruthy();
  });

  it("quem não tem Termo pendente vê a recusa de sempre, sem a faixa", async () => {
    entrar(["ver_modulo", "painel", "membros"]);
    meuTermo = { pendente: false, documento_url: null };

    tela();

    await waitFor(() => expect(urls).toContain("/api/nsp/meu-termo"));
    expect(screen.getByText("Esta tela ainda não está liberada para você.")).toBeTruthy();
    expect(screen.queryByText(FAIXA)).toBeNull();
  });

  it("a tela liberada não pergunta pelo Termo", () => {
    entrar(["ver_modulo", "documentos"]);
    meuTermo = { pendente: true, documento_url: DOCUMENTO };

    tela();

    expect(screen.getByText("Conteúdo liberado")).toBeTruthy();
    expect(urls).toEqual([]);
  });
});

/**
 * O link de voltar no alto da tela (issue #2249, PRD #2247): o mesmo do
 * Contas médicas, ícone de seta e texto, para um endereço fixo, que funciona
 * na tela aberta por link de e-mail, sem histórico no navegador.
 */
describe("o link de voltar", () => {
  function telaCom(voltar?: { href: string; texto: string } | null) {
    entrar(["ver_modulo", "documentos"]);
    return render(
      <TelaDoNucleo titulo="Documentos" orientacao="Os documentos." recurso="documentos" voltar={voltar}>
        <p>Conteúdo liberado</p>
      </TelaDoNucleo>
    );
  }

  it("por padrão leva à Visão geral do Núcleo, com a seta e o texto sem seta", () => {
    telaCom();

    const link = screen.getByRole("link", { name: "Núcleo de Segurança do Paciente" });
    expect(link.getAttribute("href")).toBe("/seguranca-do-paciente");
    expect(link.querySelector("svg")).not.toBeNull();
    expect(link.textContent!.trim()).toBe("Núcleo de Segurança do Paciente");
  });

  it("o destino trocado muda o endereço e o texto", () => {
    telaCom({ href: "/seguranca-do-paciente/notificacoes", texto: "Notificações" });

    const link = screen.getByRole("link", { name: "Notificações" });
    expect(link.getAttribute("href")).toBe("/seguranca-do-paciente/notificacoes");
    expect(screen.queryByRole("link", { name: "Núcleo de Segurança do Paciente" })).toBeNull();
  });

  it("sem destino, a tela não mostra o link", () => {
    telaCom(null);

    expect(screen.queryByRole("link")).toBeNull();
  });

  it("a tela bloqueada também mostra o link", () => {
    entrar(["ver_modulo"]);
    meuTermo = { pendente: false, documento_url: null };
    tela();

    expect(screen.getByRole("link", { name: "Núcleo de Segurança do Paciente" })).toBeTruthy();
  });
});

/**
 * As abas do Núcleo (issue #2462): no menu em seções do visual novo o Núcleo
 * é um subitem só, que abre Membros. Documentos, Capacitações e a Agenda
 * regulatória, que o menu de hoje lista no subgrupo Núcleo, abrem pelas abas
 * no alto de cada tela do Núcleo. Com a chave desligada, a tela fica como hoje.
 */
describe("as abas do Núcleo", () => {
  function abas() {
    const nav = screen.queryByRole("navigation", { name: "Telas do Núcleo" });
    return nav ? Array.from(nav.querySelectorAll("a")) : null;
  }

  it("com a chave ligada, cada tela do Núcleo leva às quatro, com a aberta marcada", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    entrar(["ver_modulo", "documentos"]);

    tela();

    expect(abas()!.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Membros", "/seguranca-do-paciente/membros"],
      ["Documentos", "/seguranca-do-paciente/documentos"],
      ["Capacitações", "/seguranca-do-paciente/capacitacoes"],
      ["Agenda regulatória", "/seguranca-do-paciente/agenda"],
    ]);
    expect(abas()!.filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.textContent)).toEqual([
      "Documentos",
    ]);
  });

  it("a tela bloqueada também mostra as abas, para a pessoa seguir para outra", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    rota.atual = "/seguranca-do-paciente/agenda";
    entrar(["ver_modulo"]);
    meuTermo = { pendente: false, documento_url: null };

    tela();

    expect(abas()).toHaveLength(4);
  });

  it("fora das telas do Núcleo, as abas não aparecem", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    rota.atual = "/seguranca-do-paciente/notas-do-comite";
    entrar(["ver_modulo", "documentos"]);

    tela();

    expect(abas()).toBeNull();
  });

  it("com a chave desligada, a tela fica como hoje, sem as abas", () => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    entrar(["ver_modulo", "documentos"]);

    tela();

    expect(abas()).toBeNull();
  });
});
