/**
 * @vitest-environment jsdom
 */

/**
 * O Super admin dá e tira o perfil do DP/RH na tela de usuários (issue #2612,
 * ADR 0126, decisão 9): quem tem o perfil preenche o Setor das pessoas.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UsuarioFormModal } from "./UsuarioFormModal";
import { AdminUsuario, AdminUsuarioPayload } from "./types";

const PESSOA: AdminUsuario = {
  id: "P010",
  nome_completo: "Pessoa de Teste",
  email: "pessoa@x.com",
  cargo: "Analista",
  area: null,
  setor: null,
  role: "coordenador",
  ativo: true,
  is_externo: false,
  is_super_admin: false,
  access_profile: "regular",
  perfil_cadastro: null,
};

function montar(initial: AdminUsuario, mode: "create" | "edit" = "edit") {
  const enviados: AdminUsuarioPayload[] = [];
  render(
    <UsuarioFormModal
      mode={mode}
      initial={initial}
      roleOptions={["coordenador"]}
      onClose={() => {}}
      onSubmit={async (payload) => {
        enviados.push(payload);
        return true;
      }}
    />
  );
  return enviados;
}

const caixa = () =>
  screen.getByRole("checkbox", { name: /Preenche o Setor das pessoas/ }) as HTMLInputElement;

function salvar() {
  fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
}

afterEach(cleanup);

describe("o perfil do DP/RH (issue #2612)", () => {
  it("mostra marcado para quem já é do DP/RH", () => {
    montar({ ...PESSOA, perfil_cadastro: "dp_rh" });

    expect(caixa().checked).toBe(true);
  });

  it("marcar dá o perfil", async () => {
    const enviados = montar(PESSOA);

    fireEvent.click(caixa());
    salvar();

    await vi.waitFor(() => expect(enviados[0]?.perfil_cadastro).toBe("dp_rh"));
  });

  it("desmarcar tira o perfil", async () => {
    const enviados = montar({ ...PESSOA, perfil_cadastro: "dp_rh" });

    fireEvent.click(caixa());
    salvar();

    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).toHaveProperty("perfil_cadastro", null);
  });

  it("quem não mexe no perfil não manda o perfil", async () => {
    const enviados = montar({ ...PESSOA, perfil_cadastro: "dp_rh" });

    fireEvent.change(screen.getByLabelText("Área"), { target: { value: "RH" } });
    salvar();

    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).not.toHaveProperty("perfil_cadastro");
  });
});
