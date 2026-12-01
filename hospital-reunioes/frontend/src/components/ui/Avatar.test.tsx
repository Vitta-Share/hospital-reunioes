/**
 * @vitest-environment jsdom
 */

/**
 * O avatar (issue #2393, PRD #2342, ADR 0118, `PLATAFORMA.md` 4.16): um
 * desenho só, redondo e neutro, o único elemento redondo do app. 32 px na
 * linha; 44 px ao lado de nome e cargo (24 + 20 de entrelinha). Grupo de até
 * 3, depois "+2". As iniciais vêm do nome, nunca de uma cor por pessoa.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Avatar, GrupoDeAvatares } from "./Avatar";

afterEach(() => {
  cleanup();
});

describe("o avatar", () => {
  it("é redondo, neutro e tem 32 px na linha", () => {
    render(<Avatar nome="Ana Souza" />);
    const avatar = screen.getByRole("img", { name: "Ana Souza" });

    expect(avatar.style.borderRadius).toBe("50%");
    expect(avatar.style.width).toBe("32px");
    expect(avatar.style.height).toBe("32px");
    expect(avatar.style.background).toBe("var(--cor-avatar-fundo)");
    expect(avatar.style.color).toBe("var(--cor-avatar-texto)");
  });

  it("tem 44 px ao lado de nome e cargo", () => {
    render(<Avatar nome="Ana Souza" tamanho="perfil" />);
    const avatar = screen.getByRole("img", { name: "Ana Souza" });

    expect(avatar.style.width).toBe("44px");
    expect(avatar.style.height).toBe("44px");
  });

  it.each([
    ["Ana Souza", "AS"],
    ["Maria da Silva Pereira", "MP"],
    ["Érica", "É"],
    ["  joão   batista  ", "JB"],
    ["", "?"],
  ])("mostra as iniciais de %j como %s", (nome, iniciais) => {
    const { container } = render(<Avatar nome={nome} />);

    expect(container.textContent).toBe(iniciais);
  });

  it("todas as pessoas têm a mesma cor, sem cor por nome", () => {
    render(
      <>
        <Avatar nome="Ana Souza" />
        <Avatar nome="Bruno Lima" />
      </>,
    );
    const [ana, bruno] = screen.getAllByRole("img");

    expect(ana.style.background).toBe(bruno.style.background);
    expect(ana.style.color).toBe(bruno.style.color);
  });
});

describe("o grupo de avatares", () => {
  it("mostra até 3 pessoas e resume o resto em +N", () => {
    render(<GrupoDeAvatares nomes={["Ana Souza", "Bruno Lima", "Carla Dias", "Davi Melo", "Eva Rocha"]} />);

    expect(screen.getAllByRole("img", { name: /^[A-Z][a-z]+ [A-Z][a-z]+$/ })).toHaveLength(3);
    const resto = screen.getByRole("img", { name: "Mais 2 pessoas" });
    expect(resto.textContent).toBe("+2");
    expect(resto.style.borderRadius).toBe("50%");
  });

  it("com 3 pessoas ou menos não mostra o +N", () => {
    render(<GrupoDeAvatares nomes={["Ana Souza", "Bruno Lima", "Carla Dias"]} />);

    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.queryByText(/^\+/)).toBeNull();
  });

  it("com uma pessoa a mais, diz no singular", () => {
    render(<GrupoDeAvatares nomes={["Ana Souza", "Bruno Lima", "Carla Dias", "Davi Melo"]} />);

    expect(screen.getByRole("img", { name: "Mais 1 pessoa" }).textContent).toBe("+1");
  });
});
