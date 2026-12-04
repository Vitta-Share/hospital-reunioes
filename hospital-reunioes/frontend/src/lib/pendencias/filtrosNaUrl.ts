/**
 * Filtros da tela de Pendências que moram na URL (issue #2331).
 *
 * A Lista e o Kanban leem os mesmos nomes da URL. Para trocar de uma tela para
 * a outra sem perder nada, o destino leva o que a tela tem agora por cima do
 * que veio na URL: a tela que não usa um filtro (o Kanban não tem Status nem
 * Críticas) passa adiante o valor da URL como chegou. Chave fora desta lista
 * (o `highlight` da notificação) não viaja.
 */

const CHAVES = [
  "reuniao",
  "status",
  "responsavel",
  "setor",
  "facilitador",
  "prazo_de",
  "prazo_ate",
  "criticas",
  // O "De quem" do visual novo (issue #2406): meu, reunioes ou todas.
  "de",
] as const;

type ChaveDoFiltro = (typeof CHAVES)[number];

export type FiltrosDaTela = Partial<Record<ChaveDoFiltro, string | string[] | boolean>>;

function comoTexto(valor: string | string[] | boolean | null | undefined): string {
  if (Array.isArray(valor)) return valor.join(",");
  if (valor === true) return "true";
  return valor || "";
}

export function comFiltros(caminho: string, daUrl: URLSearchParams, daTela: FiltrosDaTela): string {
  const query = new URLSearchParams();
  for (const chave of CHAVES) {
    const texto = comoTexto(chave in daTela ? daTela[chave] : daUrl.get(chave));
    if (texto) query.set(chave, texto);
  }
  const qs = query.toString();
  return qs ? `${caminho}?${qs}` : caminho;
}
