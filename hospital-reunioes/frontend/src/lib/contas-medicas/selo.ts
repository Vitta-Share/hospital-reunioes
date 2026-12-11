import type { EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";

import type { Etapa } from "./textos";

/**
 * O Nível do prazo que o servidor mandou (issue #2411, ADR 0118). Contas
 * médicas só tem prazo nos Contratos; a conta, o tema da Validação e o item
 * do Guia não têm, e o selo fica cinza (nível 0). O que não for um nível de 0
 * a 5 (servidor antigo, campo ausente) também cai no cinza: a tela nunca
 * inventa um prazo.
 */
export function nivelDoServidor(valor: unknown): NivelDoPrazo {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 0 && valor <= 5
    ? (valor as NivelDoPrazo)
    : 0;
}

/**
 * A etapa de cada grupo da Esteira, que dá a cor do cabeçalho do grupo
 * (`PLATAFORMA.md` 5.1): a Fila aguarda alguém pegar, Envios e Em análise
 * estão em andamento, Concluídas esperam o arquivo no MV e Arquivadas já
 * saíram da Esteira.
 */
export const ETAPA_DO_GRUPO: Record<Etapa, EtapaDoGrupo> = {
  envios: "em-andamento",
  fila: "aguarda-comecar",
  em_analise: "em-andamento",
  concluidas: "pronto-para-concluir",
  arquivadas: "encerrado",
};
