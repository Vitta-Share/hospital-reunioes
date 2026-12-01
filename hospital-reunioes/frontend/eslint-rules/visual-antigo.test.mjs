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

  it("trava hex em className com template literal", () => {
    const codigo = "const el = <p className={`p-2 ${x} text-[#fff]`}>x</p>;";
    expect(regras(lintar(codigo))).toEqual(["hospital/sem-visual-antigo"]);
  });

  it("trava hex dentro do cn(...) do className", () => {
    const codigo = 'const el = <p className={cn("p-2", ok && "border-[#C25200]")}>x</p>;';
    expect(regras(lintar(codigo))).toEqual(["hospital/sem-visual-antigo"]);
  });

  it("trava valor arbitrario com hex na classe montada fora do JSX", () => {
    expect(regras(lintar('const cls = { ok: "p-2 bg-[#1E4694]/50" };'))).toEqual([
      "hospital/sem-visual-antigo",
    ]);
    expect(regras(lintar("const cls = `p-2 shadow-[0_0_0_2px_#123456]`;"))).toEqual([
      "hospital/sem-visual-antigo",
    ]);
  });

  it("hex fora da classe passa (fill do SVG, style, ancora)", () => {
    const codigo = [
      'const svg = `<rect fill="#FFFFFF" stroke="#E2E8F0"/>`;',
      'const COR = "#64748B";',
      'const el = <p style={{ color: "#fff" }} className="p-2 url-[#ponta]">x</p>;',
    ].join("\n");
    expect(lintar(codigo)).toEqual([]);
  });

  it("a mensagem manda usar o token", () => {
    const [erro] = lintar('const el = <p className="bg-[#1E4694]">x</p>;');
    expect(erro.message).toContain("token");
  });
});
