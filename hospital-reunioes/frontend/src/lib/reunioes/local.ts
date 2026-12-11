// O local da reunião (issue #2458). A lista é fixa: sala nova, o time
// acrescenta aqui. O banco guarda o nome do local em texto, o da lista ou o
// que a pessoa escreveu em Outro.

export const LOCAIS = ["Auditório", "Sala de reuniões da Diretoria", "Online"] as const;
export const OUTRO = "Outro";

export const OPCOES_DE_LOCAL = [...LOCAIS, OUTRO].map((l) => ({ value: l, label: l }));

export function localEscolhido(opcao: string, outro: string): string {
  return opcao === OUTRO ? outro.trim() : opcao;
}

export function escolhaDoLocal(local: string | null | undefined): { opcao: string; outro: string } {
  if (!local) return { opcao: "", outro: "" };
  return (LOCAIS as readonly string[]).includes(local) ? { opcao: local, outro: "" } : { opcao: OUTRO, outro: local };
}
