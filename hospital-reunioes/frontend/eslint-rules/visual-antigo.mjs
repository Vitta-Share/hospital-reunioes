// Trava do visual antigo (ADR 0118, issue #2399).
//
// O design system do hospital (docs/design-system/PLATAFORMA.md, lista de
// revisao 1 a 3) tirou do app a cor escrita direto no componente, o negrito e
// a ponta totalmente redonda. A regra `hospital/sem-visual-antigo` barra os tres
// no codigo novo:
//
// * hex na classe: qualquer hex dentro do `className` (string ou template
//   literal, inclusive dentro de `cn(...)`), e o valor arbitrario do Tailwind
//   com hex (`bg-[#1E4694]`) em qualquer string, que e onde mora a classe
//   montada fora do JSX. Hex fora da classe (o `fill` do SVG do fluxograma)
//   passa: nao e classe. O hex pode vir seguido de `_`, que e o espaco do
//   valor arbitrario (`bg-[linear-gradient(90deg,#1E4694_0%,...)]`).
// * `font-medium`, `font-semibold`, `font-bold` e `rounded-full` em qualquer
//   string. Os arquivos que ja tinham essas classes quando a regra nasceu ficam
//   na lista eslint-rules/visual_antigo_excecoes.json, que so encolhe.

import { relative, sep } from "node:path";

const HEX = "#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9A-Za-z])";
const RE_HEX_NA_CLASSE = new RegExp(HEX);
const RE_HEX_ARBITRARIO = new RegExp(String.raw`\[[^\]\s]*` + HEX);

const RE_CLASSE_ANTIGA = /(?<![\w-])(font-(?:medium|semibold|bold)|rounded-full)(?![\w-])/g;

// As classes de peso e de ponta redonda que aparecem no texto, sem repetir.
export function classesDoVisualAntigo(texto) {
  return [...new Set([...texto.matchAll(RE_CLASSE_ANTIGA)].map((m) => m[1]))];
}

const MSG_HEX =
  "Cor escrita direto na classe (ADR 0118): use o token do design system (bg-*, text-*, border-* do tokens.css).";

function dentroDoClassName(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === "JSXAttribute") return p.name?.name === "className";
  }
  return false;
}

const semVisualAntigo = {
  meta: {
    type: "problem",
    schema: [
      {
        type: "object",
        properties: { excecoes: { type: "object" } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const arquivo = relative(context.cwd, context.filename).split(sep).join("/");
    const jaNoAr = new Set(context.options[0]?.excecoes?.[arquivo] ?? []);
    const checar = (node, texto) => {
      for (const classe of classesDoVisualAntigo(texto)) {
        if (jaNoAr.has(classe)) continue;
        context.report({
          node,
          message:
            `Classe do visual antigo "${classe}" (ADR 0118): o design system nao tem negrito ` +
            "(a hierarquia vem da caixa alta, do tamanho e da cor) nem ponta totalmente redonda " +
            "(raio de 12, 8 ou 4 px conforme a altura).",
        });
      }
      const re = dentroDoClassName(node) ? RE_HEX_NA_CLASSE : RE_HEX_ARBITRARIO;
      if (re.test(texto)) {
        context.report({ node, message: MSG_HEX });
      }
    };
    return {
      Literal(node) {
        if (typeof node.value === "string") checar(node, node.value);
      },
      TemplateElement(node) {
        checar(node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};

export { semVisualAntigo };
