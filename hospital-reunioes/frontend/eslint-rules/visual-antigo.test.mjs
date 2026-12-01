// Testes da regra `hospital/sem-visual-antigo` (ADR 0118, issue #2399).
//
// A regra barra o visual antigo no codigo novo: cor escrita direto em hex na
// classe e as classes de peso e de ponta totalmente redonda, que o design
// system aboliu (PLATAFORMA.md, lista de revisao 1 a 3).
import { readFileSync } from "node:fs";
import { Linter } from "eslint";
import { describe, expect, it } from "vitest";
import { pluginHospital } from "./tells.mjs";
import { classesDoVisualAntigo } from "./visual-antigo.mjs";

const { arquivos: EXCECOES } = JSON.parse(
  readFileSync(new URL("./visual_antigo_excecoes.json", import.meta.url), "utf8"),
);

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

  it("trava hex seguido de _ (o espaco do valor arbitrario: gradiente e sombra do Figma)", () => {
    const gradiente = 'const el = <p className="bg-[linear-gradient(90deg,#1E4694_0%,#0F2A5C_100%)]">x</p>;';
    expect(regras(lintar(gradiente))).toEqual(["hospital/sem-visual-antigo"]);
    expect(regras(lintar('const cls = "p-2 shadow-[#00000040_0px_2px_4px]";'))).toEqual([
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

describe("peso e ponta totalmente redonda", () => {
  it.each(["font-medium", "font-semibold", "font-bold", "rounded-full", "md:font-bold", "hover:rounded-full"])(
    "trava %s fora da lista de excecoes",
    (classe) => {
      const erros = lintar(`const el = <p className="p-2 ${classe}">x</p>;`);
      expect(regras(erros)).toEqual(["hospital/sem-visual-antigo"]);
    },
  );

  it("trava tambem em template literal e em classe montada fora do JSX", () => {
    expect(regras(lintar("const c = `p-2 ${x} font-semibold`;"))).toEqual([
      "hospital/sem-visual-antigo",
    ]);
    expect(regras(lintar('const c = { ok: "rounded-full p-2" };'))).toEqual([
      "hospital/sem-visual-antigo",
    ]);
  });

  it("classe parecida passa (font-normal, rounded-xl, font-boldness, font-weight do SVG)", () => {
    const codigo = [
      'const a = "font-normal rounded-xl rounded-full-x font-boldness";',
      'const b = `<text font-weight="700">x</text>`;',
    ].join("\n");
    expect(lintar(codigo)).toEqual([]);
  });

  it("classe da lista de excecoes passa no arquivo listado, outra classe trava", () => {
    const excecoes = { "src/tela.jsx": ["font-semibold"] };
    expect(lintar('const c = "font-semibold";', { excecoes })).toEqual([]);
    expect(regras(lintar('const c = "rounded-full";', { excecoes }))).toEqual([
      "hospital/sem-visual-antigo",
    ]);
    expect(
      regras(lintar('const c = "font-semibold";', { excecoes, arquivo: "src/outra.jsx" })),
    ).toEqual(["hospital/sem-visual-antigo"]);
  });

  it("a mensagem cita a classe", () => {
    const [erro] = lintar('const c = "p-2 font-bold";');
    expect(erro.message).toContain('"font-bold"');
  });
});

describe("lista de excecoes do front", () => {
  it("cada classe listada ainda esta no arquivo dela (a lista so encolhe)", () => {
    for (const [arquivo, classes] of Object.entries(EXCECOES)) {
      const fonte = readFileSync(new URL(`../${arquivo}`, import.meta.url), "utf8");
      const achadas = classesDoVisualAntigo(fonte);
      for (const classe of classes) {
        expect(achadas, `${arquivo}: "${classe}" ja saiu, tire da lista`).toContain(classe);
      }
    }
  });

  it("a lista nao cresce alem do que estava no ar quando a regra nasceu", () => {
    // 262 arquivos e 592 pares arquivo e classe em 01/12/2026 (issue #2399).
    // Quem tira linha da lista pode baixar estes numeros; subir, nunca.
    expect(Object.keys(EXCECOES).length).toBeLessThanOrEqual(262);
    expect(Object.values(EXCECOES).flat().length).toBeLessThanOrEqual(592);
  });
});
