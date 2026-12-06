import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import type { TomDaEtiqueta } from "@/components/ui/Etiqueta";
import type { CriticidadePop, EstadoVersaoPop } from "@/types";

/**
 * O Nível do prazo que o servidor mandou (issue #2412, ADR 0118). O módulo de
 * POPs não dá prazo às etapas, então hoje o servidor não manda nível e o selo
 * fica cinza (nível 0). O que não for um nível de 0 a 5 (campo ausente,
 * servidor antigo) também cai no cinza: a tela nunca inventa um prazo.
 */
export function nivelDoServidor(valor: unknown): NivelDoPrazo {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 0 && valor <= 5
    ? (valor as NivelDoPrazo)
    : 0;
}

/**
 * O que o selo de situação diz, pela etapa da Versão: uma linha, até 20
 * letras, em caixa mista (o selo põe em caixa alta pelo estilo).
 */
export const SITUACAO_DA_VERSAO: Record<EstadoVersaoPop, string> = {
  A_ELABORAR: "A elaborar",
  EM_ELABORACAO: "Em elaboração",
  EM_REVISAO: "Em revisão",
  EM_VALIDACAO: "Em validação",
  EM_ASSINATURA: "Em assinatura",
  PUBLICADO: "Publicado",
};

/** O POP sem Versão (raro: a 1.0 nasce na criação) ainda não começou. */
export const SITUACAO_SEM_VERSAO = "Sem versão";

/**
 * A etiqueta da criticidade, no tom claro (`PLATAFORMA.md` 4.4): a mais alta
 * em vermelho claro, a do meio em laranja claro e a mais baixa em cinza. A
 * cor cheia fica só para o selo.
 */
export const TOM_DA_CRITICIDADE: Record<CriticidadePop, TomDaEtiqueta> = {
  CRITICA: "critico",
  ALTA: "alerta",
  MEDIA: "neutro",
};

/** O texto da criticidade na etiqueta, em caixa mista. */
export const ROTULO_DA_CRITICIDADE: Record<CriticidadePop, string> = {
  CRITICA: "Crítica",
  ALTA: "Alta",
  MEDIA: "Média",
};
