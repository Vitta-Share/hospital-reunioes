/**
 * @vitest-environment jsdom
 */

/**
 * O campo de formulário do design system (issue #2391, PRD #2342, ADR 0118).
 *
 * A referência é o `componentes.html` do pacote do diretor e a seção 4.2 do
 * `docs/design-system/PLATAFORMA.md`: rótulo fixo acima, ajuda abaixo e cinco
 * estados (inativo, inválido, confirmado, somente leitura e desabilitado),
 * além do ponteiro em cima e do foco. O jsdom não aplica o Tailwind: o teste
 * confere a classe que pinta cada estado com o token que o pacote manda usar.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Campo } from "./Campo";

afterEach(() => {
  cleanup();
});

function classes(el: Element): string[] {
  return (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

describe("o campo do design system", () => {
  it("tem o rótulo fixo acima, ligado ao campo, e a ajuda abaixo, que descreve o campo", () => {
    render(<Campo rotulo="Número da guia" ajuda="Seis algarismos, como 204518." />);
    const campo = screen.getByLabelText("Número da guia");

    expect(campo.tagName).toBe("INPUT");
    const rotulo = screen.getByText("Número da guia");
    expect(rotulo.tagName).toBe("LABEL");
    expect(rotulo.compareDocumentPosition(campo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(classes(rotulo)).toEqual(
      expect.arrayContaining(["[font:var(--texto-rotulo)]", "uppercase", "text-[color:var(--cor-texto-titulo)]"]),
    );

    const ajuda = screen.getByText("Seis algarismos, como 204518.");
    expect(campo.getAttribute("aria-describedby")).toBe(ajuda.id);
    expect(campo.compareDocumentPosition(ajuda) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(classes(ajuda)).toContain("[font:var(--texto-legenda)]");
  });

  it("sem ajuda, o campo não aponta para descrição nenhuma", () => {
    render(<Campo rotulo="Setor" />);

    expect(screen.getByLabelText("Setor").hasAttribute("aria-describedby")).toBe(false);
  });

  it("mede 40 px, e 48 px no celular, com o raio e o respiro do pacote", () => {
    render(<Campo rotulo="Setor" />);

    expect(classes(screen.getByLabelText("Setor"))).toEqual(
      expect.arrayContaining([
        "h-[var(--altura-campo)]",
        "max-md:h-[var(--altura-campo-celular)]",
        "rounded-[var(--raio)]",
        "px-[var(--espaco-3)]",
        "[font:var(--texto-corpo)]",
      ]),
    );
  });
});

/** As regras `.campo input`, `.campo.inv`, `.campo.ok`, `.campo.leit` e `.campo.des` do `componentes.html`. */
const INATIVO = ["bg-[var(--cor-superficie-rebaixada)]", "border-[color:var(--cor-borda-controle)]"];
const SOB_O_PONTEIRO = "hover:border-[color:var(--cor-borda-controle-hover)]";

