/**
 * @vitest-environment jsdom
 */

/**
 * A Pendência do Início abre em pop-up na própria tela.
 *
 * Antes, o botão da Pendência levava ao quadro de pendências já destacada, e
 * só lá o detalhe abria. Agora o clique abre o mesmo detalhe do quadro por
 * cima do Início, sem trocar de tela; fechar devolve a pessoa ao Início com a
 * Minha Fila pedida de novo. Os outros itens seguem para a tela dona deles, e
 * o endereço do quadro com o destaque continua no botão (a notificação usa o
 * mesmo caminho, e abrir em outra aba ainda leva ao quadro).
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";

import { MinhaFila, type InicioDaPessoa, type ItemDoInicio } from "./MinhaFila";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "token-de-teste" } } }),
    },
  }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function item(campos: Partial<ItemDoInicio>): ItemDoInicio {
  return {
    tipo: "pendencia",
    id: "A001",
    titulo: "Treinar a equipe da noite",
    origem: "Reunião de Atendimento, de 28/10/2026.",
    prazo: "2026-11-09",
    chegou_em: "2026-10-28",
    area: "Reuniões",
    acao: "Abrir a Pendência",
    destino: "/pendencias/kanban?highlight=A001",
    acao_de_um_clique: null,
    grupo: "passou_do_prazo",
    dias_de_atraso: 9,
    ...campos,
  };
}

const LEMBRETE = item({
  tipo: "lembrete_da_agenda",
  id: "A020",
  titulo: "Agenda regulatória: relatório trimestral",
  origem: "Lembrete da Agenda regulatória do Núcleo.",
  area: "Segurança do Paciente",
  acao: "Abrir na agenda",
  destino: "/seguranca-do-paciente/agenda",
  dias_de_atraso: 1,
});

function inicio(itens: ItemDoInicio[]): InicioDaPessoa {
  return {
    hoje: "2026-11-18",
    frase: { titulo: "Aurora, um prazo seu venceu.", apoio: "Espera há 9 dias." },
    contadores: { passou_do_prazo: itens.length, ate_48_horas: 0, proximos_7_dias: 0 },
    itens,
    avisos: [],
    trilho: [],
    filas_do_papel: [],
  };
}

const PENDENCIA_A001 = {
  id_acao: "A001",
  descricao_acao: "Treinar a equipe da noite no protocolo novo",
  responsavel_id: "P_1",
  responsavel_nome: "Aurora Lima",
  status: "ATRASADO",
  prazo: "2026-11-09",
};

function resposta(corpo: unknown, ok = true): Response {
  return { ok, status: ok ? 200 : 404, json: async () => corpo } as unknown as Response;
}

/** O servidor de mentira: o Início muda de uma chamada para a outra, como o
 * de verdade depois que a Pendência é concluída no pop-up. */
let iniciosEmOrdem: InicioDaPessoa[];
let chamadas: string[];

beforeEach(() => {
  chamadas = [];
  iniciosEmOrdem = [inicio([item({}), LEMBRETE])];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      chamadas.push(url);
      if (url === "/api/inicio") return resposta(iniciosEmOrdem.length > 1 ? iniciosEmOrdem.shift() : iniciosEmOrdem[0]);
      if (url === "/api/pendencias/A001") return resposta(PENDENCIA_A001);
      if (url === "/api/pendencias/A001/historico") return resposta({ eventos: [], acoes_permitidas: ["concluir"] });
      return resposta([]);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function montar() {
  return render(
    <ToastProvider>
      <MinhaFila />
    </ToastProvider>,
  );
}

describe("a Pendência do Início abre em pop-up na própria tela", () => {
  it("clicar no botão da Pendência abre o detalhe por cima do Início, sem ir ao quadro", async () => {
    montar();
    const botao = await screen.findByRole("link", { name: "Abrir a Pendência: Treinar a equipe da noite" });

    const seguiuOLink = fireEvent.click(botao);

    expect(seguiuOLink).toBe(false);
    expect(await screen.findByText("Treinar a equipe da noite no protocolo novo")).toBeTruthy();
    expect(screen.getByText("Aurora, um prazo seu venceu.")).toBeTruthy();
  });
});
