/** Data, hora e duração de uma gravação nas filas do Fireflies (issue #2608). */
export interface GravacaoNaFila {
  id: string | number;
  data: string | null;
  hora: string | null;
  duracao_minutos: number | null;
}

export function quandoFoiGravada(item: GravacaoNaFila): string {
  const [ano, mes, dia] = (item.data ?? "").split("-");
  const data = ano && mes && dia ? `${dia}/${mes}/${ano}` : "Data desconhecida";
  const hora = item.hora ? `, ${item.hora.slice(0, 5)}` : "";
  const duracao = item.duracao_minutos != null ? `, ${Math.round(item.duracao_minutos)} min` : "";
  return `${data}${hora}${duracao}`;
}
