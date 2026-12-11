"use client";

/**
 * Um cartão da fila de Validação (issue #1142, PRD #1129).
 *
 * Desde a issue #1491 o cartão traz a recomendação do Auditor (a decisão e o
 * motivo); os botões continuam sendo a correção de quem discorda.
 *
 * O tema com a operadora, quantas contas, desde quando e o R$ em jogo, e os
 * botões do tipo dele. "Validar regra" e "Editar a regra" abrem o texto da
 * regra para conferir antes de gravar; "Responder ao time" abre o campo da
 * resposta. A tela não decide nada: quem grava e recusa é o servidor.
 */

import { useState } from "react";
import { Bot, Loader2, Sparkles } from "lucide-react";

import { Ditar, juntarDitado } from "@/components/contas-medicas/Ditar";
import { Etiqueta, type TomDaEtiqueta } from "@/components/ui/Etiqueta";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { reais } from "@/lib/contas-medicas/guia";
import { dataBr, plural } from "@/lib/contas-medicas/operadoras";
import {
  type Decisao,
  ROTULO_DA_DECISAO,
  ROTULO_DO_TIPO,
  type Tema,
} from "@/lib/contas-medicas/validacao";

const BOTAO =
  "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium disabled:opacity-50";
const BOTAO_SECUNDARIO =
  "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 hover:border-slate-300 disabled:opacity-50";
const CAMPO =
  "w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
const ETIQUETA = "inline-flex items-center px-2 py-0.5 rounded-pilula text-[11px] font-semibold uppercase tracking-[0.04em]";

const COR_DO_TIPO: Record<Tema["tipo"], string> = {
  REGRA_PENDENTE: "bg-aviso-fundo text-aviso-texto",
  BLOQUEADO: "bg-erro-fundo text-erro-texto",
  OBSERVACAO: "bg-realce-suave text-primary",
  DICIONARIO: "bg-neutro-fundo text-neutro-texto",
};

/**
 * O tipo do tema no visual novo (issue #2411, `PLATAFORMA.md` 4.4): etiqueta
 * de tom claro. O vermelho fica para o vencido e o erro, por isso o código
 * bloqueado é laranja.
 */
const TOM_DO_TIPO: Record<Tema["tipo"], TomDaEtiqueta> = {
  REGRA_PENDENTE: "atencao",
  BLOQUEADO: "alerta",
  OBSERVACAO: "informacao",
  DICIONARIO: "neutro",
};

/** O andamento do tema, no selo: o tema não tem prazo, e o selo fica cinza. */
const ROTULO_DO_SELO_DO_TEMA = "Aguarda decisão";

const CARTAO_DO_VISUAL_NOVO =
  "rounded-(--raio) border border-(--cor-borda) bg-(--cor-superficie) p-(--espaco-4) md:p-(--espaco-5) space-y-3";

/**
 * Os botões do tema no visual novo (`PLATAFORMA.md` 4.7): o verbo de contorno,
 * 32 px (48 no celular), e a segunda ação só em texto. A ação cheia fica para
 * o topo da tela ("Aprovar o lote"), uma só.
 */
const ROTULO_DO_BOTAO =
  "[font:var(--texto-rotulo)] uppercase tracking-(--entreletra-caixa-alta) disabled:opacity-50 " +
  "h-(--altura-botao-linha) max-md:h-(--altura-botao-celular) rounded-(--raio) hover:bg-(--cor-acao-suave-hover)";
const BOTAO_DE_CONTORNO = `inline-flex items-center justify-center gap-2 px-(--espaco-4) border border-(--cor-acao) bg-(--cor-superficie) text-(--cor-acao) ${ROTULO_DO_BOTAO}`;
const BOTAO_SO_TEXTO = `inline-flex items-center justify-center gap-2 px-(--espaco-2) text-(--cor-acao) ${ROTULO_DO_BOTAO}`;

type Aberto = "regra" | "resposta" | null;

