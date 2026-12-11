/** A data de `n` dias a partir de hoje, em `AAAA-MM-DD` (negativo é passado). */
export function dia(n: number): string {
  return momento(n).slice(0, 10);
}

/** O instante de `n` dias a partir de agora, em ISO. */
export function momento(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toISOString();
}
