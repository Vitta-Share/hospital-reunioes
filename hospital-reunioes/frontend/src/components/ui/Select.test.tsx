// @vitest-environment jsdom
// O Select do design system no lugar do <select> nativo (ADR 0012, issue #2355).
// O nativo entregava de graça o nome acessível, o teclado, o valor vazio e o
// `required` do formulário; estes testes travam que o Select entrega o mesmo.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Select } from "./Select";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// O jsdom não tem layout: simula o navegador. O campo fica em (50, 100), com
// 200 x 30. A lista aberta ainda roda a entrada (`animate-fade-in-up`, que começa
// 12 px abaixo) e um ancestral com `transform` desloca tudo o que é `fixed`.
function simularLayout(ancestral = { top: 0, left: 0 }) {
  const ret = (left: number, top: number, width: number, height: number) =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.getAttribute("role") === "combobox") return ret(50, 100, 200, 30);
    const top = (parseFloat(this.style.top) || 0) + ancestral.top;
    const left = (parseFloat(this.style.left) || 0) + ancestral.left;
    if (this.getAttribute("role") === "listbox") return ret(left, top + 12, 200, 100);
    return ret(left, top, 0, 0);
  });
}

const OPCOES = [
  { value: "", label: "Escolha o setor" },
  { value: "uti", label: "UTI" },
  { value: "pronto", label: "Pronto-socorro" },
];

function Controlado({ inicial = "", aoMudar = () => {} }: { inicial?: string; aoMudar?: (v: string) => void }) {
  const [valor, setValor] = useState(inicial);
  return (
    <Select
      aria-label="Setor"
      options={OPCOES}
      value={valor}
      onChange={(v) => {
        setValor(v);
        aoMudar(v);
      }}
    />
  );
}

