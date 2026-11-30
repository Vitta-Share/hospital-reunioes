// O <select> nativo fica barrado no lint (ADR 0012, issue #2355).
//
// Roda a configuracao de verdade do `eslint.config.mjs`: a regra so vale se
// estiver la, e o teste cai se alguem tirar.
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const raiz = fileURLToPath(new URL("..", import.meta.url));

async function lintar(codigo) {
  const eslint = new ESLint({ cwd: raiz });
  const [resultado] = await eslint.lintText(codigo, { filePath: `${raiz}/src/tela-do-teste.tsx` });
  return resultado.messages;
}

describe("regra do select nativo", () => {
  it("falha num <select> nativo, citando a ADR 0012", async () => {
    const mensagens = await lintar(
      'export function Tela() {\n  return (\n    <select value="a" onChange={() => {}}>\n      <option value="a">A</option>\n    </select>\n  );\n}\n',
    );
    const doSelect = mensagens.filter((m) => m.ruleId === "no-restricted-syntax");
    expect(doSelect).toHaveLength(1);
    expect(doSelect[0].severity).toBe(2);
    expect(doSelect[0].message).toContain("ADR 0012");
    expect(doSelect[0].line).toBe(3);
  }, 60_000);

  it("deixa passar o Select do design system", async () => {
    const mensagens = await lintar(
      'import { Select } from "@/components/ui/Select";\nexport function Tela() {\n  return <Select value="" options={[]} onChange={() => {}} />;\n}\n',
    );
    expect(mensagens.filter((m) => m.ruleId === "no-restricted-syntax")).toEqual([]);
  }, 60_000);
});
