"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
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
import {
  CATEGORIAS,
  DESTINOS,
  ESCOPOS,
  RITOS,
  ROTULO_DO_DADO_DA_OUVIDORIA,
  chamarComite,
  rotuloDaEtapa,
  rotuloDoRito,
  textoDoPrazo,
  type CasoAberto,
  type DadosDaOuvidoria,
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
export function TelaDoCaso({ casoId }: { casoId: string }) {
  const [caso, setCaso] = useState<CasoAberto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [passo, setPasso] = useState<string | null>(null);
  const [triagem, setTriagem] = useState<TriagemDoFormulario>(VAZIA);
  const [motivo, setMotivo] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [impedido, setImpedido] = useState(false);

  const carregar = useCallback(() => {
    chamarComite<CasoAberto>(`/casos/${casoId}`)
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

  if (impedido) {
    return (
      <div role="status" className={`${CARTAO} px-4 py-4 space-y-2`}>
        <p className="text-sm text-slate-800">
          Você se declarou impedido neste caso e não tem mais acesso a ele. Um suplente é convocado no seu lugar.
        </p>
        <Link href="/comite-de-conduta/casos" className="text-sm font-semibold text-marca underline">
          Voltar aos casos
        </Link>
      </div>
    );
  }
  if (erro) {
    return (
      <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>
    );
  }
  if (caso === null) return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;

  const encerrado = caso.situacao === "encerrado";
  const triagemPronta = triagem.escopo && triagem.categoria && triagem.rito && (triagem.escopo === "dentro" || triagem.destino);

  return (
    <div className="space-y-5 min-w-0">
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
        {caso.relator_contato && (
          <p className="text-sm text-slate-600">
            Aceitou ser procurado pelo Comitê. Contato: {caso.relator_contato}
          </p>
        )}
        {caso.dados_da_ouvidoria && <DadosDaOuvidoriaNoCaso dados={caso.dados_da_ouvidoria} />}
        <p className="text-sm text-slate-800 whitespace-pre-line break-words">
          {caso.relato ?? "O conteúdo deste caso foi eliminado ao fim da guarda."}
        </p>
        <AnexosDoRelato casoId={casoId} anexos={caso.anexos ?? []} />
      </section>

      <MensagensDoCaso casoId={casoId} dados={caso.mensagens ?? null} aoMudar={carregar} />

      <TrilhaDoCaso casoId={casoId} protocolo={caso.protocolo} trilha={caso.trilha ?? null} />
    </div>
  );
}

/** Os Dados mínimos que a Ouvidoria mandou com o caso (issue #2371, ADR 0125). */
function DadosDaOuvidoriaNoCaso({ dados }: { dados: DadosDaOuvidoria }) {
  const campos = Object.keys(ROTULO_DO_DADO_DA_OUVIDORIA) as (keyof DadosDaOuvidoria["preenchidos"])[];
  const linhas = campos.filter((c) => dados.preenchidos?.[c] || dados.nao_informados?.[c]);
  if (linhas.length === 0) return null;
  return (
    <dl aria-label="Dados mínimos da Ouvidoria" className="text-sm text-slate-600 space-y-0.5">
      {linhas.map((campo) => (
        <div key={campo}>
          <dt className="inline">{ROTULO_DO_DADO_DA_OUVIDORIA[campo]}: </dt>
          <dd className="inline">
            {dados.preenchidos?.[campo] ?? `Não informado pelo manifestante (${dados.nao_informados?.[campo]})`}
          </dd>
        </div>
      ))}
    </dl>
  );
}