describe("Select", () => {
  it("usa o aria-label como nome acessível, como o nativo", () => {
    render(<Controlado />);
    expect(screen.getByRole("combobox", { name: "Setor" })).toBeTruthy();
  });

  it("mostra o rótulo da opção de valor vazio quando ela existe", () => {
    render(<Controlado />);
    expect(screen.getByRole("combobox", { name: "Setor" }).textContent).toContain("Escolha o setor");
  });

  it("escolhe pelo clique e volta para o valor vazio", () => {
    const aoMudar = vi.fn();
    render(<Controlado inicial="uti" aoMudar={aoMudar} />);
    const campo = screen.getByRole("combobox", { name: "Setor" });
    expect(campo.textContent).toContain("UTI");

    fireEvent.click(campo);
    fireEvent.click(screen.getByRole("option", { name: "Pronto-socorro" }));
    expect(aoMudar).toHaveBeenLastCalledWith("pronto");
    expect(campo.textContent).toContain("Pronto-socorro");

    fireEvent.click(campo);
    fireEvent.click(screen.getByRole("option", { name: "Escolha o setor" }));
    expect(aoMudar).toHaveBeenLastCalledWith("");
    expect(campo.textContent).toContain("Escolha o setor");
  });

  it("funciona no teclado: seta abre e anda, Enter escolhe, Esc fecha sem mudar", () => {
    const aoMudar = vi.fn();
    render(<Controlado aoMudar={aoMudar} />);
    const campo = screen.getByRole("combobox", { name: "Setor" });

    fireEvent.keyDown(campo, { key: "ArrowDown" });
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.keyDown(campo, { key: "ArrowDown" });
    fireEvent.keyDown(campo, { key: "Enter" });
    expect(aoMudar).toHaveBeenLastCalledWith("uti");
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.keyDown(campo, { key: "ArrowDown" });
    fireEvent.keyDown(campo, { key: "ArrowDown" });
    fireEvent.keyDown(campo, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(aoMudar).toHaveBeenCalledTimes(1);
  });

  it("dentro de um <label>, o clique na opção não volta para o botão e não reabre a lista", () => {
    const aoMudar = vi.fn();
    render(
      <label>
        Setor
        <Select options={OPCOES} value="" onChange={aoMudar} />
      </label>,
    );
    fireEvent.click(screen.getByRole("combobox"));
    // `fireEvent` devolve false quando o clique foi cancelado: sem o cancelamento,
    // o navegador repassa o clique do label ao botão, que abre a lista de novo.
    const seguiu = fireEvent.click(screen.getByRole("option", { name: "UTI" }));
    expect(seguiu).toBe(false);
    expect(aoMudar).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("escolher a opção que já estava não chama o onChange, como o nativo", () => {
    const aoMudar = vi.fn();
    render(<Controlado inicial="uti" aoMudar={aoMudar} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Setor" }));
    fireEvent.click(screen.getByRole("option", { name: "UTI" }));
    expect(aoMudar).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("a lista aberta é fixa na tela, para não ser cortada por tabela com rolagem", () => {
    render(
      <div style={{ overflowX: "auto" }}>
        <Controlado />
      </div>,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Setor" }));
    expect(screen.getByRole("listbox").className).toContain("fixed");
    expect(screen.getByRole("listbox").className).not.toContain("absolute");
  });

  it("a lista aberta tem fundo branco, desenhada pelo próprio app", () => {
    render(<Controlado />);
    fireEvent.click(screen.getByRole("combobox", { name: "Setor" }));
    expect(screen.getByRole("listbox").className).toContain("bg-white");
  });

  it("no tamanho compacto o campo fica com a letra pequena das tabelas", () => {
    render(<Select aria-label="Unidade" size="sm" options={OPCOES} value="" onChange={() => {}} />);
    expect(screen.getByRole("combobox", { name: "Unidade" }).className).toContain("text-xs");
  });

  it("no tamanho grande o campo tem o alvo de toque de 44 px das telas de celular", () => {
    render(<Select aria-label="Setor" size="lg" options={OPCOES} value="" onChange={() => {}} />);
    expect(screen.getByRole("combobox", { name: "Setor" }).className).toContain("min-h-[44px]");
  });

  it("o aviso pinta a borda de âmbar, como o nativo pintava a frequência vazia", () => {
    render(<Select aria-label="Frequência" warning options={OPCOES} value="" onChange={() => {}} />);
    expect(screen.getByRole("combobox", { name: "Frequência" }).className).toContain("border-amber-300");
  });

  it("com required, o formulário não envia vazio e envia com valor", () => {
    const enviar = vi.fn((e: React.FormEvent) => e.preventDefault());
    function Formulario() {
      const [valor, setValor] = useState("");
      return (
        <form onSubmit={enviar}>
          <Select aria-label="Pessoa" required name="pessoa" options={OPCOES} value={valor} onChange={setValor} />
          <button type="submit">Salvar</button>
        </form>
      );
    }
    const { container } = render(<Formulario />);
    const form = container.querySelector("form")!;
    expect(form.checkValidity()).toBe(false);

    fireEvent.click(screen.getByRole("combobox", { name: "Pessoa" }));
    fireEvent.click(screen.getByRole("option", { name: "UTI" }));
    expect(form.checkValidity()).toBe(true);
    expect(new FormData(form).get("pessoa")).toBe("uti");
  });

  it("a lista abre colada embaixo do campo, sem tomar a animação de entrada por deslocamento", () => {
    simularLayout();
    render(<Controlado />);
    fireEvent.click(screen.getByRole("combobox", { name: "Setor" }));
    // Campo termina em 130; a lista começa 4 px abaixo, quando a animação acabar.
    expect(screen.getByRole("listbox").style.top).toBe("134px");
    expect(screen.getByRole("listbox").style.left).toBe("50px");
  });

  it("dentro de um ancestral com transform (modal), desconta o deslocamento dele", () => {
    simularLayout({ top: 30, left: 20 });
    render(<Controlado />);
    fireEvent.click(screen.getByRole("combobox", { name: "Setor" }));
    expect(screen.getByRole("listbox").style.top).toBe("104px");
    expect(screen.getByRole("listbox").style.left).toBe("30px");
  });
});