describe("os cinco estados do campo", () => {
  it("inativo: fundo rebaixado, contorno de controle, que escurece sob o ponteiro", () => {
    render(<Campo rotulo="Número da guia" />);
    const campo = screen.getByLabelText("Número da guia");

    expect(classes(campo)).toEqual(expect.arrayContaining([...INATIVO, SOB_O_PONTEIRO, "text-[color:var(--cor-texto)]"]));
    expect(campo.hasAttribute("aria-invalid")).toBe(false);
    expect((campo as HTMLInputElement).readOnly).toBe(false);
  });

  it("inválido: contorno e fundo de crítico, mensagem em crítico com ícone, aria-invalid", () => {
    render(<Campo rotulo="Matrícula" estado="invalido" ajuda="Use só algarismos." defaultValue="20A4" />);
    const campo = screen.getByLabelText("Matrícula");

    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(classes(campo)).toEqual(
      expect.arrayContaining(["bg-[var(--cor-campo-invalido-fundo)]", "border-[color:var(--cor-critico-solido)]"]),
    );
    expect(classes(campo)).not.toContain(INATIVO[1]);
    expect(classes(campo)).not.toContain(SOB_O_PONTEIRO);

    const ajuda = screen.getByText("Use só algarismos.");
    expect(classes(ajuda)).toContain("text-[color:var(--cor-critico-texto)]");
    expect(ajuda.querySelector("svg")).not.toBeNull();
  });

  it("confirmado: o visto dentro do campo, em sucesso, com respiro para ele", () => {
    render(<Campo rotulo="Número da conta" estado="confirmado" ajuda="Conta localizada." defaultValue="204518" />);
    const campo = screen.getByLabelText("Número da conta");

    expect(classes(campo)).toEqual(expect.arrayContaining([...INATIVO, SOB_O_PONTEIRO, "pr-[var(--espaco-8)]"]));
    const visto = campo.parentElement?.querySelector('svg[data-visto="true"]');
    expect(visto).not.toBeNull();
    expect(classes(visto as Element)).toContain("text-[color:var(--cor-sucesso-solido)]");
    expect(classes(screen.getByText("Conta localizada."))).toContain("text-[color:var(--cor-texto-secundario)]");
  });

  it("somente leitura: sem fundo, contorno comum, e não se edita", () => {
    render(<Campo rotulo="Aberto por" estado="leitura" defaultValue="Rosa Silva" />);
    const campo = screen.getByLabelText("Aberto por") as HTMLInputElement;

    expect(campo.readOnly).toBe(true);
    expect(classes(campo)).toEqual(expect.arrayContaining(["bg-transparent", "border-[color:var(--cor-borda)]"]));
    expect(classes(campo)).not.toContain(SOB_O_PONTEIRO);
  });

  it("desabilitado: cinza, marcado com aria-disabled, e não se edita", () => {
    render(<Campo rotulo="Centro de custo" estado="desabilitado" defaultValue="Indisponível" />);
    const campo = screen.getByLabelText("Centro de custo") as HTMLInputElement;

    expect(campo.getAttribute("aria-disabled")).toBe("true");
    expect(campo.readOnly).toBe(true);
    expect(classes(campo)).toEqual(
      expect.arrayContaining([
        "bg-[var(--cor-acao-desabilitado)]",
        "border-[color:var(--cor-acao-desabilitado)]",
        "text-[color:var(--cor-texto-sobre-desabilitado)]",
        "cursor-not-allowed",
      ]),
    );
    expect(classes(campo)).not.toContain(SOB_O_PONTEIRO);
  });
});

describe("o ponteiro, o foco e o teclado no campo", () => {
  it("ponteiro em cima, parado na vitrine: o contorno mais escuro", () => {
    render(<Campo rotulo="Setor" mostrarEstado="hover" />);

    const campo = classes(screen.getByLabelText("Setor"));
    expect(campo).toContain("border-[color:var(--cor-borda-controle-hover)]");
    expect(campo).not.toContain(INATIVO[1]);
  });

  it("o foco do teclado desenha o anel de 2 px, vencendo o anel global de 3 px", () => {
    render(<Campo rotulo="E-mail do hospital" />);

    expect(classes(screen.getByLabelText("E-mail do hospital"))).toEqual(
      expect.arrayContaining([
        "focus-visible:outline-2!",
        "focus-visible:outline-offset-2!",
        "focus-visible:outline-[color:var(--cor-foco)]!",
      ]),
    );
  });

  it("foco, parado na vitrine: o mesmo anel de 2 px", () => {
    render(<Campo rotulo="E-mail do hospital" mostrarEstado="foco" />);

    expect(classes(screen.getByLabelText("E-mail do hospital"))).toEqual(
      expect.arrayContaining(["outline-2", "outline-solid", "outline-offset-2", "outline-[color:var(--cor-foco)]"]),
    );
  });

  it("recebe o foco e o que se digita, e repassa a mudança", () => {
    const aoMudar = vi.fn();
    render(<Campo rotulo="Setor" onChange={aoMudar} />);
    const campo = screen.getByLabelText("Setor") as HTMLInputElement;

    campo.focus();
    expect(document.activeElement).toBe(campo);
    fireEvent.change(campo, { target: { value: "Faturamento" } });
    expect(aoMudar).toHaveBeenCalledTimes(1);
    expect(campo.value).toBe("Faturamento");
  });
});
