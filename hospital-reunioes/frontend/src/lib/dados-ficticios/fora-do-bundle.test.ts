import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import nextConfig from "../../../next.config";
import { CABECALHO_FICTICIO } from "./fetch";

/*
 * Critério da issue #2485: com NEXT_PUBLIC_DADOS_FICTICIOS ausente, o bundle de
 * produção não contém a camada. Três travas:
 *
 * 1. Nenhum arquivo fora da camada a importa no topo: só por `require` dentro
 *    de um ramo `process.env.NEXT_PUBLIC_DADOS_FICTICIOS === "1"`, que o build
 *    apaga quando a chave vale `0`.
 * 2. O next.config grava a chave como `0` quando ela não vem, senão o Next não
 *    substitui a variável e o ramo fica no bundle.
 * 3. O build da imagem (Dockerfile, rodado no CI) reprova se a marca da camada
 *    aparece no `.next`.
 */

const SRC = resolve(process.cwd(), "src");
const CAMADA = join("lib", "dados-ficticios");
const CHAVE = 'process.env.NEXT_PUBLIC_DADOS_FICTICIOS === "1"';

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.(ts|tsx)$/.test(nome) ? [caminho] : [];
  });
}

function dentroDaChave(no: ts.Node, fonte: ts.SourceFile): boolean {
  for (let pai = no.parent; pai; pai = pai.parent) {
    const condicao = ts.isIfStatement(pai) ? pai.expression : ts.isConditionalExpression(pai) ? pai.condition : null;
    if (condicao) {
      const texto = condicao.getText(fonte);
      // `A && B` também guarda, desde que a chave seja um dos lados do &&.
      if (texto.split("&&").some((parte) => parte.trim() === CHAVE)) return true;
    }
  }
  return false;
}

/** Os usos da camada fora dela que entrariam no bundle sem a chave. */
export function usosSemChave(caminho: string, codigo: string): string[] {
  const fonte = ts.createSourceFile(caminho, codigo, ts.ScriptTarget.Latest, true);
  const achados: string[] = [];
  const visitar = (no: ts.Node) => {
    const linha = () => `${caminho}:${fonte.getLineAndCharacterOfPosition(no.getStart()).line + 1}`;
    if (
      ts.isImportDeclaration(no) &&
      (no.moduleSpecifier as ts.StringLiteral).text.includes("dados-ficticios") &&
      !no.importClause?.isTypeOnly
    ) {
      achados.push(`${linha()} importa a camada no topo`);
    }
    if (ts.isCallExpression(no) && no.arguments[0] && ts.isStringLiteral(no.arguments[0])) {
      const ehRequire = ts.isIdentifier(no.expression) && no.expression.text === "require";
      const ehImport = no.expression.kind === ts.SyntaxKind.ImportKeyword;
      if ((ehRequire || ehImport) && no.arguments[0].text.includes("dados-ficticios") && !dentroDaChave(no, fonte)) {
        achados.push(`${linha()} carrega a camada fora do ramo da chave`);
      }
    }
    ts.forEachChild(no, visitar);
  };
  visitar(fonte);
  return achados;
}

describe("a camada de dados fictícios fica fora do bundle sem a chave", () => {
  it("nenhum arquivo fora da camada a carrega sem o ramo da chave", () => {
    const fora = arquivos(SRC).filter((a) => !relative(SRC, a).startsWith(CAMADA + sep));
    const achados = fora.flatMap((a) => usosSemChave(relative(SRC, a), readFileSync(a, "utf-8")));
    expect(achados).toEqual([]);
    // E a camada é mesmo carregada por esses ramos (o teste não passa no vazio).
    const quemCarrega = fora.filter((a) => readFileSync(a, "utf-8").includes('require("@/lib/dados-ficticios/'));
    expect(quemCarrega.map((a) => relative(SRC, a)).sort()).toEqual(
      ["app/layout.tsx", "instrumentation-client.ts", "instrumentation.ts", "lib/supabase/client.ts", "lib/supabase/server.ts"].map(
        (c) => c.split("/").join(sep)
      )
    );
  });

  it("o detector acusa import no topo e require fora da chave", () => {
    expect(usosSemChave("x.ts", 'import { VerComo } from "@/lib/dados-ficticios/VerComo";')).toHaveLength(1);
    expect(usosSemChave("x.ts", 'const c = require("@/lib/dados-ficticios/navegador");')).toHaveLength(1);
    expect(
      usosSemChave("x.ts", 'if (process.env.NEXT_PUBLIC_VISUAL_NOVO === "1") { require("@/lib/dados-ficticios/a"); }')
    ).toHaveLength(1);
    expect(
      usosSemChave("x.ts", `if (${CHAVE}) { require("@/lib/dados-ficticios/a"); }`)
    ).toEqual([]);
  });

  it("sem a variável, o next.config grava a chave como 0", () => {
    expect(process.env.NEXT_PUBLIC_DADOS_FICTICIOS).toBeUndefined();
    expect(nextConfig.env?.NEXT_PUBLIC_DADOS_FICTICIOS).toBe("0");
  });

  it("o build da imagem reprova se a marca da camada chega ao .next", () => {
    const dockerfile = readFileSync(resolve(process.cwd(), "Dockerfile"), "utf-8");
    const build = dockerfile.indexOf("RUN pnpm build");
    const trava = dockerfile.indexOf(`grep -rqF "${CABECALHO_FICTICIO}" .next`);
    expect(build).toBeGreaterThan(-1);
    expect(trava).toBeGreaterThan(build);
    // A marca vive só na camada: achá-la no .next é achar a camada.
    const comAMarca = arquivos(SRC).filter((a) => readFileSync(a, "utf-8").includes(CABECALHO_FICTICIO));
    expect(comAMarca.every((a) => relative(SRC, a).startsWith(CAMADA + sep))).toBe(true);
  });
});
