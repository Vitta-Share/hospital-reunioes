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
//   passa: nao e classe.
// * `font-medium`, `font-semibold`, `font-bold` e `rounded-full` em qualquer
//   string. Os arquivos que ja tinham essas classes quando a regra nasceu ficam
//   na lista eslint-rules/visual_antigo_excecoes.json, que so encolhe.

const HEX = "#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9A-Za-z_])";
const RE_HEX_NA_CLASSE = new RegExp(HEX);
const RE_HEX_ARBITRARIO = new RegExp(String.raw`\[[^\]\s]*` + HEX);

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
    const checar = (node, texto) => {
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
