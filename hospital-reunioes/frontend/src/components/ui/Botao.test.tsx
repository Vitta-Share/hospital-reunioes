/**
 * @vitest-environment jsdom
 */

/**
 * O botão do design system (issue #2391, PRD #2342, ADR 0118).
 *
 * A referência é o `componentes.html` do pacote do diretor e a seção 4.1 do
 * `docs/design-system/PLATAFORMA.md`: quatro variantes (cheio, contorno,
 * texto, destrutivo), seis estados em cada uma (padrão, ponteiro em cima,
 * foco, pressionado, desabilitado, carregando) e três alturas (40 px, 32 px na
 * linha, 48 px no celular). O jsdom não aplica o Tailwind: o teste confere a
 * classe que pinta cada estado com o token que o pacote manda usar.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Botao, classeDoBotao } from "./Botao";

afterEach(() => {
  cleanup();
});

function classes(el: HTMLElement): string[] {
  return el.className.split(/\s+/).filter(Boolean);
}

describe("o botão do design system", () => {
  it("cheio, no padrão, é um botão de verdade com o fundo da ação e o texto sobre cor", () => {
    render(<Botao>Fechar caso</Botao>);
    const botao = screen.getByRole("button", { name: "Fechar caso" });

    expect(botao.tagName).toBe("BUTTON");
    expect(botao.getAttribute("type")).toBe("button");
    expect(classes(botao)).toEqual(
      expect.arrayContaining([
        "bg-[var(--cor-acao)]",
        "border-[color:var(--cor-acao)]",
        "text-[color:var(--cor-texto-sobre-cor)]",
        "h-[var(--altura-botao)]",
        "rounded-[var(--raio)]",
        "[font:var(--texto-botao)]",
      ]),
    );
  });
});

/**
 * As cores de cada variante, copiadas das regras `.bt`, `.bt.sec`, `.bt.ter`
 * e `.bt.des` do `componentes.html`: fundo, contorno e texto no padrão, e o
 * fundo e o contorno com o ponteiro em cima e pressionado.
 */
const CORES = {
  cheio: {
    padrao: ["bg-[var(--cor-acao)]", "border-[color:var(--cor-acao)]"],
    texto: "text-[color:var(--cor-texto-sobre-cor)]",
    hover: ["bg-[var(--cor-acao-hover)]", "border-[color:var(--cor-acao-hover)]"],
    pressionado: ["bg-[var(--cor-acao-pressionado)]", "border-[color:var(--cor-acao-pressionado)]"],
  },
  contorno: {
    padrao: ["bg-[var(--cor-superficie)]", "border-[color:var(--cor-acao)]"],
    texto: "text-[color:var(--cor-acao)]",
    hover: ["bg-[var(--cor-acao-suave-hover)]", "border-[color:var(--cor-acao)]"],
    pressionado: ["bg-[var(--cor-acao-suave-pressionado)]", "border-[color:var(--cor-acao)]"],
  },
  texto: {
    padrao: ["bg-transparent", "border-transparent"],
    texto: "text-[color:var(--cor-acao)]",
    hover: ["bg-[var(--cor-acao-suave-hover)]", "border-transparent"],
    pressionado: ["bg-[var(--cor-acao-suave-pressionado)]", "border-transparent"],
  },
  destrutivo: {
    padrao: ["bg-[var(--cor-superficie)]", "border-[color:var(--cor-critico-texto)]"],
    texto: "text-[color:var(--cor-critico-texto)]",
    hover: ["bg-[var(--cor-critico-fundo)]", "border-[color:var(--cor-critico-texto)]"],
    pressionado: ["bg-[var(--cor-critico-fundo-pressionado)]", "border-[color:var(--cor-critico-texto)]"],
  },
  // Sobre a faixa do topo (issue #2464, `PLATAFORMA.md` 3.4): as regras
  // `.cab-modulo .btn.claro` e `.cab-modulo .btn.vidro` do `hsm.css`. O anel
  // do foco é o claro, que aparece sobre o azul.
  clara: {
    padrao: ["bg-[var(--branco)]", "border-[color:var(--branco)]"],
    texto: "text-[color:var(--marinho-900)]",
    hover: ["bg-[var(--cor-acao-suave-hover)]", "border-[color:var(--cor-acao-suave-hover)]"],
    pressionado: ["bg-[var(--cor-acao-suave-pressionado)]", "border-[color:var(--cor-acao-suave-pressionado)]"],
    anel: "outline-[color:var(--cor-foco-sobre-marca)]",
  },
  vidro: {
    padrao: ["bg-[var(--cor-realce-sobre-marca)]", "border-[color:var(--cor-borda-sobre-marca)]"],
    texto: "text-[color:var(--cor-texto-sobre-marca)]",
    hover: ["bg-[var(--cor-borda-sobre-marca)]", "border-[color:var(--cor-borda-sobre-marca)]"],
    pressionado: ["bg-[var(--cor-borda-sobre-marca)]", "border-[color:var(--cor-borda-sobre-marca)]"],
    anel: "outline-[color:var(--cor-foco-sobre-marca)]",
  },
} as const;

