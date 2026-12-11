/**
 * A tela Membros do Comitê de Conduta (issue #1822, PRD #1786, ADR 0097).
 * Os tipos do que a API devolve e os rótulos da tela.
 */
import type { TomDaEtiqueta } from "@/components/ui/Etiqueta";

export { chamarNsp as chamarConduta, formatarDia, hojeLocal } from "@/lib/seguranca-do-paciente/membros";

export type Cadeira = "coordenacao" | "segundo_leitor" | "membro" | "suplente";
export type Situacao = "vigente" | "a_comecar" | "vencida" | "encerrada";
/** O Termo de Confidencialidade e Posse do membro (issue #1823). */
export type SituacaoDoTermo = "assinado" | "aguardando_assinatura" | "nao_enviado";

export interface MembroDoComite {
  id: string;
  participante_id: string;
  nome: string | null;
  papel: Cadeira;
  cadeira: string;
  e_diretor: boolean;
  vigencia_inicio: string;
  vigencia_fim: string;
  encerrada_em: string | null;
  termo_assinado: boolean;
  termo: SituacaoDoTermo;
  situacao: Situacao;
}

/** Incluir e reenviar o Termo devolvem a linha e, se o Termo não saiu, o motivo. */
export interface MembroComAviso extends MembroDoComite {
  aviso_termo?: string | null;
}

export interface ListaDeMembros {
  data: string | null;
  pode_cadastrar: boolean;
  membros: MembroDoComite[];
}

export interface LinhaDoRegistro {
  acao: "inclusao" | "encerramento" | "perfil_dado" | "perfil_tirado";
  pessoa: string | null;
  autor: string | null;
  detalhe: string;
  registrado_em: string;
}

export const ROTA_DOS_MEMBROS = "/api/comite-de-conduta/membros";

export const CADEIRAS: readonly { valor: Cadeira; rotulo: string }[] = [
  { valor: "coordenacao", rotulo: "Coordenação" },
  { valor: "membro", rotulo: "Membro" },
  { valor: "segundo_leitor", rotulo: "Membro e segundo leitor" },
  { valor: "suplente", rotulo: "Suplente" },
];

export const LABEL_SITUACAO: Record<Situacao, string> = {
  vigente: "Vigente",
  a_comecar: "A começar",
  vencida: "Vencida",
  encerrada: "Encerrada",
};

export const COR_SITUACAO: Record<Situacao, string> = {
  vigente: "bg-emerald-50 text-emerald-700",
  a_comecar: "bg-sky-50 text-sky-700",
  vencida: "bg-amber-50 text-amber-800",
  encerrada: "bg-slate-100 text-slate-600",
};

export const LABEL_TERMO: Record<SituacaoDoTermo, string> = {
  assinado: "Assinado",
  aguardando_assinatura: "Aguardando assinatura",
  nao_enviado: "Não enviado",
};

export const COR_TERMO: Record<SituacaoDoTermo, string> = {
  assinado: "bg-emerald-50 text-emerald-700",
  aguardando_assinatura: "bg-amber-50 text-amber-800",
  nao_enviado: "bg-red-50 text-red-700",
};

/**
 * A etiqueta da situação e do Termo no visual novo (issue #2410,
 * `PLATAFORMA.md` 4.3 e 4.4): atributo ("Vigente", "Assinado") é texto
 * simples, e só a exceção vira etiqueta, no tom claro. Sem vermelho: o Canal
 * de Conduta é sóbrio (`PLATAFORMA.md` 5.5).
 */
export const TOM_SITUACAO: Record<Situacao, TomDaEtiqueta | null> = {
  vigente: null,
  a_comecar: "informacao",
  vencida: "atencao",
  encerrada: "neutro",
};

export const TOM_TERMO: Record<SituacaoDoTermo, TomDaEtiqueta | null> = {
  assinado: null,
  aguardando_assinatura: "atencao",
  nao_enviado: "alerta",
};

export const LABEL_ACAO_DO_REGISTRO: Record<LinhaDoRegistro["acao"], string> = {
  inclusao: "Entrou no Comitê",
  encerramento: "Saiu do Comitê",
  perfil_dado: "Recebeu um perfil do Canal de Conduta",
  perfil_tirado: "Perdeu um perfil do Canal de Conduta",
};
