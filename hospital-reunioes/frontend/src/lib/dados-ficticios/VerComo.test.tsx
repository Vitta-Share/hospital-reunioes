// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { itensDoMenu } from "@/components/layout/itensDoMenu";
import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";

import { acessoDoCookie, ACESSOS, PESSOAS, type Acesso } from "./acessos";
import { envolverFetch } from "./fetch";
import { clienteFicticio } from "./supabase";
import { VerComo } from "./VerComo";

/*
 * Critério da issue #2485: o "Ver como" troca o menu de cada acesso igual ao
 * `itensDoMenu` daquele acesso. O caminho é o do app: o seletor grava o
 * acesso, o login fictício devolve a sessão dele e o `/api/participantes/me`
 * responde a pessoa daquele acesso.
 */

// O menu de cada acesso, escrito à mão pelas regras do itensDoMenu (ADR 0007,
// 0070, 0095, 0099 e issues #1822 e #1835): a fonte independente do teste.
const MENU_ESPERADO: Record<Acesso, string[]> = {
  colaborador: ["Início", "Reuniões e metas", "NSP"],
  facilitador: ["Início", "Reuniões e metas", "Ouvidoria", "POPs", "NSP"],
  secretaria: ["Início", "Nova reunião", "Calendário", "Ouvidoria", "NSP"],
  faturista: ["Início", "Reuniões e metas", "Contas médicas", "NSP"],
  super_admin: ["Início", "Reuniões e metas", "Ouvidoria", "POPs", "Contas médicas", "NSP", "Admin"],
  membro_comite: ["Início", "Reuniões e metas", "NSP", "Comitê de Conduta"],
  presidente_comite: ["Início", "Reuniões e metas", "NSP", "Comitê de Conduta", "Recomendações do Comitê"],
  nucleo_nsp: ["Início", "Reuniões e metas", "NSP"],
  ouvidoria: ["Início", "Reuniões e metas", "Ouvidoria", "NSP"],
};

async function menuDoAcessoEscolhido(): Promise<ReturnType<typeof itensDoMenu>> {
  const supabase = clienteFicticio(() => acessoDoCookie(document.cookie));
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const rede = vi.fn();
  const fetchFicticio = envolverFetch(rede as unknown as typeof fetch, {
    apiBase: "https://api.hospitalsaomatheus.cloud/api",
    supabaseUrl: "https://abcdefgh.supabase.co",
    acessoAtual: () => "colaborador",
    origem: "http://localhost:3101",
  });
  const res = await fetchFicticio("/api/participantes/me", {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  expect(rede).not.toHaveBeenCalled();
  return itensDoMenu((await res.json()) as CurrentParticipante);
}

function escolherNoSeletor(acesso: Acesso) {
  fireEvent.click(screen.getByRole("combobox", { name: "Ver como" }));
  fireEvent.click(screen.getByRole("option", { name: PESSOAS[acesso].rotulo }));
}

afterEach(() => {
  cleanup();
  document.cookie = "hr_ver_como=; max-age=0; path=/";
});

describe("Ver como", () => {
  it.each(ACESSOS)("escolher %s troca o menu para o daquele acesso", async (acesso) => {
    const recarregar = vi.fn();
    render(<VerComo recarregar={recarregar} />);
    escolherNoSeletor(acesso);
    // Repetir a escolha de agora não é mudança: o padrão é o Super admin.
    expect(recarregar).toHaveBeenCalledTimes(acesso === "super_admin" ? 0 : 1);

    const menu = await menuDoAcessoEscolhido();
    expect(menu.map((i) => i.label)).toEqual(MENU_ESPERADO[acesso]);
  });

  it("o Núcleo do NSP vê as Notificações e o colaborador não", async () => {
    const subitensDoNsp = async (acesso: Acesso) => {
      render(<VerComo recarregar={() => {}} />);
      escolherNoSeletor(acesso);
      cleanup();
      const nsp = (await menuDoAcessoEscolhido()).find((i) => i.label === "NSP");
      return nsp?.subItems?.map((i) => i.label) ?? [];
    };
    expect(await subitensDoNsp("nucleo_nsp")).toContain("Notificações");
    expect(await subitensDoNsp("colaborador")).toEqual(["Notificar incidente"]);
  });

  it("o seletor mostra o acesso que está valendo", () => {
    document.cookie = "hr_ver_como=faturista; path=/";
    render(<VerComo recarregar={() => {}} />);
    expect(screen.getByRole("combobox", { name: "Ver como" }).textContent).toContain("Faturista");
  });
});
