import type { Metadata } from "next";

import { visualNovoLigado } from "@/lib/visual-novo";

/**
 * O nome da aba do navegador numa tela pública (issue #2404, PLATAFORMA.md
 * 5.6): o nome da tela e o do hospital, não o da plataforma.
 *
 * Vai no `generateMetadata` do layout de cada rota pública, porque o título
 * que o Next grava a partir dos metadados chega depois do primeiro desenho e
 * passaria por cima de um título posto pela própria tela. Com a chave do
 * visual novo desligada, não diz nada, e a aba fica com o título de hoje.
 */

export const NOME_DO_HOSPITAL = "Hospital São Matheus";

export function abaDaTelaPublica(tela: string): Metadata {
  return visualNovoLigado() ? { title: `${tela} · ${NOME_DO_HOSPITAL}` } : {};
}
