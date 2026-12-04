import type { CSSProperties, ReactNode } from "react";

export interface ItemDaFicha {
  rotulo: string;
  valor: ReactNode;
}

/**
 * A ficha do caso (issue #2408, `.ficha` do site de referência): uma grade de
 * caixas cinza com o rótulo em caixa alta e o valor embaixo, três por linha no
 * computador e uma no celular.
 */
export function Ficha({ itens }: { itens: readonly ItemDaFicha[] }) {
  return (
    <dl data-ficha="" className="m-0 grid grid-cols-1 gap-(--espaco-3) md:grid-cols-3">
      {itens.map((item) => (
        <div key={item.rotulo} className="min-w-0" style={CAIXA}>
          <dt style={ROTULO}>{item.rotulo}</dt>
          <dd style={VALOR}>{item.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

const CAIXA: CSSProperties = {
  padding: "var(--espaco-4)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie-rebaixada)",
};

const ROTULO: CSSProperties = {
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-secundario)",
};

const VALOR: CSSProperties = {
  margin: "var(--espaco-1) 0 0",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto)",
  overflowWrap: "anywhere",
};
