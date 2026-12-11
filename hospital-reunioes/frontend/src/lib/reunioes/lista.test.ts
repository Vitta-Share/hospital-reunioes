/**
 * A lista de Reuniões do visual novo (issue #2413, PRD #2342): o verbo de cada
 * linha pelo estado da Ata e pelo papel de quem vê, os três grupos, os números
 * da faixa, a frase e os filtros. Tudo pelo dado do servidor, sem deduzir cor.
 */
import { describe, expect, it } from "vitest";

import type { EventoCalendario } from "./calendario";
import {
  caixaDeData,
  contextoDaLinha,
  fraseDasReunioes,
  gruposDasReunioes,
  naBusca,
  noEstado,
  noPapel,
  numerosDasReunioes,
  verboDaReuniao,
  type QuemVe,
} from "./lista";

const HOJE = "2026-11-29";
const EU: QuemVe = { id: "P_EU", secretaria: false, hoje: HOJE };
const SECRETARIA: QuemVe = { id: "P_SEC", secretaria: true, hoje: HOJE };

function reuniao(id: string, campos: Partial<EventoCalendario> = {}): EventoCalendario {
  return {
    id_reuniao: id,
    data: "2026-12-05",
    hora_inicio: "15:00:00",
    tipo: "Gerencial",
    titulo: `Reunião ${id}`,
    objetivo: null,
    status_ata: "PROGRAMADA",
    facilitador_id: "P_OUTRA",
    participantes: [
      { id: "P_EU", nome: "Marcos Teixeira", cargo: "Tecnologia" },
      { id: "P_OUTRA", nome: "Fernanda Lima", cargo: "CCIH" },
    ],
    falta_minha_assinatura: false,
    ...campos,
  };
}

describe("o verbo de cada linha", () => {
  it("pede a assinatura só quando o servidor diz que falta a minha", () => {
    const emAssinatura = { status_ata: "AGUARDANDO_ASSINATURA", data: "2026-11-13" };
    expect(verboDaReuniao(reuniao("A", { ...emAssinatura, falta_minha_assinatura: true }), EU)).toEqual({
      chave: "assinar",
      rotulo: "Assinar a Ata",
      href: "/reunioes/A",
    });
    expect(verboDaReuniao(reuniao("B", { ...emAssinatura, falta_minha_assinatura: false }), EU).rotulo).toBe("Abrir");
  });

  it("dá a quem conduz Casar os nomes, Validar a Ata e Começar a Ata na programada de hoje", () => {
    const conduzo = { facilitador_id: "P_EU", data: "2026-11-27" };
    expect(verboDaReuniao(reuniao("N", { ...conduzo, status_ata: "AGUARDANDO_RESOLUCAO" }), EU).rotulo).toBe(
      "Casar os nomes",
    );
    expect(verboDaReuniao(reuniao("V", { ...conduzo, status_ata: "AGUARDANDO_VALIDACAO" }), EU).rotulo).toBe(
      "Validar a Ata",
    );
    expect(verboDaReuniao(reuniao("H", { facilitador_id: "P_EU", data: HOJE }), EU)).toEqual({
      chave: "comecar",
      rotulo: "Começar a Ata",
      href: "/reunioes/H/ata-guiada",
    });
    // A programada de outro dia, ou de hoje que outra pessoa conduz, só abre.
    expect(verboDaReuniao(reuniao("F", { facilitador_id: "P_EU" }), EU).rotulo).toBe("Abrir");
    expect(verboDaReuniao(reuniao("O", { data: HOJE }), EU).rotulo).toBe("Abrir");
    // A validação de outra pessoa não é minha.
    expect(verboDaReuniao(reuniao("X", { status_ata: "AGUARDANDO_VALIDACAO" }), EU).rotulo).toBe("Abrir");
  });

  it("para a Secretária, Editar na programada e Abrir nas outras", () => {
    expect(verboDaReuniao(reuniao("P"), SECRETARIA)).toEqual({
      chave: "editar",
      rotulo: "Editar",
      href: "/secretaria/nova?edit=P",
    });
    expect(verboDaReuniao(reuniao("S", { status_ata: "ASSINADA" }), SECRETARIA).rotulo).toBe("Abrir");
  });
});

describe("os três grupos", () => {
  const EVENTOS = [
    reuniao("PASSOU", { data: "2026-11-22", status_ata: "ASSINADA" }),
    reuniao("APROVADA", { data: "2026-11-27", status_ata: "APROVADA" }),
    reuniao("ASSINAR", { data: "2026-11-25", status_ata: "AGUARDANDO_ASSINATURA", falta_minha_assinatura: true }),
    reuniao("ASSINAR_ANTES", {
      data: "2026-11-13",
      status_ata: "AGUARDANDO_ASSINATURA",
      falta_minha_assinatura: true,
    }),
    reuniao("COMECAR", { data: HOJE, facilitador_id: "P_EU" }),
    reuniao("DEPOIS", { data: "2026-12-12" }),
    reuniao("AMANHA", { data: "2026-11-30" }),
  ];

  it("cada Reunião cai em um grupo, com a etapa de cada um e a ordem da referência", () => {
    const grupos = gruposDasReunioes(EVENTOS, EU);

    expect(grupos.map((g) => [g.chave, g.titulo, g.etapa, g.eventos.map((e) => e.id_reuniao)])).toEqual([
      ["precisam", "Precisam de você", "aguarda-comecar", ["ASSINAR_ANTES", "ASSINAR", "COMECAR"]],
      ["proximas", "Próximas", "em-andamento", ["AMANHA", "DEPOIS"]],
      ["aconteceram", "Já aconteceram", "encerrado", ["APROVADA", "PASSOU"]],
    ]);
  });

  it("para a Secretária, a programada que ela edita pede ação e vai para Precisam de você", () => {
    const grupos = gruposDasReunioes([reuniao("EDITAR"), reuniao("ASSINADA", { status_ata: "ASSINADA" })], SECRETARIA);

    expect(grupos.map((g) => [g.chave, g.eventos.map((e) => e.id_reuniao)])).toEqual([
      ["precisam", ["EDITAR"]],
      ["proximas", []],
      ["aconteceram", ["ASSINADA"]],
    ]);
  });

  it("grupo vazio continua na lista, com a mensagem dele", () => {
    const grupos = gruposDasReunioes([], EU);

    expect(grupos.map((g) => g.vazio)).toEqual([
      "Nenhuma Reunião espera por você.",
      "Nenhuma Reunião marcada para os próximos dias.",
      "Nenhuma Reunião aconteceu nos últimos 90 dias.",
    ]);
  });
});

