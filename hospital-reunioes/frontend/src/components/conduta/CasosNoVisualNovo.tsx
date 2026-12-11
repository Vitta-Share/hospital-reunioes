"use client";

/**
 * Casos no visual novo (issue #2410, PRD #2342): a faixa do módulo, o cartão
 * da lista com os filtros "Situação" (escolha múltipla, Abertos por padrão) e
 * "Rito", a tabela do prazo que vence antes ao que vence depois e o aviso de
 * sigilo; abaixo, os pedidos de afastamento cautelar, quando há. No celular
 * os filtros ficam atrás do botão "Filtros" e a tabela vira cartões.
 *
 * A lista vem inteira do servidor (os casos que a pessoa abre, só com os
 * metadados) e o filtro corre na tela: a frase da faixa conta a lista toda.
 */

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { classeDoBotao } from "@/components/ui/Botao";
import { FiltroEmPilula } from "@/components/ui/FiltroEmPilula";
import { FiltrosAtrasDoBotao } from "@/components/ui/FiltrosAtrasDoBotao";
import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import { chamarComite, type CasoDaLista } from "@/lib/conduta/comite";
import {
  OPCOES_DE_RITO,
  OPCOES_DE_SITUACAO,
  casosDoFiltro,
  fraseDosCasos,
  type FiltroDeSituacao,
} from "@/lib/conduta/modulo";

import { PedidosDeAfastamento } from "./AfastamentoCautelar";
import { colunasDoComite, enderecoDoCaso, SECUNDARIO } from "./TabelaDoComite";
import { AvisoDeSigilo, CARTAO_BRANCO, CorpoDoComite, TopoDoComite } from "./TopoDoComite";

function linhasDoProtocolo(caso: CasoDaLista) {
  return (
    <>
      {caso.rota === "especial" || caso.rito === "especial" ? <span style={SECUNDARIO}>Rota Especial</span> : null}
      {caso.origem === "ouvidoria" ? <span style={SECUNDARIO}>Origem: Ouvidoria</span> : null}
      {caso.eliminado_em ? (
        <span style={SECUNDARIO}>Guarda vencida: conteúdo eliminado, elimine o envelope de papel</span>
      ) : null}
    </>
  );
}

const COLUNAS: ColunaDaTabela<CasoDaLista>[] = [
  ...colunasDoComite<CasoDaLista>(linhasDoProtocolo),
  {
    chave: "acao",
    titulo: "Ação",
    tipo: "acao",
    celula: (caso, { acaoCheia }) => (
      <Link
        href={enderecoDoCaso(caso.id)}
        aria-label={`Abrir o caso ${caso.protocolo}`}
        className={classeDoBotao({
          variante: acaoCheia ? "cheio" : "contorno",
          tamanho: "linha",
          className: "max-md:w-full",
        })}
        data-variante={acaoCheia ? "cheio" : "contorno"}
      >
        Abrir
      </Link>
    ),
  },
];

function situacaoDaUrl(valor: string | null): FiltroDeSituacao[] {
  // Sem `?situacao=`, a tela abre nos abertos; "Todas as situações" é a lista vazia.
  const validas = OPCOES_DE_SITUACAO.map((o) => o.valor);
  const pedidas = (valor ?? "").split(",").filter((v): v is FiltroDeSituacao => validas.includes(v as FiltroDeSituacao));
  return pedidas.length ? pedidas : ["abertos"];
}

export function CasosNoVisualNovo() {
  const busca = useSearchParams();
  const [casos, setCasos] = useState<CasoDaLista[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [situacoes, setSituacoes] = useState<FiltroDeSituacao[]>(() => situacaoDaUrl(busca?.get("situacao") ?? null));
  const [rito, setRito] = useState(() => {
    const pedido = busca?.get("rito") ?? "";
    return OPCOES_DE_RITO.some((o) => o.valor === pedido) ? pedido : "";
  });

  useEffect(() => {
    let vivo = true;
    chamarComite<{ casos: CasoDaLista[] }>("/casos")
      .then((corpo) => vivo && setCasos(corpo.casos))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, []);

  const visiveis = useMemo(() => (casos ? casosDoFiltro(casos, situacoes, rito) : []), [casos, situacoes, rito]);

  return (
    <>
      <TopoDoComite
        tela="casos"
        titulo="Casos"
        situacao={casos ? fraseDosCasos(casos, new Date().getFullYear()) : ""}
      />
      <CorpoDoComite>
        <section aria-label="Lista dos casos" style={CARTAO_BRANCO}>
          <div className="flex flex-wrap items-center gap-(--espaco-2)">
            <FiltrosAtrasDoBotao>
              <FiltroEmPilula
                multiplo
                rotulo="Situação"
                todos="Todas as situações"
                opcoes={OPCOES_DE_SITUACAO}
                valores={situacoes}
                aoMudar={(valores) => setSituacoes(valores as FiltroDeSituacao[])}
              />
              <FiltroEmPilula rotulo="Rito" opcoes={OPCOES_DE_RITO} valor={rito} aoEscolher={setRito} />
            </FiltrosAtrasDoBotao>
          </div>
          <div style={{ marginTop: "var(--espaco-4)" }}>
            {erro ? (
              <Aviso estado="critico">{erro}</Aviso>
            ) : casos === null ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-label="Carregando" />
            ) : visiveis.length === 0 ? (
              <p style={{ margin: 0, font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>
                Nenhum caso com esse filtro. Troque a situação ou o rito acima.
              </p>
            ) : (
              <Tabela
                legenda="Casos"
                colunas={COLUNAS}
                linhas={visiveis}
                chaveDaLinha={(caso) => caso.id}
                acaoCheiaEm={() => true}
              />
            )}
          </div>
          <AvisoDeSigilo>
            O relato é cifrado, por isso a busca é pelo rito, pela categoria e pelas datas, nunca pelo texto do
            relato.
          </AvisoDeSigilo>
        </section>
        <PedidosDeAfastamento />
      </CorpoDoComite>
    </>
  );
}