/** A recomendação do Auditor (issue #1491): o que ele decidiria e por quê. */
function Recomendacao({ tema }: { tema: Tema }) {
  const recomendacao = tema.recomendacao;
  if (!recomendacao) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Bot className="w-4 h-4 shrink-0" aria-hidden="true" /> O Auditor ainda não recomendou. Decida pelos botões.
      </p>
    );
  }
  return (
    <section
      aria-label="Recomendação do Auditor"
      className="rounded-xl border border-recomendacao-borda bg-recomendacao-fundo px-3 py-2 space-y-1"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-primary">
        <Bot className="w-4 h-4 shrink-0" aria-hidden="true" /> O Auditor recomenda:{" "}
        {ROTULO_DA_DECISAO[recomendacao.decisao]}
      </p>
      <p className="text-sm text-slate-700 break-words">{recomendacao.motivo}</p>
      {recomendacao.texto && (
        <blockquote className="text-sm text-slate-700 border-l-2 border-recomendacao-borda pl-3 whitespace-pre-line break-words">
          {recomendacao.texto}
        </blockquote>
      )}
      <p className="text-xs text-slate-500">Discorda? Decida este cartão pelos botões antes de aprovar o lote.</p>
    </section>
  );
}

interface Props {
  tema: Tema;
  ocupado: boolean;
  /** A leitura da IA falhou (IA fora ou sem rede): a mensagem do servidor. */
  falhaDaLeitura?: string;
  onDecidir: (decisao: Decisao, corpo?: { texto?: string }) => void;
  onEnviarAoCadastro: () => void;
}

