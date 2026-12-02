"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";

import { AfastamentoCautelar } from "@/components/conduta/AfastamentoCautelar";
import { AnexosDoRelato } from "@/components/conduta/AnexosDoRelato";
import { AtaEReuniao } from "@/components/conduta/AtaEReuniao";
import { ConvidarAoCaso } from "@/components/conduta/ConvidarAoCaso";
import { DepoimentosDaApuracao } from "@/components/conduta/DepoimentosDaApuracao";
import { ImpedimentoECitados } from "@/components/conduta/ImpedimentoECitados";
import { MedidaERetorno } from "@/components/conduta/MedidaERetorno";
import { MensagensDoCaso } from "@/components/conduta/MensagensDoCaso";
import { OQueFazerAgora } from "@/components/conduta/OQueFazerAgora";
import { RelatorioDaApuracao } from "@/components/conduta/RelatorioDaApuracao";
import { RotaEspecial } from "@/components/conduta/RotaEspecial";
import { SinalizarAoNsp } from "@/components/conduta/SinalizarAoNsp";
import { SugestaoDoAgente } from "@/components/conduta/SugestaoDoAgente";
import { ArquivarPapel } from "@/components/conduta/ArquivarPapel";
import { TrilhaDoCaso } from "@/components/conduta/TrilhaDoCaso";
import { VerificacaoDeRetaliacao } from "@/components/conduta/VerificacaoDeRetaliacao";
import { VotoETrava } from "@/components/conduta/VotoETrava";
import { Select } from "@/components/ui/Select";
import { AcaoDaFaixa, CabecalhoDoCaso, type EtapaDoCaso } from "@/components/ui/CabecalhoDoCaso";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { ENDERECO_DO_GUIA } from "@/lib/conduta/guia";
import {
  CATEGORIAS,
  DESTINOS,
  ESCOPOS,
  RITOS,
  chamarComite,
  rotuloDaEtapa,
  rotuloDoRito,
  textoDoPrazo,
  type CasoAberto,
  type Escopo,
  type Rito,
} from "@/lib/conduta/comite";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";
const CAMPO = "w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-slate-900";
const BOTAO =
  "inline-flex items-center justify-center rounded-xl bg-marca px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-escura disabled:bg-slate-300 w-full sm:w-auto";
const BOTAO_CLARO =
  "inline-flex items-center justify-center rounded-xl border border-marca bg-white px-4 py-2.5 text-sm font-semibold text-marca w-full sm:w-auto";

interface TriagemDoFormulario {
  escopo: Escopo | "";
  categoria: string;
  rito: Rito | "";
  destino: string;
}

const VAZIA: TriagemDoFormulario = { escopo: "", categoria: "", rito: "", destino: "" };

function rotulo(lista: { valor: string; rotulo: string }[], valor: string | null | undefined): string {
  return lista.find((item) => item.valor === valor)?.rotulo ?? "Não informado";
}