/** O anel do foco: o de `cor-foco`, ou o claro nas variantes sobre a faixa. */
function anelDa(variante: keyof typeof CORES): string {
  const cores = CORES[variante];
  return "anel" in cores ? cores.anel : "outline-[color:var(--cor-foco)]";
}

const VARIANTES = Object.keys(CORES) as (keyof typeof CORES)[];

const DESABILITADO = [
  "bg-[var(--cor-acao-desabilitado)]",
  "border-[color:var(--cor-acao-desabilitado)]",
  "text-[color:var(--cor-texto-sobre-desabilitado)]",
];

describe("o link com cara de botão", () => {
  it("usa as mesmas classes do botão, para o link que leva a outra tela", () => {
    render(<Botao variante="clara">Agendar Reunião</Botao>);
    const botao = screen.getByRole("button", { name: "Agendar Reunião" });

    expect(classeDoBotao({ variante: "clara" })).toBe(botao.className);
    expect(botao.getAttribute("data-variante")).toBe("clara");
  });
});

describe("as alturas do botão", () => {
  it("40 px no padrão, 32 px na linha da lista e 48 px no celular", () => {
    render(
      <>
        <Botao>Padrão</Botao>
        <Botao tamanho="linha">Resolver</Botao>
        <Botao tamanho="celular">Celular</Botao>
      </>,
    );

    const padrao = classes(screen.getByRole("button", { name: "Padrão" }));
    expect(padrao).toEqual(expect.arrayContaining(["h-[var(--altura-botao)]", "px-[var(--espaco-5)]"]));

    const linha = classes(screen.getByRole("button", { name: "Resolver" }));
    expect(linha).toEqual(expect.arrayContaining(["h-[var(--altura-botao-linha)]", "px-[var(--espaco-4)]"]));
    expect(linha).not.toContain("h-[var(--altura-botao)]");

    const celular = classes(screen.getByRole("button", { name: "Celular" }));
    expect(celular).toContain("h-[var(--altura-botao-celular)]");
  });

  it("na tela estreita do celular, todo botão sobe para 48 px", () => {
    render(<Botao tamanho="linha">Resolver</Botao>);

    expect(classes(screen.getByRole("button", { name: "Resolver" }))).toContain(
      "max-md:h-[var(--altura-botao-celular)]",
    );
  });
});

