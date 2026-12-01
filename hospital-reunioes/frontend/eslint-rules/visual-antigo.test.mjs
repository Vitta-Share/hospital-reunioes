// Testes da regra `hospital/sem-visual-antigo` (ADR 0118, issue #2399).
//
// A regra barra o visual antigo no codigo novo: cor escrita direto em hex na
// classe e as classes de peso e de ponta totalmente redonda, que o design
// system aboliu (PLATAFORMA.md, lista de revisao 1 a 3).
import { Linter } from "eslint";
import { describe, expect, it } from "vitest";
import { pluginHospital } from "./tells.mjs";

function lintar(codigo, { arquivo = "src/tela.jsx", excecoes } = {}) {
  const linter = new Linter({ configType: "flat" });
  return linter.verify(
    codigo,
    [
      {
        files: ["**/*.jsx"],
        plugins: { hospital: pluginHospital },
        languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
        rules: {
          "hospital/sem-visual-antigo": excecoes ? ["error", { excecoes }] : "error",
        },
      },
    ],
    { filename: `${process.cwd()}/${arquivo}` },
  );
}

const regras = (erros) => erros.map((e) => e.ruleId);

describe("hex na classe", () => {
  it("trava hex em className literal", () => {
    expect(regras(lintar('const el = <p className="bg-[#1E4694] p-2">x</p>;'))).toEqual([
      "hospital/sem-visual-antigo",
    ]);
  });
});