describe("a faixa", () => {
  const EVENTOS = [
    reuniao("A", { data: "2026-11-13", status_ata: "AGUARDANDO_ASSINATURA", falta_minha_assinatura: true }),
    reuniao("N", { data: "2026-11-27", status_ata: "AGUARDANDO_RESOLUCAO", facilitador_id: "P_EU" }),
    reuniao("V", { data: "2026-11-28", status_ata: "AGUARDANDO_VALIDACAO", facilitador_id: "P_EU" }),
    reuniao("H", { data: HOJE, hora_inicio: "14:00:00", facilitador_id: "P_EU" }),
    reuniao("D1", { data: "2026-11-30" }),
    reuniao("D5", { data: "2026-12-05" }),
    reuniao("D13", { data: "2026-12-12" }),
  ];

  it("conta quem precisa de mim, hoje, os próximos 7 dias e as Atas paradas", () => {
    expect(numerosDasReunioes(EVENTOS, EU)).toEqual({ precisam: 4, hoje: 1, proximos7: 3, paradas: 2 });
  });

  it("diz quantas esperam por mim e a hora da de hoje", () => {
    expect(fraseDasReunioes(EVENTOS, EU)).toBe("Quatro Reuniões esperam uma ação sua. Hoje tem uma, às 14:00.");
    expect(fraseDasReunioes([reuniao("D1", { data: "2026-11-30" })], EU)).toBe(
      "Nenhuma Reunião espera por você agora.",
    );
    expect(fraseDasReunioes([EVENTOS[0]], EU)).toBe("Uma Reunião espera uma ação sua.");
  });
});

describe("a linha", () => {
  it("a caixa de data diz o dia e o mês, ou hoje", () => {
    expect(caixaDeData("2026-11-13", HOJE)).toEqual({ dia: "13", mes: "nov", hoje: false });
    expect(caixaDeData("2026-12-01", HOJE)).toEqual({ dia: "1", mes: "dez", hoje: false });
    expect(caixaDeData(HOJE, HOJE)).toEqual({ dia: "29", mes: "nov", hoje: true });
  });

  it("a legenda diz a hora, quem conduz e quantos Participantes", () => {
    expect(contextoDaLinha(reuniao("A"), "P_EU")).toBe("15:00 · Conduz: Fernanda Lima · 2 Participantes");
    expect(contextoDaLinha(reuniao("B", { facilitador_id: "P_EU" }), "P_EU")).toBe(
      "15:00 · Você conduz · 2 Participantes",
    );
    // Quem conduz fora da lista: o nome vem do servidor.
    expect(
      contextoDaLinha(reuniao("C", { facilitador_id: "P_FORA", facilitador_nome: "Juliana Prado" }), "P_EU"),
    ).toBe("15:00 · Conduz: Juliana Prado · 2 Participantes");
  });
});

describe("os filtros e a busca", () => {
  it("o Estado junta os estados da Ata em quatro escolhas, e nenhuma escolha deixa todas", () => {
    expect(noEstado(reuniao("P"), ["programadas"])).toBe(true);
    expect(noEstado(reuniao("V", { status_ata: "AGUARDANDO_VALIDACAO" }), ["em-andamento"])).toBe(true);
    expect(noEstado(reuniao("A", { status_ata: "APROVADA" }), ["fechadas"])).toBe(true);
    expect(noEstado(reuniao("E", { status_ata: "ERRO" }), ["desmarcadas-ou-erro"])).toBe(true);
    expect(noEstado(reuniao("E", { status_ata: "ERRO" }), ["programadas", "fechadas"])).toBe(false);
    expect(noEstado(reuniao("E", { status_ata: "ERRO" }), [])).toBe(true);
  });

  it("o Papel separa as que eu conduzo das que eu participo", () => {
    const conduzo = reuniao("C", { facilitador_id: "P_EU" });
    const participo = reuniao("P");
    expect([conduzo, participo].filter((r) => noPapel(r, "conduzo", "P_EU")).map((r) => r.id_reuniao)).toEqual([
      "C",
    ]);
    expect([conduzo, participo].filter((r) => noPapel(r, "participo", "P_EU")).map((r) => r.id_reuniao)).toEqual([
      "P",
    ]);
    expect([conduzo, participo].filter((r) => noPapel(r, "todos", "P_EU"))).toHaveLength(2);
  });

  it("a busca vale por título, objetivo e Participante, sem acento nem caixa", () => {
    const r = reuniao("B", { titulo: "Comissão de Farmácia", objetivo: "Padronizar antibióticos" });
    expect(naBusca(r, "farmacia")).toBe(true);
    expect(naBusca(r, "ANTIBIOTICOS")).toBe(true);
    expect(naBusca(r, "fernanda")).toBe(true);
    expect(naBusca(r, "hotelaria")).toBe(false);
    expect(naBusca(r, "  ")).toBe(true);
  });
});
