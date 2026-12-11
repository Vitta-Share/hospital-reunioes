/**
 * @vitest-environment jsdom
 */

/**
 * Notificar incidente igual à referência (issue #2463, PRD #2342,
 * `T.notificarpublico` do protótipo): a abertura "Viu algo que podia machucar
 * um paciente?", os cinco passos da trilha (issue #2530) no cartão de passo com as perguntas da
 * referência, e a tela final com o protocolo, o bloco "Caso grave" quando o
 * dano é grave e "Acompanhar a notificação". Sem a chave, fica como hoje
 * (`page.test.tsx`).
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import NotificarPage from "./page";
import {
  passarPelaTrilha,
  respostaDaTrilha,
  semPacienteEnvolvido,
} from "@/components/seguranca-do-paciente/trilhaDeTeste";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const trilha = respostaDaTrilha(String(url));
      if (trilha) return trilha;
      if (String(url).includes("/publico/setores")) {
        return { ok: true, status: 200, json: async () => ({ setores: [{ id: "s1", nome: "Emergência" }] }) } as Response;
      }
      if (String(url).includes("/publico/notificacoes")) {
        return {
          ok: true,
          status: 201,
          json: async () => ({ protocolo: "NSP-2026-0233", criado_em: null, codigo_acompanhamento: "M2X-81T" }),
        } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const botao = (nome: string | RegExp) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;
const titulo = () => screen.getByRole("heading", { level: 2 }).textContent;
const linhaDoPasso = (c: HTMLElement) => c.querySelector("[data-linha-do-passo]")?.textContent;
const pe = (c: HTMLElement) => [...c.querySelector("[data-pe-do-passo]")!.children].map((e) => e.textContent);

async function escolherSetor(nome: string) {
  // O Select da casa (ADR 0012): abre a lista e clica na opção.
  const setor = screen.getByRole("combobox", { name: "Setor" });
  await waitFor(() => {
    if (setor.getAttribute("aria-expanded") !== "true") fireEvent.click(setor);
    expect(screen.getByRole("option", { name: nome })).toBeTruthy();
  });
  fireEvent.click(screen.getByRole("option", { name: nome }));
}

async function ateOFim(container: HTMLElement, { grave }: { grave: boolean }) {
  fireEvent.click(botao("Começar"));
  await passarPelaTrilha();
  fireEvent.change(screen.getByLabelText("Conte com as suas palavras"), { target: { value: "Dose dupla." } });
  semPacienteEnvolvido();
  fireEvent.click(botao("Continuar"));
  await escolherSetor("Emergência");
  fireEvent.click(botao("Tarde"));
  fireEvent.click(botao("Continuar"));
  fireEvent.click(botao("Chegou, com dano"));
  const gravidade = screen.getByRole("group", { name: "Foi grave ou houve morte?" });
  fireEvent.click(within(gravidade).getByRole("button", { name: grave ? /^Sim/ : /^Não/ }));
  fireEvent.click(botao("Continuar"));
  fireEvent.click(botao(/Sem me identificar/));
  expect(pe(container)).toEqual(["Voltar", "Enviar a notificação"]);
  fireEvent.click(botao("Enviar a notificação"));
  await screen.findByText("NSP-2026-0233");
}

describe("Notificar incidente no visual novo", () => {
  it("a faixa diz Notificar incidente, o Núcleo e Cuidar bem., sem o logotipo colorido", () => {
    const { container } = render(<NotificarPage />);

    const faixa = container.querySelector("[data-faixa-de-marca]")!;
    expect(faixa.querySelector("h1")?.textContent).toBe("Notificar incidente");
    expect(faixa.textContent).toContain(
      "Núcleo de Segurança do Paciente. Toda notificação ajuda a evitar o próximo erro.",
    );
    expect(faixa.textContent).toContain("Cuidar bem.");
    expect(container.querySelectorAll("img")).toHaveLength(1);
  });

  it("abre pelo cartão Viu algo que podia machucar um paciente?, com Notificar não é denunciar e Começar", () => {
    const { container } = render(<NotificarPage />);

    expect(titulo()).toBe("Viu algo que podia machucar um paciente?");
    expect(screen.getByText("Notificar não é denunciar")).toBeTruthy();
    expect(container.querySelector("[data-progresso]")).toBeNull();
    expect(pe(container).at(-1)).toBe("Começar");
  });

  it("segue pelos cinco passos da trilha com as perguntas da referência", async () => {
    const { container } = render(<NotificarPage />);

    fireEvent.click(botao("Começar"));
    expect(linhaDoPasso(container)).toBe("Passo 1 de 5 · O que aconteceu");
    expect(titulo()).toBe("O que aconteceu?");
    expect(pe(container)).toEqual(["Voltar", "Continuar"]);
    await passarPelaTrilha();

    expect(linhaDoPasso(container)).toBe("Passo 2 de 5 · O relato");
    expect(titulo()).toBe("Conte com as suas palavras");
    fireEvent.change(screen.getByLabelText("Conte com as suas palavras"), { target: { value: "Dose dupla." } });
    semPacienteEnvolvido();
    fireEvent.click(botao("Continuar"));

    expect(linhaDoPasso(container)).toBe("Passo 3 de 5 · Onde e quando");
    expect(titulo()).toBe("Onde e quando?");
    await escolherSetor("Emergência");
    fireEvent.click(botao("Tarde"));
    fireEvent.click(botao("Continuar"));

    expect(linhaDoPasso(container)).toBe("Passo 4 de 5 · O paciente");
    expect(titulo()).toBe("O paciente foi atingido?");
    fireEvent.click(botao("Não chegou"));
    fireEvent.click(botao("Continuar"));

    expect(linhaDoPasso(container)).toBe("Passo 5 de 5 · Identificação");
    expect(titulo()).toBe("Quer se identificar?");
    expect(container.innerHTML).not.toMatch(/rounded-xl|bg-primary|text-slate-/);
  });

  it("no fim, mostra o protocolo e o código, o Caso grave quando o dano é grave, e Acompanhar a notificação", async () => {
    const { container } = render(<NotificarPage />);

    await ateOFim(container, { grave: true });

    expect(titulo()).toBe("Obrigado por notificar");
    expect([...container.querySelectorAll("[data-bloco-do-codigo] b")].map((b) => b.textContent)).toEqual([
      "NSP-2026-0233",
      "M2X-81T",
    ]);
    expect(screen.getByText("Caso grave")).toBeTruthy();
    expect(pe(container)).toEqual(["Notificar outro incidente", "Acompanhar a notificação"]);
    expect(screen.getByRole("link", { name: "Acompanhar a notificação" }).getAttribute("href")).toBe(
      "/acompanhar?protocolo=NSP-2026-0233",
    );
  });

  // Revisão do PR #2484: o input de arquivo fica escondido, então o acesso
  // precisa ser um botão que recebe foco, senão quem usa teclado não anexa.
  it("Anexar foto é um botão de verdade, que recebe foco e abre a escolha de arquivo", async () => {
    const { container } = render(<NotificarPage />);
    fireEvent.click(botao("Começar"));
    await passarPelaTrilha();

    const anexar = botao("Anexar foto");
    expect(anexar.tagName).toBe("BUTTON");
    anexar.focus();
    expect(document.activeElement).toBe(anexar);
    const entrada = container.querySelector<HTMLInputElement>("input[type=file]")!;
    const abrir = vi.spyOn(entrada, "click").mockImplementation(() => {});
    fireEvent.click(anexar);
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it("sem dano grave, não mostra o Caso grave", async () => {
    const { container } = render(<NotificarPage />);

    await ateOFim(container, { grave: false });

    expect(screen.queryByText("Caso grave")).toBeNull();
  });
});