export function CartaoDeTema({ tema, ocupado, falhaDaLeitura, onDecidir, onEnviarAoCadastro }: Props) {
  const [aberto, setAberto] = useState<Aberto>(null);
  const [texto, setTexto] = useState("");
  const visualNovo = useVisualNovo();
  const botao = visualNovo ? BOTAO_DE_CONTORNO : BOTAO;
  const botaoSecundario = visualNovo ? BOTAO_SO_TEXTO : BOTAO_SECUNDARIO;

  function abrir(qual: Aberto) {
    setTexto(qual === "regra" ? (tema.regra?.texto ?? "") : "");
    setAberto(qual);
  }

  const detalhes = [
    tema.operadora,
    tema.tipo !== "DICIONARIO" ? plural(tema.contas, "conta", "contas") : null,
    tema.desde ? `desde ${dataBr(tema.desde)}` : null,
  ].filter(Boolean);

  return (
    <article
      aria-label={tema.titulo}
      data-nivel={visualNovo ? 0 : undefined}
      className={visualNovo ? CARTAO_DO_VISUAL_NOVO : "bg-white rounded-2xl border border-border shadow-premium p-5 space-y-3"}
    >
      <div className="flex flex-wrap items-start gap-2">
        {visualNovo && <SeloDeSituacao nivel={0} rotulo={ROTULO_DO_SELO_DO_TEMA} />}
        <div className="min-w-0 flex-1 space-y-1">
          {visualNovo ? (
            <Etiqueta tom={TOM_DO_TIPO[tema.tipo]}>{ROTULO_DO_TIPO[tema.tipo]}</Etiqueta>
          ) : (
            <span className={`${ETIQUETA} ${COR_DO_TIPO[tema.tipo]}`}>{ROTULO_DO_TIPO[tema.tipo]}</span>
          )}
          <h2 className="normal-case text-base font-semibold text-slate-900 break-words">{tema.titulo}</h2>
          <p className="text-xs text-slate-500">{detalhes.join(" · ")}</p>
        </div>
        {tema.tipo !== "DICIONARIO" && (
          <p className="text-right">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500">Em jogo</span>
            <span className="text-lg font-bold text-primary">R$ {reais(tema.valor)}</span>
          </p>
        )}
      </div>

      {tema.regra && (
        <blockquote className="text-sm text-slate-700 border-l-2 border-border pl-3 whitespace-pre-line break-words">
          {tema.regra.texto}
        </blockquote>
      )}

      {tema.dicionario && (
        <p className="text-sm text-slate-700">
          <span className="font-semibold">{tema.dicionario.termo}</span> liga ao código{" "}
          <span className="font-mono">{tema.dicionario.codigo_conta ?? "sem código"}</span>
          {tema.dicionario.descricao_conta && <> ({tema.dicionario.descricao_conta})</>}
        </p>
      )}

      {tema.observacoes.length > 0 && (
        <ul className="space-y-1 text-sm text-slate-700">
          {tema.observacoes.map((fala, i) => (
            <li key={i} className="rounded-lg bg-slate-50 px-3 py-1.5 break-words">
              {fala}
            </li>
          ))}
        </ul>
      )}

      <Recomendacao tema={tema} />

      {tema.tipo === "OBSERVACAO" && (
        <p className="flex items-start gap-2 text-sm text-slate-600">
          <Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            <span className="font-semibold text-slate-700">Leitura da IA: </span>
            {tema.leitura_ia ??
              (falhaDaLeitura ? `Leitura indisponível agora. ${falhaDaLeitura}` : "lendo as observações...")}
            <span className="block text-xs text-slate-500">É apoio: quem decide é você.</span>
          </span>
        </p>
      )}

      {aberto === "regra" && (
        <form
          aria-label={`Editar a regra ${tema.regra_codigo ?? ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            onDecidir(tema.tipo === "REGRA_PENDENTE" ? "VALIDAR_REGRA" : "EDITAR_REGRA", { texto: texto.trim() });
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
        >
          <p className="text-xs font-medium text-slate-500 uppercase">Texto da regra {tema.regra_codigo}</p>
          <textarea
            aria-label="Texto da regra"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={3}
            className={CAMPO}
          />
          <p className="text-xs text-slate-500">Gravar cria uma versão nova da memória da operadora.</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!texto.trim() || ocupado} className={botao}>
              {ocupado && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {tema.tipo === "REGRA_PENDENTE" ? "Confirmar e validar" : "Salvar a regra"}
            </button>
            <button type="button" onClick={() => setAberto(null)} className={botaoSecundario}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {aberto === "resposta" && (
        <form
          aria-label="Responder ao time"
          onSubmit={(e) => {
            e.preventDefault();
            onDecidir("RESPONDER", { texto: texto.trim() });
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
        >
          <textarea
            aria-label="Resposta ao time"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={3}
            placeholder="A faturista vê esta resposta no Guia da conta"
            className={CAMPO}
          />
          <Ditar campo="Resposta ao time" aoTranscrever={(ditado) => setTexto((atual) => juntarDitado(atual, ditado))} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!texto.trim() || ocupado} className={botao}>
              Enviar resposta
            </button>
            <button type="button" onClick={() => setAberto(null)} className={botaoSecundario}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {aberto === null && (
        <div className="flex flex-wrap gap-2 pt-1">
          {tema.tipo === "REGRA_PENDENTE" && (
            <>
              <button type="button" disabled={ocupado} onClick={() => abrir("regra")} className={botao}>
                Validar regra
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => onDecidir("DEIXAR_PENDENTE")}
                className={botaoSecundario}
              >
                Deixar pendente
              </button>
            </>
          )}
          {tema.tipo === "BLOQUEADO" && (
            <>
              <button type="button" disabled={ocupado} onClick={onEnviarAoCadastro} className={botao}>
                Enviar ao cadastro
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => onDecidir("DESCARTAR")}
                className={botaoSecundario}
              >
                Descartar
              </button>
            </>
          )}
          {tema.tipo === "OBSERVACAO" && (
            <>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => onDecidir("MANTER_REGRA")}
                className={botaoSecundario}
              >
                Manter a regra
              </button>
              {tema.regra && (
                <button type="button" disabled={ocupado} onClick={() => abrir("regra")} className={botaoSecundario}>
                  Editar a regra
                </button>
              )}
              <button type="button" disabled={ocupado} onClick={() => abrir("resposta")} className={botao}>
                Responder ao time
              </button>
            </>
          )}
          {tema.tipo === "DICIONARIO" && (
            <>
              <button type="button" disabled={ocupado} onClick={() => onDecidir("CONFIRMAR")} className={botao}>
                Confirmar
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => onDecidir("REJEITAR")}
                className={botaoSecundario}
              >
                Rejeitar
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
