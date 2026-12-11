"use client";

/**
 * As Recomendações do Comitê no visual novo (issue #2410, PRD #2342): a
 * faixa do módulo e um cartão com a tabela Protocolo (categoria embaixo),
 * Enviada em, Situação e a ação. Os dados são os de `ListaDeRecomendacoes`.
 *
 * A medida recomendada fica de fora da lista: ela é cifrada e hoje só se lê
 * na página da Recomendação, com a leitura gravada na trilha. Pô-la na lista
 * é decisão de sigilo ainda sem o "sim".
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { classeDoBotao } from "@/components/ui/Botao";
import { Etiqueta, type TomDaEtiqueta } from "@/components/ui/Etiqueta";
import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import { chamarDirecao, type ListaDaDirecao, type RecomendacaoNaLista } from "@/lib/conduta/direcao";
import {
  ROTULO_DA_SITUACAO_DA_RECOMENDACAO,
  diaBr,
  fraseDasRecomendacoes,
  rotuloDaCategoria,
  situacaoDaRecomendacao,
  type SituacaoDaRecomendacao,
} from "@/lib/conduta/modulo";

import { SECUNDARIO } from "./TabelaDoComite";
import { CARTAO_BRANCO, CorpoDoComite, TopoDoComite } from "./TopoDoComite";

const TOM: Record<SituacaoDaRecomendacao, TomDaEtiqueta> = {
  aguardando: "atencao",
  "falta-comunicar": "informacao",
  comunicada: "sucesso",
  "nao-aplicada": "neutro",
};

/** O que a linha pede de quem registra; quem só lê (o Presidente) sempre "Ler". */
function acaoDaLinha(r: RecomendacaoNaLista, registra: boolean): string {
  if (!registra) return "Ler";
  const situacao = situacaoDaRecomendacao(r);
  if (situacao === "aguardando") return "Decidir";
  if (situacao === "falta-comunicar") return "Anexar a comunicação";
  // "Comunicada" e "Não aplicada" (sem comunicação a fazer) só se leem.
  return "Ler";
}

function colunas(registra: boolean): ColunaDaTabela<RecomendacaoNaLista>[] {
  return [
    {
      chave: "protocolo",
      titulo: "Protocolo",
      celula: (r) => (
        <span className="block">
          <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--cor-texto-titulo)" }}>{r.protocolo}</span>
          <span style={SECUNDARIO}>{rotuloDaCategoria(r.categoria)}</span>
        </span>
      ),
    },
    { chave: "enviada", titulo: "Enviada em", tipo: "numero", celula: (r) => diaBr(r.enviado_a_direcao_em) },
    {
      chave: "situacao",
      titulo: "Situação",
      tipo: "elementos",
      celula: (r) => {
        const situacao = situacaoDaRecomendacao(r);
        return <Etiqueta tom={TOM[situacao]}>{ROTULO_DA_SITUACAO_DA_RECOMENDACAO[situacao]}</Etiqueta>;
      },
    },
    {
      chave: "acao",
      titulo: "Ação",
      tipo: "acao",
      celula: (r, { acaoCheia }) => {
        const rotulo = acaoDaLinha(r, registra);
        const variante = acaoCheia && rotulo !== "Ler" ? "cheio" : "contorno";
        return (
          <Link
            href={`/comite-de-conduta/recomendacoes/${r.id}`}
            data-variante={variante}
            className={classeDoBotao({ variante, tamanho: "linha", className: "max-md:w-full" })}
          >
            {rotulo}
          </Link>
        );
      },
    },
  ];
}

export function RecomendacoesNoVisualNovo() {
  const [lista, setLista] = useState<ListaDaDirecao | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    chamarDirecao<ListaDaDirecao>("/recomendacoes")
      .then(setLista)
      .catch((e: Error) => setErro(e.message));
  }, []);

  const registra = lista?.registra_decisao ?? false;
  return (
    <>
      <TopoDoComite
        tela="recomendacoes"
        titulo="Recomendações"
        situacao={lista ? fraseDasRecomendacoes(lista.recomendacoes) : ""}
      />
      <CorpoDoComite>
        <section aria-label="Recomendações do Comitê" style={CARTAO_BRANCO}>
          <p style={{ margin: "0 0 var(--espaco-3)", font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
            O que a Direção lê de cada caso: a página de conclusão e a Ata de deliberação. O Presidente só lê; a
            diretoria executiva registra a decisão sobre a medida.
          </p>
          {erro ? (
            <Aviso estado="critico">{erro}</Aviso>
          ) : lista === null ? (
            <Loader2 className="w-5 h-5 animate-spin" aria-label="Carregando" />
          ) : lista.recomendacoes.length === 0 ? (
            <p style={{ margin: 0, font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>
              Nenhuma Recomendação do Comitê foi enviada à Direção.
            </p>
          ) : (
            <Tabela
              legenda="Recomendações do Comitê"
              colunas={colunas(registra)}
              linhas={lista.recomendacoes}
              chaveDaLinha={(r) => r.id}
              acaoCheiaEm={(r) => acaoDaLinha(r, registra) !== "Ler"}
            />
          )}
        </section>
      </CorpoDoComite>
    </>
  );
}
