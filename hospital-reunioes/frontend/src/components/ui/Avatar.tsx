import type { CSSProperties } from "react";

/**
 * `linha`: 32 px, dentro da linha de lista. `perfil`: 44 px, ao lado de nome
 * e cargo (24 + 20 de entrelinha), como no menu.
 */
export type TamanhoDoAvatar = "linha" | "perfil";

const LADO: Record<TamanhoDoAvatar, string> = { linha: "32px", perfil: "44px" };
const TEXTO: Record<TamanhoDoAvatar, string> = { linha: "var(--texto-rotulo)", perfil: "var(--texto-botao)" };

/** Quantas pessoas o grupo mostra antes de resumir o resto em "+N". */
const MAXIMO_NO_GRUPO = 3;

/** A primeira letra do primeiro e do último nome: "Maria da Silva Pereira" vira "MP". */
function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (primeira + ultima).toLocaleUpperCase("pt-BR");
}

/**
 * Redondo e neutro: é o único elemento redondo do app, e todas as pessoas têm
 * a mesma cor, para o avatar não disputar com a ação (`PLATAFORMA.md` 2.5).
 */
function estiloDoCirculo(tamanho: TamanhoDoAvatar): CSSProperties {
  return {
    width: LADO[tamanho],
    height: LADO[tamanho],
    borderRadius: "50%",
    background: "var(--cor-avatar-fundo)",
    color: "var(--cor-avatar-texto)",
    font: TEXTO[tamanho],
  };
}

const CIRCULO = "inline-flex shrink-0 items-center justify-center select-none";

interface AvatarProps {
  /** O nome da pessoa: vira as iniciais e o nome lido pelo leitor de tela. */
  nome: string;
  tamanho?: TamanhoDoAvatar;
}

/** O avatar do design system (issue #2393, `PLATAFORMA.md` 4.16). */
export function Avatar({ nome, tamanho = "linha" }: AvatarProps) {
  return (
    <span role="img" aria-label={nome.trim() || "Pessoa"} className={CIRCULO} style={estiloDoCirculo(tamanho)}>
      {iniciais(nome)}
    </span>
  );
}

interface GrupoDeAvataresProps {
  nomes: readonly string[];
  tamanho?: TamanhoDoAvatar;
}

/**
 * Grupo de até 3 avatares, encostados; o resto vira "+N" no mesmo círculo.
 * O contorno na cor da superfície separa um círculo do outro.
 */
export function GrupoDeAvatares({ nomes, tamanho = "linha" }: GrupoDeAvataresProps) {
  const visiveis = nomes.slice(0, MAXIMO_NO_GRUPO);
  const resto = nomes.length - visiveis.length;
  const separador: CSSProperties = { boxShadow: "0 0 0 2px var(--cor-superficie)" };

  return (
    <span className="inline-flex items-center">
      {visiveis.map((nome, indice) => (
        <span key={`${nome}-${indice}`} className="inline-flex rounded-[50%]" style={{ ...separador, marginLeft: indice === 0 ? 0 : "calc(-1 * var(--espaco-2))" }}>
          <Avatar nome={nome} tamanho={tamanho} />
        </span>
      ))}
      {resto > 0 && (
        <span
          role="img"
          aria-label={`Mais ${resto} ${resto === 1 ? "pessoa" : "pessoas"}`}
          className={CIRCULO}
          style={{ ...estiloDoCirculo(tamanho), ...separador, marginLeft: "calc(-1 * var(--espaco-2))" }}
        >
          +{resto}
        </span>
      )}
    </span>
  );
}
