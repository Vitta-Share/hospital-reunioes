/**
 * O papel de cada evento no Calendário do visual novo (issue #2413): a Ata
 * legada importada (MIGRADA, migration 016) já fechou, como no backend
 * (`FECHADAS` de `agenda_das_reunioes.py`), e não vira "Ata parada".
 */
import { describe, expect, it } from "vitest";

import { ataFechada, papelDoEvento } from "./calendario";

const HOJE = "2026-11-29";

describe("a Ata fechada no Calendário", () => {
  it("trata a MIGRADA como fechada, igual ao backend", () => {
    for (const status of ["ASSINADA", "APROVADA", "CANCELADA", "NAO_INSTALADA", "MIGRADA"]) {
      expect(ataFechada({ status_ata: status })).toBe(true);
    }
    expect(ataFechada({ status_ata: "AGUARDANDO_ASSINATURA" })).toBe(false);
  });

  it("a MIGRADA de um dia que passou já aconteceu, não é Ata parada", () => {
    const passado = { data: "2026-11-20", facilitador_id: "P_EU" };
    expect(papelDoEvento({ ...passado, status_ata: "MIGRADA" }, "P_EU", HOJE)).toBe("encerrada");
    expect(papelDoEvento({ ...passado, status_ata: "PROCESSANDO" }, "P_EU", HOJE)).toBe("precisa");
  });
});
