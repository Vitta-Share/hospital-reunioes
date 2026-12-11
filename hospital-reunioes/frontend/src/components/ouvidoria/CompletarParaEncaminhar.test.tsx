/**
 * @vitest-environment jsdom
 */

/**
 * A janela COMPLETAR PARA ENCAMINHAR (issue #2369, ADR 0125, decisão 4): só
 * os campos que faltam, o paciente por nome e nascimento ou pelo número do
 * atendimento, e o botão bloqueado só com campo sem valor e sem a marca de
 * não informado com motivo.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CompletarParaEncaminhar } from "./CompletarParaEncaminhar";

const PACIENTE = {
  campo: "paciente",
  rotulo: "Paciente",
  dica: "Nome e data de nascimento, ou o número do atendimento.",
};
const FATO = { campo: "fato", rotulo: "Fato", dica: "Descreva o fato: o que foi feito ou deixado de fazer." };

afterEach(cleanup);

function montar(faltando = [PACIENTE, FATO]) {
  const onEncaminhar = vi.fn();
  render(<CompletarParaEncaminhar faltando={faltando as never} onEncaminhar={onEncaminhar} onCancelar={vi.fn()} />);
  return onEncaminhar;
}

function botao() {
  return screen.getByRole("button", { name: "Encaminhar" }) as HTMLButtonElement;
}

describe("a janela COMPLETAR PARA ENCAMINHAR", () => {
  it("mostra a dica de cada campo que falta", () => {
    montar();

    expect(screen.getByText("Descreva o fato: o que foi feito ou deixado de fazer.")).toBeTruthy();
    expect(screen.getByText("Nome e data de nascimento, ou o número do atendimento.")).toBeTruthy();
  });

  it("o paciente só com o nome ainda bloqueia; com o nascimento libera", () => {
    const onEncaminhar = montar([PACIENTE]);

    fireEvent.change(screen.getByLabelText("Nome do paciente"), { target: { value: "Ana Maria" } });
    expect(botao().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Data de nascimento"), { target: { value: "1948-03-02" } });
    expect(botao().disabled).toBe(false);
    fireEvent.click(botao());

    expect(onEncaminhar).toHaveBeenCalledWith({
      completados: { paciente: { nome: "Ana Maria", nascimento: "1948-03-02" } },
      nao_informados: {},
    }, false);
  });

  it("o paciente pelo número do atendimento libera sozinho", () => {
    const onEncaminhar = montar([PACIENTE]);

    fireEvent.change(screen.getByLabelText("Número do atendimento"), { target: { value: "A-123456" } });
    fireEvent.click(botao());

    expect(onEncaminhar).toHaveBeenCalledWith({
      completados: { paciente: { atendimento: "A-123456" } },
      nao_informados: {},
    }, false);
  });

  it("o botão só fica bloqueado com campo sem valor e sem a marca com motivo", () => {
    montar();

    fireEvent.change(screen.getByLabelText("Fato"), { target: { value: "Trocaram a medicação." } });
    expect(botao().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Não informado pelo manifestante: Paciente"));
    expect(botao().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Motivo: Paciente"), { target: { value: "Visitante sem vínculo." } });
    expect(botao().disabled).toBe(false);
  });

  it("nunca pede dano ou consequência", () => {
    montar();

    const texto = document.body.textContent?.toLowerCase() ?? "";
    expect(texto).not.toContain("dano");
    expect(texto).not.toContain("consequência");
  });
});

const PROFISSIONAL = { campo: "profissional", rotulo: "Profissional citado", dica: "Nome, função, descrição ou setor e turno." };
const PERGUNTA = "O manifestante aceita ser procurado pelo Comitê de Conduta para contar o que aconteceu?";

function montarCanal(faltando: unknown[], perguntaContato: boolean) {
  const onEncaminhar = vi.fn();
  render(
    <CompletarParaEncaminhar
      faltando={faltando as never}
      destinos={["nucleo", "canal"]}
      perguntaContato={perguntaContato}
      onEncaminhar={onEncaminhar}
      onCancelar={vi.fn()}
    />,
  );
  return onEncaminhar;
}

describe("a janela com o Canal de Conduta (issue #2371)", () => {
  it("o profissional citado aceita função ou setor e turno, em texto livre", () => {
    const onEncaminhar = montarCanal([PROFISSIONAL], false);

    fireEvent.change(screen.getByLabelText("Profissional citado"), {
      target: { value: "Recepção, turno da noite" },
    });
    fireEvent.click(botao());

    expect(onEncaminhar).toHaveBeenCalledWith(
      { completados: { profissional: "Recepção, turno da noite" }, nao_informados: {} },
      false,
    );
  });

  it("com os dois destinos, a frase diz que o Núcleo e o Comitê vão apurar", () => {
    montarCanal([PROFISSIONAL], false);

    expect(screen.getByText(/o Núcleo e o Comitê de Conduta começar a apurar/)).toBeTruthy();
  });

  it("sem identificação e contato, a pergunta de contato não aparece", () => {
    montarCanal([PROFISSIONAL], false);

    expect(screen.queryByText(PERGUNTA)).toBeNull();
  });

  it("a pergunta de contato trava o botão até a resposta, e o Sim viaja", () => {
    const onEncaminhar = montarCanal([], true);

    expect(screen.getByText(PERGUNTA)).toBeTruthy();
    expect(botao().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Sim"));
    fireEvent.click(botao());

    expect(onEncaminhar).toHaveBeenCalledWith({ completados: {}, nao_informados: {} }, true);
  });

  it("o Não viaja como false", () => {
    const onEncaminhar = montarCanal([], true);

    fireEvent.click(screen.getByLabelText("Não"));
    fireEvent.click(botao());

    expect(onEncaminhar).toHaveBeenCalledWith({ completados: {}, nao_informados: {} }, false);
  });
});
