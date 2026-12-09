/**
 * O item Setor das pessoas no menu (issue #2612): só para quem é do DP/RH,
 * como o servidor diz no `/me`.
 */

import { describe, expect, it } from "vitest";

import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";
import { folhas, itensDoMenu } from "./itensDoMenu";

const PESSOA: CurrentParticipante = {
  id: "P1",
  nome_completo: "Ana Lima",
  email: "ana@hsm.com",
  access_profile: "regular",
};

function hrefs(participante: CurrentParticipante) {
  return itensDoMenu(participante).flatMap((item) => folhas(item, 0).map((f) => f.item.href));
}

describe("o menu do DP/RH", () => {
  it("quem preenche os Setores vê o item", () => {
    expect(hrefs({ ...PESSOA, preenche_setores: true })).toContain("/cadastro/setores");
  });

  it("quem não preenche não vê", () => {
    expect(hrefs(PESSOA)).not.toContain("/cadastro/setores");
  });

  it("a secretária do DP/RH também vê", () => {
    expect(hrefs({ ...PESSOA, access_profile: "secretaria", preenche_setores: true })).toContain(
      "/cadastro/setores",
    );
  });
});