/** Os campos da triagem: dentro, fora ou misto, a categoria, o rito e o destino. */
function CamposDaTriagem({
  valor,
  aoMudar,
}: {
  valor: TriagemDoFormulario;
  aoMudar: (v: TriagemDoFormulario) => void;
}) {
  const fora = valor.escopo === "fora";
  const id = useId();
  return (
    <div className="grid grid-cols-1 gap-3">
      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold text-slate-700">É do canal?</legend>
        <div className="flex flex-wrap gap-3">
          {ESCOPOS.map((e) => (
            <label key={e.valor} className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="radio"
                name="escopo"
                value={e.valor}
                checked={valor.escopo === e.valor}
                onChange={() =>
                  aoMudar({
                    ...valor,
                    escopo: e.valor,
                    rito: e.valor === "fora" ? "encaminhamento" : valor.rito === "encaminhamento" ? "" : valor.rito,
                    destino: e.valor === "dentro" ? "" : valor.destino,
                  })
                }
              />
              {e.rotulo}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="text-sm font-semibold text-slate-700 space-y-1">
        <label htmlFor={`${id}-categoria`}>Categoria</label>
        <Select
          id={`${id}-categoria`}
          value={valor.categoria}
          onChange={(v) => aoMudar({ ...valor, categoria: v })}
          options={[{ value: "", label: "Escolha" }, ...CATEGORIAS.map((c) => ({ value: c.valor, label: c.rotulo }))]}
        />
      </div>
      <div className="text-sm font-semibold text-slate-700 space-y-1">
        <label htmlFor={`${id}-rito`}>Rito</label>
        <Select
          id={`${id}-rito`}
          value={valor.rito}
          disabled={fora}
          onChange={(v) => aoMudar({ ...valor, rito: v as Rito })}
          options={[
            { value: "", label: "Escolha" },
            ...RITOS.filter((r) => (fora ? r.valor === "encaminhamento" : r.valor !== "encaminhamento")).map((r) => ({
              value: r.valor,
              label: `${r.rotulo} (${r.prazo})`,
            })),
          ]}
        />
      </div>
      {valor.escopo && valor.escopo !== "dentro" && (
        <div className="text-sm font-semibold text-slate-700 space-y-1">
          <label htmlFor={`${id}-destino`}>Para onde vai o que não é do canal</label>
          <Select
            id={`${id}-destino`}
            value={valor.destino}
            onChange={(v) => aoMudar({ ...valor, destino: v })}
            options={[{ value: "", label: "Escolha" }, ...DESTINOS.map((d) => ({ value: d.valor, label: d.rotulo }))]}
          />
        </div>
      )}
    </div>
  );
}

function corpoDaTriagem(t: TriagemDoFormulario) {
  return { escopo: t.escopo, categoria: t.categoria, rito: t.rito, destino: t.destino || null };
}

/**
 * A tela do caso do Comitê (issue #1824; especificação, seções 5.3, 6.1 e
 * 6.2): o trilho do rito no topo, o prazo sempre visível, a caixa "O QUE FAZER
 * AGORA" e o relato original. O servidor diz o que a pessoa pode fazer; a tela
 * mostra o formulário do passo quando o botão é tocado.
 */
/** O caso com o selo do cabeçalho (issue #2408), pela conta da lista de Casos. */
type CasoComSelo = CasoAberto & { nivel_do_prazo?: NivelDoPrazo; rotulo_do_selo?: string };

/** A volta da faixa do caso, no visual novo (issue #2408). */
const VOLTA_AOS_CASOS = { href: "/comite-de-conduta/casos", texto: "Casos" };

/** O trilho do rito como a linha de etapas do design system. */
function etapasDoTrilho(trilho: CasoAberto["trilho"]): EtapaDoCaso[] {
  return trilho.map((etapa) => ({
    rotulo: etapa.nome,
    estado: etapa.estado === "concluida" ? "feita" : etapa.estado,
  }));
}

export function TelaDoCaso({ casoId }: { casoId: string }) {
  const visualNovo = useVisualNovo();
  const [caso, setCaso] = useState<CasoComSelo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [passo, setPasso] = useState<string | null>(null);
  const [triagem, setTriagem] = useState<TriagemDoFormulario>(VAZIA);
  const [motivo, setMotivo] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [impedido, setImpedido] = useState(false);

  const carregar = useCallback(() => {
    chamarComite<CasoComSelo>(`/casos/${casoId}`)
      .then((corpo) => {
        setCaso(corpo);
        setErro(null);
      })
      .catch((e: Error) => setErro(e.message));
  }, [casoId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const enviar = async (caminho: string, body?: unknown): Promise<boolean> => {
    setOcupado(true);
    setAviso(null);
    try {
      await chamarComite(`/casos/${casoId}/${caminho}`, { method: "POST", body: body ?? {} });
      setPasso(null);
      setTriagem(VAZIA);
      setMotivo("");
      setJustificativa("");
      carregar();
      return true;
    } catch (e) {
      setAviso((e as Error).message);
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const aoAgir = (acao: string) => {
    if (acao === "conferir_triagem") return void enviar("conferencia");
    if (acao === "enviar_orientacao") return void enviar("encaminhamento");
    if (acao === "enviar_para_voto") return void enviar("envio-para-voto");
    if (acao === "enviar_a_direcao") return void enviar("direcao");
    if (acao === "preparar_retorno") return void enviar("retorno");
    setPasso(acao);
  };

  // No visual novo, abrindo, com erro ou impedido, a página já tem a faixa
  // com a volta (issue #2408).
  const naMoldura = (conteudo: ReactNode) =>
    visualNovo ? (
      <div data-pagina-do-caso="" className="min-w-0">
        <CabecalhoDoCaso voltar={VOLTA_AOS_CASOS} titulo="Caso" />
        <div className="px-5 md:px-6 lg:px-8 py-(--espaco-6) min-w-0">{conteudo}</div>
      </div>
    ) : (
      conteudo
    );

  if (impedido) {
    return naMoldura(
      <div role="status" className={`${CARTAO} px-4 py-4 space-y-2`}>
        <p className="text-sm text-slate-800">
          Você se declarou impedido neste caso e não tem mais acesso a ele. Um suplente é convocado no seu lugar.
        </p>
        <Link href="/comite-de-conduta/casos" className="text-sm font-semibold text-marca underline">
          Voltar aos casos
        </Link>
      </div>,
    );
  }
  if (erro) {
    return naMoldura(
      <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>,
    );
  }
  if (caso === null) {
    return naMoldura(<Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />);
  }

  const encerrado = caso.situacao === "encerrado";
  const triagemPronta = triagem.escopo && triagem.categoria && triagem.rito && (triagem.escopo === "dentro" || triagem.destino);

  const cabecalhoNovo = visualNovo ? (
    <CabecalhoDoCaso
      voltar={VOLTA_AOS_CASOS}
      titulo={caso.protocolo}
      selo={{
        nivel: caso.nivel_do_prazo ?? 0,
        rotulo: caso.rotulo_do_selo ?? textoDoPrazo(caso.faltam_dias, encerrado),
      }}
      detalhe={`${rotuloDoRito(caso.rito)}, ${rotuloDaEtapa(caso.etapa).toLowerCase()}. ${textoDoPrazo(caso.faltam_dias, encerrado)}`}
      etapas={etapasDoTrilho(caso.trilho)}
      acoes={
        <AcaoDaFaixa variante="apoio" href={ENDERECO_DO_GUIA}>
          Guia do rito
        </AcaoDaFaixa>
      }
    />
  ) : null;

  const cabecalhoAntigo = (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 tabular-nums">{caso.protocolo}</h1>
        <p className="text-sm text-slate-600">{`${rotuloDoRito(caso.rito)}, ${rotuloDaEtapa(caso.etapa).toLowerCase()}`}</p>
        <p
          aria-label="Prazo"
          className={`text-sm font-semibold ${caso.prazo_vencido && !encerrado ? "text-red-700" : "text-slate-800"}`}
        >
          {textoDoPrazo(caso.faltam_dias, encerrado)}
          {caso.prazo_vencido && <span className="ml-2 text-xs text-red-700">Prazo vencido registrado</span>}
        </p>
      </header>

      <ol aria-label="Trilho do rito" className="flex flex-wrap gap-2">
        {caso.trilho.map((etapa) => (
          <li
            key={etapa.nome}
            aria-current={etapa.estado === "atual" ? "step" : undefined}
            className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
              etapa.estado === "atual"
                ? "bg-marca text-white"
                : etapa.estado === "concluida"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-100 text-slate-500"
            }`}
          >
            {etapa.estado === "concluida" && <Check className="w-3 h-3" aria-label="concluída" />}
            {etapa.nome}
          </li>
        ))}
      </ol>
    </>
  );

  const resto = (
    <>
      <OQueFazerAgora caixa={caso.o_que_fazer_agora} aoAgir={aoAgir} ocupado={ocupado} />

      <RotaEspecial caso={caso} ocupado={ocupado} enviar={enviar} />

      <AfastamentoCautelar
        casoId={casoId}
        rota={caso.rota ?? null}
        citados={caso.citados ?? []}
        afastamentos={caso.afastamentos ?? []}
        podeRegistrar={Boolean(caso.pode_registrar_afastamento)}
        aoMudar={carregar}
      />

      {aviso && (
        <p role="alert" className="text-sm text-red-700">
          {aviso}
        </p>
      )}

      {passo === "confirmar_triagem" && (
        <form
          aria-label="Confirmar a triagem"
          className={`${CARTAO} px-4 py-4 space-y-3`}
          onSubmit={(e) => {
            e.preventDefault();
            void enviar("triagem", corpoDaTriagem(triagem));
          }}
        >
          <CamposDaTriagem valor={triagem} aoMudar={setTriagem} />
          <button type="submit" className={BOTAO} disabled={!triagemPronta || ocupado}>
            CONFIRMAR TRIAGEM
          </button>
        </form>
      )}

      {caso.pode_contestar && passo !== "contestar" && (
        <button type="button" className={BOTAO_CLARO} onClick={() => setPasso("contestar")}>
          CONTESTAR TRIAGEM
        </button>
      )}
      {passo === "contestar" && (
        <form
          aria-label="Contestar a triagem"
          className={`${CARTAO} px-4 py-4 space-y-3`}
          onSubmit={(e) => {
            e.preventDefault();
            void enviar("contestacao", { ...corpoDaTriagem(triagem), motivo });
          }}
        >
          <p className="text-sm text-slate-700">A contestação vai à decisão dos três membros votantes.</p>
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>Motivo, em uma linha</span>
            <input className={CAMPO} value={motivo} maxLength={500} onChange={(e) => setMotivo(e.target.value)} />
          </label>
          <CamposDaTriagem valor={triagem} aoMudar={setTriagem} />
          <button type="submit" className={BOTAO} disabled={!triagemPronta || !motivo.trim() || ocupado}>
            CONTESTAR TRIAGEM
          </button>
        </form>
      )}

      {passo === "decidir_contestacao" && (
        <div className={`${CARTAO} px-4 py-4 space-y-3`}>
          <p className="text-sm text-slate-700">Vale o que dois dos três escolherem.</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <button type="button" className={BOTAO} disabled={ocupado} onClick={() => void enviar("contestacao/decisao", { escolha: "manter" })}>
              MANTER A TRIAGEM DA COORDENAÇÃO
            </button>
            <button type="button" className={BOTAO_CLARO} disabled={ocupado} onClick={() => void enviar("contestacao/decisao", { escolha: "acatar" })}>
              ACATAR A CONTESTAÇÃO
            </button>
          </div>
        </div>
      )}

      <DepoimentosDaApuracao
        casoId={casoId}
        depoimentos={caso.depoimentos ?? []}
        emApuracao={caso.etapa === "apuracao" && !encerrado}
        bloqueioDoAvanco={caso.avanco_da_apuracao ?? null}
        adicionando={passo === "adicionar_pessoa"}
        aoFecharAdicionar={() => setPasso(null)}
        aoMudar={carregar}
        membros={caso.membros_do_caso ?? []}
      />

      <RelatorioDaApuracao
        casoId={casoId}
        relatorio={caso.relatorio ?? null}
        cronologia={caso.cronologia ?? null}
        podeRedigir={Boolean(caso.pode_redigir_relatorio) && !encerrado}
        aoMudar={carregar}
      />

      <VotoETrava
        casoId={casoId}
        votacao={caso.votacao ?? null}
        trava={caso.trava ?? null}
        votando={passo === "votar"}
        aoMudar={carregar}
      />

      <AtaEReuniao casoId={casoId} ata={caso.ata ?? null} reuniao={caso.reuniao ?? null} aoMudar={carregar} />

      <MedidaERetorno casoId={casoId} dados={caso.medida_e_retorno ?? null} aoMudar={carregar} />

      <VerificacaoDeRetaliacao
        casoId={casoId}
        dados={caso.verificacao_de_retaliacao ?? null}
        registrando={passo === "registrar_verificacao"}
        aoMudar={carregar}
      />

      <ArquivarPapel casoId={casoId} protocolo={caso.protocolo} guarda={caso.guarda ?? null} aoMudar={carregar} />

      {caso.triagem_em && (
        <section aria-label="Triagem" className={`${CARTAO} px-4 py-4 space-y-1`}>
          <h2 className="text-base font-semibold text-slate-900">Triagem</h2>
          <p className="text-sm text-slate-700">{rotulo(ESCOPOS, caso.escopo)}</p>
          <p className="text-sm text-slate-700">{rotulo(CATEGORIAS, caso.categoria)}</p>
          <p className="text-sm text-slate-700">{`Rito ${rotuloDoRito(caso.rito)}`}</p>
          {caso.destino && <p className="text-sm text-slate-700">{`Fora do canal: ${rotulo(DESTINOS, caso.destino)}`}</p>}
          <p className="text-xs text-slate-500">
            {caso.conferida_em ? "Conferida pelo segundo leitor" : "Ainda sem a conferência do segundo leitor"}
          </p>
        </section>
      )}

      {caso.contestacao && (
        <section aria-label="Contestação" className={`${CARTAO} px-4 py-4 space-y-1`}>
          <h2 className="text-base font-semibold text-slate-900">Contestação do segundo leitor</h2>
          <p className="text-sm text-slate-800">{caso.contestacao.motivo}</p>
          <p className="text-sm text-slate-700">
            {`Propõe: ${rotulo(ESCOPOS, caso.contestacao.escopo)}, ${rotulo(CATEGORIAS, caso.contestacao.categoria)}, rito ${rotuloDoRito(caso.contestacao.rito)}`}
          </p>
          <p className="text-xs text-slate-500">
            {caso.contestacao.resultado === "acatada"
              ? "Os três decidiram: vale a contestação."
              : caso.contestacao.resultado === "mantida"
                ? "Os três decidiram: vale a triagem da coordenação."
                : `${caso.contestacao.votos} de 3 já decidiram.`}
          </p>
        </section>
      )}

      {caso.orientacao && (
        <section aria-label="Orientação" className={`${CARTAO} px-4 py-4 space-y-1`}>
          <h2 className="text-base font-semibold text-slate-900">
            {encerrado ? "Orientação enviada" : "Resposta padrão a enviar"}
          </h2>
          <p className="text-sm text-slate-800">{caso.orientacao}</p>
        </section>
      )}

      {caso.prorrogacao && (
        <section aria-label="Prorrogação" className={`${CARTAO} px-4 py-4 space-y-2`}>
          <h2 className="text-base font-semibold text-slate-900">Prorrogação do prazo</h2>
          {caso.prorrogacao.justificativa ? (
            <p className="text-sm text-slate-800">{`Prorrogado por 30 dias. ${caso.prorrogacao.justificativa}`}</p>
          ) : passo === "prorrogar" ? (
            <form
              aria-label="Prorrogar o prazo"
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                void enviar("prorrogacao", { justificativa });
              }}
            >
              <label className="text-sm font-semibold text-slate-700 space-y-1 block">
                <span>Justificativa</span>
                <textarea className={CAMPO} rows={3} value={justificativa} onChange={(e) => setJustificativa(e.target.value)} />
              </label>
              <button type="submit" className={BOTAO} disabled={!justificativa.trim() || ocupado}>
                PRORROGAR POR 30 DIAS
              </button>
            </form>
          ) : (
            <>
              <p className="text-sm text-slate-700">O rito Completo prorroga uma única vez, por 30 dias, com justificativa.</p>
              <button
                type="button"
                className={BOTAO_CLARO}
                disabled={Boolean(caso.prorrogacao.bloqueio)}
                onClick={() => setPasso("prorrogar")}
              >
                PRORROGAR PRAZO
              </button>
              {caso.prorrogacao.bloqueio && <p className="text-sm text-slate-600">{caso.prorrogacao.bloqueio}</p>}
            </>
          )}
        </section>
      )}

      {caso.sugestao_do_agente && <SugestaoDoAgente casoId={casoId} sugestao={caso.sugestao_do_agente} aoResponder={carregar} />}

      <SinalizarAoNsp notas={caso.notas_ao_nsp ?? []} papel={caso.papel} ocupado={ocupado} enviar={enviar} />

      <ImpedimentoECitados casoId={casoId} caso={caso} aoMudar={carregar} aoImpedir={() => setImpedido(true)} />

      <ConvidarAoCaso casoId={casoId} />

      <section aria-label="Relato original" className={`${CARTAO} px-4 py-4 space-y-1`}>
        <h2 className="text-base font-semibold text-slate-900">Relato original</h2>
        {caso.relator_nome && (
          <p className="text-sm text-slate-600">Relatou com identificação: {caso.relator_nome}</p>
        )}
        <p className="text-sm text-slate-800 whitespace-pre-line break-words">
          {caso.relato ?? "O conteúdo deste caso foi eliminado ao fim da guarda."}
        </p>
        <AnexosDoRelato casoId={casoId} anexos={caso.anexos ?? []} />
      </section>

      <MensagensDoCaso casoId={casoId} dados={caso.mensagens ?? null} aoMudar={carregar} />

      <TrilhaDoCaso casoId={casoId} protocolo={caso.protocolo} trilha={caso.trilha ?? null} />
    </>
  );

  if (visualNovo) {
    return (
      <div data-pagina-do-caso="" className="min-w-0">
        {cabecalhoNovo}
        <div className="px-5 md:px-6 lg:px-8 py-(--espaco-6) space-y-5 min-w-0">{resto}</div>
      </div>
    );
  }

  return (
    <div className="space-y-5 min-w-0">
      {cabecalhoAntigo}
      {resto}
    </div>
  );
}
