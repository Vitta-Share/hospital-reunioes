import { visualNovoLigado } from "@/lib/visual-novo";

/**
 * Se o visual novo está ligado (issue #2382, ADR 0118 decisão 10).
 *
 * É o único ponto onde um componente pergunta pela chave para mudar de
 * estrutura; cor e espaçamento não passam por aqui, vêm dos tokens sob o
 * `data-visual="hsm"` do `<html>`. A chave é de build, igual no servidor e no
 * navegador, então o hook não tem estado nem efeito e não troca de valor
 * depois de montar.
 */
export function useVisualNovo(): boolean {
  return visualNovoLigado();
}
