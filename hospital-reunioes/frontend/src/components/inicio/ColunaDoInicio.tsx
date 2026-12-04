"use client";

import type { CSSProperties } from "react";
import Link from "next/link";

import { ANEL_NO_FOCO } from "@/components/ui/anelDeFoco";
import { AtalhoRapido } from "@/components/ui/AtalhoRapido";
import { Avatar } from "@/components/ui/Avatar";
import { Etiqueta } from "@/components/ui/Etiqueta";
import type { CurrentParticipante } from "@/hooks/useCurrentParticipante";

import { atalhosDoInicio } from "./atalhos";
import { useQuemResponde, type PessoaQueResponde } from "./QuemRespondeAVoce";

/** Quantas pessoas o resumo de Quem responde mostra; o resto fica na tela própria. */
const PESSOAS_NO_RESUMO = 4;

/** O endereço da tabela completa de Quem responde (issue #2405). */
export const HREF_DE_QUEM_RESPONDE = "/inicio/quem-responde";

function atrasadas(vencidos: number): string {
  return vencidos === 1 ? "1 atrasada" : `${vencidos} atrasadas`;
}

/** As Ações rápidas: só os atalhos das telas que o menu da pessoa tem. */
function AcoesRapidas({ participante }: { participante: CurrentParticipante | null }) {
  const atalhos = atalhosDoInicio(participante);
  if (atalhos.length === 0) return null;
  return (
    <section aria-labelledby="titulo-acoes-rapidas" className={CARTAO}>
      <h2 id="titulo-acoes-rapidas" style={TITULO}>
        Ações rápidas
      </h2>
      <div className="grid grid-cols-2 gap-2">
        {atalhos.map(({ rotulo, href, icone: Icone }) => (
          <AtalhoRapido key={rotulo} rotulo={rotulo} href={href} icone={<Icone size={20} strokeWidth={1.75} />} />
        ))}
      </div>
    </section>
  );
}

/**
 * Quem responde a você, em resumo: até quatro pessoas, das que têm mais
 * itens vencidos para as em dia. A tabela inteira de hoje fica na tela
 * própria, pelo Ver todas. Quem não acompanha ninguém não vê o bloco.
 */
function QuemRespondeNoInicio() {
  const { dados, falhou } = useQuemResponde();
  if (!falhou && !dados) return null;
  const pessoas: PessoaQueResponde[] = [...(dados?.pessoas ?? [])]
    .sort((a, b) => b.vencidos - a.vencidos)
    .slice(0, PESSOAS_NO_RESUMO);

  return (
    <section aria-labelledby="titulo-quem-responde" className={CARTAO}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-quem-responde" style={TITULO}>
          Quem responde a você
        </h2>
        <Link href={HREF_DE_QUEM_RESPONDE} className={CLASSE_DO_LINK} style={LINK}>
          Ver todas
        </Link>
      </div>
      {falhou ? (
        <p role="status" className="text-sm text-text-secondary">
          Não foi possível carregar quem responde a você agora. Tente de novo em instantes.
        </p>
      ) : pessoas.length === 0 ? (
        <p className="text-base text-text">Ninguém com item em aberto agora.</p>
      ) : (
        <ul className="flex flex-col">
          {pessoas.map((pessoa) => (
            <li key={pessoa.id} className="flex items-center gap-3 py-3">
              <Avatar nome={pessoa.nome} tamanho="perfil" />
              <span className="min-w-0 flex-1">
                {/* Uma linha cada, como na referência: o texto inteiro fica no `title`. */}
                <span title={pessoa.nome} className="block truncate text-base text-text">
                  {pessoa.nome}
                </span>
                {pessoa.cargo && (
                  <span title={pessoa.cargo} className="block truncate text-xs text-text-secondary">
                    {pessoa.cargo}
                  </span>
                )}
              </span>
              <Etiqueta tom={pessoa.vencidos > 0 ? "critico" : "neutro"}>
                {pessoa.vencidos > 0 ? atrasadas(pessoa.vencidos) : "Em dia"}
              </Etiqueta>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * A coluna estreita do Início (issue #2405, o `aside.estreita` do
 * `pInicio`): as Ações rápidas e Quem responde a você. No celular desce para
 * baixo do bloco das pendências.
 */
export function ColunaDoInicio({ participante }: { participante: CurrentParticipante | null }) {
  return (
    <div className="min-w-0 flex flex-col gap-4">
      <AcoesRapidas participante={participante} />
      <QuemRespondeNoInicio />
    </div>
  );
}

const CARTAO = "flex flex-col gap-3 bg-surface rounded-(--raio) border border-border p-5 max-md:p-4";

const TITULO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

const LINK: CSSProperties = {
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-acao)",
};

const CLASSE_DO_LINK = `inline-flex items-center min-h-(--altura-toque-min) md:min-h-0 rounded-(--raio) underline-offset-4 hover:underline ${ANEL_NO_FOCO}`;
