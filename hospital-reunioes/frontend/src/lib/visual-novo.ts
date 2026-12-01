/**
 * A chave do visual novo por ambiente (issue #2382, ADR 0118 decisão 10).
 *
 * `NEXT_PUBLIC_VISUAL_NOVO` é variável de build: o Next grava o valor no
 * bundle, então a leitura precisa ser literal (`process.env.NEXT_PUBLIC_...`).
 * Só `1` liga; sem a variável, com `0` ou com qualquer outro valor, o app
 * continua com o visual de sempre. Produção fica em `0` até a conferência do
 * Lucas; o `docker-compose.yml` local liga.
 */

/** O valor do atributo `data-visual` do `<html>` com o visual novo ligado. */
export const VISUAL_DO_HOSPITAL = "hsm";

/** Se o visual novo está ligado neste build. */
export function visualNovoLigado(): boolean {
  return process.env.NEXT_PUBLIC_VISUAL_NOVO === "1";
}