describe("o foco e o teclado no botão", () => {
  it("o foco do teclado desenha o anel de 2 px, vencendo o anel global de 3 px", () => {
    render(<Botao>Fechar caso</Botao>);

    expect(classes(screen.getByRole("button", { name: "Fechar caso" }))).toEqual(
      expect.arrayContaining([
        "focus-visible:outline-2!",
        "focus-visible:outline-offset-2!",
        "focus-visible:outline-[color:var(--cor-foco)]!",
      ]),
    );
  });

  it("entra no Tab e age pelo teclado, como botão nativo", () => {
    const aoClicar = vi.fn();
    render(<Botao onClick={aoClicar}>Fechar caso</Botao>);
    const botao = screen.getByRole("button", { name: "Fechar caso" });

    botao.focus();
    expect(document.activeElement).toBe(botao);
    expect(botao.tabIndex).toBe(0);
    fireEvent.click(botao);
    expect(aoClicar).toHaveBeenCalledTimes(1);
  });

  it("desabilitado continua no Tab, para o leitor de tela achar, mas não age", () => {
    const aoClicar = vi.fn();
    render(
      <Botao desabilitado onClick={aoClicar}>
        Fechar caso
      </Botao>,
    );
    const botao = screen.getByRole("button", { name: "Fechar caso" });

    botao.focus();
    expect(document.activeElement).toBe(botao);
    fireEvent.click(botao);
    expect(aoClicar).not.toHaveBeenCalled();
  });

  it("carregando não aceita segundo clique nem envia o formulário de novo", () => {
    const aoEnviar = vi.fn((e: Event) => e.preventDefault());
    render(
      <form onSubmit={(e) => aoEnviar(e.nativeEvent)}>
        <Botao type="submit" carregando>
          Fechando…
        </Botao>
      </form>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Fechando…" }));
    expect(aoEnviar).not.toHaveBeenCalled();
  });
});

describe.each(VARIANTES)("os seis estados do botão %s", (variante) => {
  const cores = CORES[variante];

  it("padrão: as cores da variante", () => {
    render(<Botao variante={variante}>Agir</Botao>);
    const botao = screen.getByRole("button", { name: "Agir" });

    expect(classes(botao)).toEqual(expect.arrayContaining([...cores.padrao, cores.texto]));
  });

  it("ponteiro em cima: o fundo um degrau mais escuro, de verdade e na vitrine", () => {
    render(<Botao variante={variante}>Agir</Botao>);
    const botao = screen.getByRole("button", { name: "Agir" });
    expect(classes(botao)).toEqual(expect.arrayContaining(cores.hover.map((c) => `hover:${c}`)));
    cleanup();

    render(<Botao variante={variante} mostrarEstado="hover">Agir</Botao>);
    const naVitrine = screen.getByRole("button", { name: "Agir" });
    expect(classes(naVitrine)).toEqual(expect.arrayContaining([...cores.hover, cores.texto]));
    expect(classes(naVitrine)).not.toContain(cores.padrao[0]);
  });

  it("pressionado: o fundo do pressionado, de verdade e na vitrine", () => {
    render(<Botao variante={variante}>Agir</Botao>);
    const botao = screen.getByRole("button", { name: "Agir" });
    expect(classes(botao)).toEqual(expect.arrayContaining(cores.pressionado.map((c) => `active:${c}`)));
    cleanup();

    render(<Botao variante={variante} mostrarEstado="pressionado">Agir</Botao>);
    const naVitrine = screen.getByRole("button", { name: "Agir" });
    expect(classes(naVitrine)).toEqual(expect.arrayContaining([...cores.pressionado, cores.texto]));
    expect(classes(naVitrine)).not.toContain(cores.padrao[0]);
  });

  it("foco: o anel de 2 px, afastado 2 px, de verdade e na vitrine", () => {
    render(<Botao variante={variante}>Agir</Botao>);
    expect(classes(screen.getByRole("button", { name: "Agir" }))).toContain(`focus-visible:${anelDa(variante)}!`);
    cleanup();

    render(<Botao variante={variante} mostrarEstado="foco">Agir</Botao>);
    const naVitrine = screen.getByRole("button", { name: "Agir" });

    expect(classes(naVitrine)).toEqual(
      expect.arrayContaining(["outline-2", "outline-solid", "outline-offset-2", anelDa(variante)]),
    );
  });

  it("desabilitado: cinza, marcado com aria-disabled e sem reagir ao ponteiro", () => {
    render(<Botao variante={variante} desabilitado>Agir</Botao>);
    const botao = screen.getByRole("button", { name: "Agir" });

    expect(botao.getAttribute("aria-disabled")).toBe("true");
    expect(classes(botao)).toEqual(expect.arrayContaining([...DESABILITADO, "cursor-not-allowed"]));
    expect(classes(botao).some((c) => c.startsWith("hover:") || c.startsWith("active:"))).toBe(false);
    expect(classes(botao)).not.toContain(cores.texto);
  });

  it("carregando: mantém as cores da variante, com giro e aria-busy", () => {
    render(<Botao variante={variante} carregando>Agindo…</Botao>);
    const botao = screen.getByRole("button", { name: "Agindo…" });

    expect(botao.getAttribute("aria-busy")).toBe("true");
    expect(classes(botao)).toEqual(expect.arrayContaining([...cores.padrao, cores.texto, "cursor-progress"]));
    expect(classes(botao)).not.toContain(DESABILITADO[0]);
    expect(botao.querySelector('[data-giro="true"]')).not.toBeNull();
  });
});

describe("a variante que o botão diz ter", () => {
  it.each(["cheio", "contorno", "texto", "destrutivo"] as const)(
    "%s: o próprio botão marca data-variante com a variante que pinta",
    (variante) => {
      render(<Botao variante={variante}>Agir</Botao>);
      expect(screen.getByRole("button", { name: "Agir" }).getAttribute("data-variante")).toBe(variante);
    },
  );

  it("sem variante, marca cheio, que é a que pinta por padrão", () => {
    render(<Botao>Agir</Botao>);
    expect(screen.getByRole("button", { name: "Agir" }).getAttribute("data-variante")).toBe("cheio");
  });

  it("o chamador não consegue escrever outra variante por cima da que pinta", () => {
    const rotuloFalso = { "data-variante": "contorno" } as Record<string, string>;
    render(
      <Botao variante="cheio" {...rotuloFalso}>
        Agir
      </Botao>,
    );
    expect(screen.getByRole("button", { name: "Agir" }).getAttribute("data-variante")).toBe("cheio");
  });
});
