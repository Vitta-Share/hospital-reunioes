import { describe, expect, it, vi } from "vitest";

import { blindarFetch, envolverFetch } from "./fetch";

/*
 * Critério da issue #2485: com a camada ligada, nenhuma requisição sai para a
 * API de produção nem para o Supabase. O fetch de verdade é um espião que
 * falha o teste se for chamado com um desses endereços.
 */

const API_DE_PRODUCAO = "https://api.hospitalsaomatheus.cloud/api";
const SUPABASE = "https://abcdefgh.supabase.co";

function montar(apiBase = API_DE_PRODUCAO) {
  const original = vi.fn(async () => new Response("rede de verdade"));
  const ficticio = envolverFetch(original as unknown as typeof fetch, {
    apiBase,
    supabaseUrl: SUPABASE,
    acessoAtual: () => "colaborador",
    origem: "http://localhost:3101",
  });
  return { original, ficticio };
}

describe("fetch com a camada de dados fictícios", () => {
  it("nenhum pedido sai para a API de produção nem para o Supabase", async () => {
    const { original, ficticio } = montar();
    const enderecos: [string, RequestInit?][] = [
      ["/api/participantes/me"],
      [`${API_DE_PRODUCAO}/participantes/me`],
      ["https://api.hospitalsaomatheus.cloud/api/pops"],
      ["https://api.hospitalsaomatheus.cloud/outra/coisa"],
      ["/api/pops/1", { method: "DELETE" }],
      [`${SUPABASE}/auth/v1/token?grant_type=password`, { method: "POST" }],
      [`${SUPABASE}/rest/v1/participantes?select=*`],
      ["/api/rota-que-nao-existe"],
    ];
    for (const [url, init] of enderecos) {
      const res = await ficticio(url, init);
      expect(res).toBeInstanceOf(Response);
    }
    // Também por Request e por URL, os outros jeitos de chamar o fetch.
    await ficticio(new Request("https://api.hospitalsaomatheus.cloud/api/inicio"));
    await ficticio(new URL(`${SUPABASE}/auth/v1/user`));
    expect(original).not.toHaveBeenCalled();
  });

  it("com a API local no .env, o pedido também não sai", async () => {
    const { original, ficticio } = montar("http://localhost:8000/api");
    await ficticio("http://localhost:8000/api/participantes/me");
    expect(original).not.toHaveBeenCalled();
  });

  it("o que não é API nem Supabase segue para a rede", async () => {
    const { original, ficticio } = montar();
    await ficticio("/_next/static/chunks/app.js");
    await ficticio("https://fonts.gstatic.com/fonte.woff2");
    expect(original).toHaveBeenCalledTimes(2);
  });

  it("gravação responde erro claro, sem gravar", async () => {
    const { ficticio } = montar();
    const res = await ficticio("/api/pops", { method: "POST", body: "{}" });
    expect(res.ok).toBe(false);
    const corpo = (await res.json()) as { detail: string };
    expect(corpo.detail).toMatch(/dados fictícios/i);
  });

  it("o participante vem do acesso escolhido no Ver como", async () => {
    const { ficticio } = montar();
    const res = await ficticio("/api/participantes/me", {
      headers: { Authorization: "Bearer ficticio.super_admin" },
    });
    const me = (await res.json()) as { access_profile: string };
    expect(me.access_profile).toBe("super_admin");
  });
});

describe("fetch blindado no servidor", () => {
  it("quem troca o fetch depois (o recarregar do Next) não abre a porta para a rede", async () => {
    const rede = vi.fn(async () => new Response("rede de verdade"));
    const alvo = { fetch: rede as unknown as typeof fetch };
    blindarFetch(alvo, {
      apiBase: API_DE_PRODUCAO,
      supabaseUrl: SUPABASE,
      acessoAtual: () => "colaborador",
      origem: "http://localhost",
    });
    // O `next dev` devolve o fetch original a cada recarga do servidor.
    alvo.fetch = rede as unknown as typeof fetch;
    await alvo.fetch(`${API_DE_PRODUCAO}/participantes/me`);
    await alvo.fetch(`${SUPABASE}/auth/v1/user`);
    expect(rede).not.toHaveBeenCalled();
    // E o resto continua indo à rede pelo fetch novo.
    await alvo.fetch("https://fonts.gstatic.com/fonte.woff2");
    expect(rede).toHaveBeenCalledTimes(1);
  });
});
