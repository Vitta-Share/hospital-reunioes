/**
 * @vitest-environment jsdom
 */

/**
 * A folha lateral e o atalho rápido do kit das telas (issue #2464, PRD
 * #2342). A folha é a `gaveta` do site do diretor: o detalhe abre ao lado da
 * lista, como diálogo, com o foco no "Fechar" e Esc para sair. O atalho é o
 * `tile`: um bloco clicável por inteiro, com ícone e rótulo (`PLATAFORMA.md`
 * 4.7, cartão de navegação).
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AtalhoRapido } from "./AtalhoRapido";
import { FolhaLateral } from "./FolhaLateral";
import { MenuDeMaisOpcoes } from "./MenuDeMaisOpcoes";

afterEach(() => {
  cleanup();
});

describe("a folha lateral", () => {
  it("fechada, não existe", () => {
    render(
      <FolhaLateral aberta={false} aoFechar={() => {}} titulo="Reunião de qualidade">
        corpo
      </FolhaLateral>,
    );

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("aberta, é um diálogo modal com o título como nome e o foco no Fechar", () => {
    render(
      <FolhaLateral
        aberta
        aoFechar={() => {}}
        titulo="Reunião de qualidade"
        sobre="Programada"
        pe={<button type="button">Editar</button>}
      >
        <p>Corpo da folha</p>
      </FolhaLateral>,
    );

    const folha = screen.getByRole("dialog", { name: "Reunião de qualidade" });
    expect(folha.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByText("Programada")).not.toBeNull();
    expect(screen.getByText("Corpo da folha")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Editar" })).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Fechar" }));
  });

  it("fecha pelo botão, pelo Esc e ao tocar fora, mas não ao clicar dentro", () => {
    const aoFechar = vi.fn();
    render(
      <FolhaLateral aberta aoFechar={aoFechar} titulo="Detalhe">
        <p>Dentro</p>
      </FolhaLateral>,
    );

    fireEvent.click(screen.getByText("Dentro"));
    expect(aoFechar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.click(document.querySelector("[data-fundo-da-folha]") as HTMLElement);
    expect(aoFechar).toHaveBeenCalledTimes(3);
  });

  it("devolve o foco a quem a abriu, ao fechar", () => {
    function Tela({ aberta }: { aberta: boolean }) {
      return (
        <>
          <button type="button">Abrir detalhe</button>
          <FolhaLateral aberta={aberta} aoFechar={() => {}} titulo="Detalhe">
            corpo
          </FolhaLateral>
        </>
      );
    }
    const { rerender } = render(<Tela aberta={false} />);
    const abrir = screen.getByRole("button", { name: "Abrir detalhe" });
    abrir.focus();

    rerender(<Tela aberta />);
    expect(document.activeElement).not.toBe(abrir);
    rerender(<Tela aberta={false} />);

    expect(document.activeElement).toBe(abrir);
  });

  it("segura o Tab dentro da folha", () => {
    render(
      <FolhaLateral aberta aoFechar={() => {}} titulo="Detalhe" pe={<button type="button">Salvar</button>}>
        corpo
      </FolhaLateral>,
    );
    const fechar = screen.getByRole("button", { name: "Fechar" });
    const salvar = screen.getByRole("button", { name: "Salvar" });

    salvar.focus();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Tab" });
    expect(document.activeElement).toBe(fechar);

    fechar.focus();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(salvar);
  });
});

// Revisão do PR #2466: o Esc de um menu aberto dentro da folha fecha só o
// menu (ele marca o evento com preventDefault e deixa subir), e a folha ouve o
// teclado no documento, então o Esc e a trava do Tab seguem valendo quando um
// clique no texto da folha manda o foco para o body.
describe("a folha lateral com o foco fora dela ou um menu aberto dentro", () => {
  it("o Esc de um menu aberto dentro da folha fecha só o menu", () => {
    const aoFechar = vi.fn();
    render(
      <FolhaLateral aberta aoFechar={aoFechar} titulo="Detalhe">
        <MenuDeMaisOpcoes rotulo="Mais opções: Detalhe" itens={[{ rotulo: "Duplicar", aoEscolher: () => {} }]} />
      </FolhaLateral>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mais opções: Detalhe" }));
    const item = screen.getByRole("menuitem", { name: "Duplicar" });

    fireEvent.keyDown(item, { key: "Escape" });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(aoFechar).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  it("com o foco no body, o Esc ainda fecha e o Tab volta para dentro da folha", () => {
    const aoFechar = vi.fn();
    render(
      <FolhaLateral aberta aoFechar={aoFechar} titulo="Detalhe" pe={<button type="button">Salvar</button>}>
        <p>Texto da folha</p>
      </FolhaLateral>,
    );
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);

    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Fechar" }));

    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Salvar" }));

    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });
});

describe("o atalho rápido", () => {
  it("com href, é um link clicável por inteiro com o rótulo como nome e o ícone decorativo", () => {
    render(<AtalhoRapido rotulo="Calendário" href="/reunioes/calendario" icone={<svg />} />);

    const atalho = screen.getByRole("link", { name: "Calendário" });
    expect(atalho.getAttribute("href")).toBe("/reunioes/calendario");
    expect(atalho.querySelector("[aria-hidden]")).not.toBeNull();
  });

  it("com aoClicar, é um botão", () => {
    const aoClicar = vi.fn();
    render(<AtalhoRapido rotulo="Agendar Reunião" aoClicar={aoClicar} icone={<svg />} />);

    fireEvent.click(screen.getByRole("button", { name: "Agendar Reunião" }));

    expect(aoClicar).toHaveBeenCalledTimes(1);
  });

  it("tem raio de 12 px e o alvo de toque mínimo", () => {
    render(<AtalhoRapido rotulo="POPs" href="/pops" icone={<svg />} />);

    expect(screen.getByRole("link", { name: "POPs" }).className.split(/\s+/)).toEqual(
      expect.arrayContaining(["rounded-(--raio)", "min-h-(--altura-toque-min)"]),
    );
  });
});
