"use client";

/**
 * A Ouvidoria do setor no visual novo (issue #2407, ADR 0099): o que o
 * responsável de um setor vê em `/ouvidoria`. Só os casos do setor dele,
 * em duas abas, A responder e Respondidos, e o botão de cada linha leva à
 * tela de resposta. Sem as abas do módulo: as outras telas são da Ouvidoria.
 */

import { useState } from "react";
import { AlertCircle, CircleCheck, ClipboardList } from "lucide-react";

import { Abas } from "@/components/ui/Abas";
import { Aviso } from "@/components/ui/Aviso";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { ListaDeLinhas, type ItemDaLista } from "@/components/ui/ListaDeLinhas";
import { gruposDoResponsavel, seloDoCaso, type ManifestacaoIndice } from "@/lib/ouvidoria/fila";
import { doisAlgarismos, estaEstourado } from "@/lib/ouvidoria/modulo";

import { EtiquetasDoCaso } from "./linhaDaFilaNova";
import { CARTAO_BRANCO, MARGEM_DA_GRADE } from "./TopoDaOuvidoria";

type AbaDoSetor = "a-responder" | "respondidos";

/** O caso respondido que a área entregou sem estourar o prazo. */
function respondidoNoPrazo(m: ManifestacaoIndice): boolean {
  return Boolean(m.respondida_em) && !m.area_estourou_em;
}

/**
 * A parte dos respondidos que o setor entregou no prazo, calculada na tela
 * sobre os casos do setor que vêm no índice (`respondida_em` e
 * `area_estourou_em` chegam a quem está fora da Ouvidoria). Sem respondido,
 * não há porcentagem.
 */
export function percentualDoSetorNoPrazo(casos: readonly ManifestacaoIndice[]): number | null {
  const respondidos = casos.filter((m) => m.respondida_em);
  if (respondidos.length === 0) return null;
  return Math.round((respondidos.filter(respondidoNoPrazo).length * 100) / respondidos.length);
}

function formatarQuando(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function situacaoDoSetor(aResponder: readonly ManifestacaoIndice[]): string {
  if (aResponder.length === 0) return "Nenhum caso esperando a resposta do seu setor.";
  const setores = [...new Set(aResponder.map((m) => m.setor))];
  const quem = `${aResponder.length} ${aResponder.length === 1 ? "caso espera" : "casos esperam"} a resposta de ${setores.join(" e ")}.`;
  const urgente = aResponder.find((m) => m.prazo_area_em);
  if (!urgente?.prazo_area_em) return quem;
  const verbo = estaEstourado(urgente) ? "venceu" : "vence";
  return `${quem} O mais urgente ${verbo} em ${formatarQuando(urgente.prazo_area_em).replace(", ", " às ")}.`;
}

function itemDoSetor(m: ManifestacaoIndice, respondido: boolean): ItemDaLista {
  const selo = seloDoCaso(m);
  const elogio = m.tipo_manifestacao === "elogio";
  return {
    chave: m.id,
    nivel: selo.nivel,
    situacao: selo.rotulo,
    titulo: m.assunto || m.protocolo,
    sobrelinha: m.assunto ? m.protocolo : undefined,
    etiqueta: <EtiquetasDoCaso m={m} />,
    acao:
      respondido || m.pode_responder
        ? {
            rotulo: respondido ? "Ver a resposta" : elogio ? "Ver o elogio" : "Responder",
            href: `/ouvidoria/responder/${m.id}`,
          }
        : undefined,
  };
}

/**
 * O que a lista do setor pode dizer. Só `pronta` mostra números e casos: com
 * a leitura falhada, carregando ou recusada, "A responder 00" e "Nada por
 * aqui" seriam o falso negativo que a fila evita ("erro não pode virar
 * nenhuma manifestação").
 */
export type LeituraDoSetor = "carregando" | "sem-acesso" | "erro" | "pronta";

const SITUACAO_SEM_LISTA: Record<Exclude<LeituraDoSetor, "pronta">, string> = {
  carregando: "Carregando os casos do seu setor",
  "sem-acesso": "Acesso restrito a quem tem papel na Ouvidoria.",
  erro: "Não foi possível carregar os casos do seu setor.",
};

export function FilaDoSetor({
  manifestacoes,
  leitura,
}: {
  manifestacoes: ManifestacaoIndice[];
  leitura: LeituraDoSetor;
}) {
  const [aba, setAba] = useState<AbaDoSetor>("a-responder");
  const pronta = leitura === "pronta";
  const { aResponder, respondidos } = gruposDoResponsavel(manifestacoes);
  const percentual = percentualDoSetorNoPrazo(respondidos);
  const estourados = aResponder.filter(estaEstourado).length;
  const cartoes: NumeroDoModulo[] = [
    { rotulo: "A responder", valor: pronta ? doisAlgarismos(aResponder.length) : "-", icone: <ClipboardList size={20} /> },
    {
      rotulo: "Prazo estourado",
      valor: pronta ? doisAlgarismos(estourados) : "-",
      icone: <AlertCircle size={20} />,
      tom: pronta && estourados > 0 ? "critico" : "neutro",
    },
    {
      rotulo: "Respondidos no prazo",
      valor: !pronta || percentual === null ? "-" : `${percentual}%`,
      icone: <CircleCheck size={20} />,
    },
  ];
  const lista = aba === "a-responder" ? aResponder : respondidos;

  return (
    <div data-ouvidoria-do-setor="" className="min-w-0">
      <FaixaDoTopo
        modulo="ouvidoria"
        sobre="Qualidade e segurança"
        titulo="Ouvidoria do setor"
        situacao={pronta ? situacaoDoSetor(aResponder) : SITUACAO_SEM_LISTA[leitura]}
        cartoes={cartoes}
      />
      <div className={`${MARGEM_DA_GRADE} py-(--espaco-6) min-w-0`}>
        <section className="flex flex-col gap-(--espaco-4) min-w-0" style={CARTAO_BRANCO}>
          <Abas
            rotulo="Casos do setor"
            abas={[
              { id: "a-responder", rotulo: "A responder", contador: pronta ? aResponder.length : undefined },
              { id: "respondidos", rotulo: "Respondidos", contador: pronta ? respondidos.length : undefined },
            ]}
            ativa={aba}
            aoTrocar={(id) => setAba(id as AbaDoSetor)}
            idDoPainel="casos-do-setor"
          />
          <div id="casos-do-setor" role="tabpanel" className="min-w-0">
            {leitura === "carregando" ? (
              <p role="status" style={TEXTO_VAZIO}>
                Carregando os casos do seu setor.
              </p>
            ) : leitura === "sem-acesso" ? (
              <p role="status" style={TEXTO_VAZIO}>
                Acesso restrito a quem tem papel na Ouvidoria.
              </p>
            ) : leitura === "erro" ? (
              <Aviso estado="critico" titulo="Não foi possível carregar os casos">
                Recarregue a página para tentar novamente.
              </Aviso>
            ) : lista.length === 0 ? (
              <p role="status" style={TEXTO_VAZIO}>
                Nada por aqui. Quando a Ouvidoria enviar um caso ao seu setor, ele aparece nesta lista e no seu Início.
              </p>
            ) : (
              <ListaDeLinhas
                rotulo={aba === "a-responder" ? "A responder" : "Respondidos"}
                itens={lista.map((m) => itemDoSetor(m, aba === "respondidos"))}
                semAcaoCheia
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

const TEXTO_VAZIO = {
  margin: 0,
  font: "var(--texto-corpo)",
  color: "var(--cor-texto-secundario)",
} as const;
