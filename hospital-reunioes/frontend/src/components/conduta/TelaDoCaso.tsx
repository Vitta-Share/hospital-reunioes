"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Download,
  Loader2,
  Lock,
  TriangleAlert,
  UserMinus,
  Users,
} from "lucide-react";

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
import { Abas } from "@/components/ui/Abas";
import { Botao } from "@/components/ui/Botao";
import { CabecalhoDoCaso, type EtapaDoCaso } from "@/components/ui/CabecalhoDoCaso";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FolhaLateral } from "@/components/ui/FolhaLateral";
import { CartaoDoCaso, LeiauteDoCaso } from "@/components/ui/LeiauteDoCaso";
import { CartaoDeApoio, OQueFazerAgora as OQueFazerAgoraDoCaso } from "@/components/ui/OQueFazerAgora";
import { SeloDeSituacao, type NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { ANEL_NO_FOCO } from "@/components/ui/anelDeFoco";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { ENDERECO_DO_GUIA } from "@/lib/conduta/guia";
import { baixarDossie } from "@/lib/conduta/trilha";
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
/** O caso com o selo do cabeçalho (issue #2408), pela conta da lista de Casos. */
type CasoComSelo = CasoAberto & { nivel_do_prazo?: NivelDoPrazo; rotulo_do_selo?: string };

/** A volta do caso, fora do cartão, no visual novo (issue #2408). */
const VOLTA_AOS_CASOS = { href: "/comite-de-conduta/casos", texto: "Voltar aos casos" };

/** As abas do caso no visual novo (issue #2408), na ordem do site de referência. */
type AbaDoComite = "triagem" | "apuracao" | "voto" | "medida" | "relato" | "mensagens";

const ABAS_DO_COMITE: { id: AbaDoComite; rotulo: string }[] = [
  { id: "triagem", rotulo: "Triagem" },
  { id: "apuracao", rotulo: "Depoimentos e relatório" },
  { id: "voto", rotulo: "Voto e ata" },
  { id: "medida", rotulo: "Medida e retorno" },
  { id: "relato", rotulo: "Relato original e anexos" },
  { id: "mensagens", rotulo: "Mensagens e trilha" },
];

/** A aba que a página abre: a da etapa em que o caso está. */
function abaDaEtapa(etapa: string | null): AbaDoComite {
  if (etapa === "apuracao") return "apuracao";
  if (etapa === "voto" || etapa === "ata") return "voto";
  if (etapa === "medida" || etapa === "retorno" || etapa === "acompanhamento") return "medida";
  if (etapa === "encerrado") return "mensagens";
  return "triagem";
}

/** O passo que o botão do quadro abre mora numa aba: a página vai até ela. */
const ABA_DO_PASSO: Record<string, AbaDoComite> = {
  confirmar_triagem: "triagem",
  contestar: "triagem",
  decidir_contestacao: "triagem",
  adicionar_pessoa: "apuracao",
  votar: "voto",
  registrar_verificacao: "medida",
};

/** As ações da coluna que abrem na folha lateral. */
type Folha = "prorrogar" | "convidar" | "sinalizar" | "afastamento" | "impedimento";

/** Os papéis que recebem o nome de quem relatou (PAPEIS_DA_FILA_COMUM no servidor). */
const PAPEIS_QUE_VEEM_QUEM_RELATOU: readonly string[] = ["coordenacao", "segundo_leitor", "membro"];

const TITULO_DA_FOLHA: Record<Folha, string> = {
  prorrogar: "Prorrogar o prazo",
  convidar: "Convidar ao caso",
  sinalizar: "Sinalizar ao NSP",
  afastamento: "Afastamento cautelar",
  impedimento: "Impedimento e Citados",
};

/** "VOTAR" vira "Votar": o botão do servidor vem em caixa alta. */
function emFrase(texto: string): string {
  const siglas = new Set(["NSP", "CIPA", "RH", "DP"]);
  const palavras = texto.split(" ").map((p) => (siglas.has(p) ? p : p.toLocaleLowerCase("pt-BR")));
  const frase = palavras.join(" ");
  return frase.charAt(0).toLocaleUpperCase("pt-BR") + frase.slice(1);
}

/** "19/10/2026" de um instante, no fuso do hospital. */
function dataDoInstante(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" }).format(new Date(iso));
}

/** "18/12/2026" de uma data sem hora ("2026-12-18"), sem passar pelo fuso. */
function dataDoDia(dia: string): string {
  const [ano, mes, data] = dia.slice(0, 10).split("-");
  return `${data}/${mes}/${ano}`;
}

/** "Relato enviado em 19/10/2026 · prazo do rito até 18/12/2026". */
function detalheDoComite(caso: CasoAberto): string {
  const encerrado = caso.situacao === "encerrado";
  const partes = [
    caso.recebido_em ? `Relato enviado em ${dataDoInstante(caso.recebido_em)}` : null,
    caso.prazo_em && !encerrado ? `prazo do rito até ${dataDoDia(caso.prazo_em)}` : textoDoPrazo(caso.faltam_dias, encerrado).toLowerCase(),
  ];
  const texto = partes.filter(Boolean).join(" · ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** O prazo grande do quadro: "19 dias", "vence hoje", "venceu há 35 dias". */
function prazoGrande(faltam: number | null, encerrado: boolean): { texto: string; vencido: boolean } {
  if (encerrado) return { texto: "encerrado", vencido: false };
  if (faltam === null) return { texto: "depois da triagem", vencido: false };
  if (faltam > 1) return { texto: `${faltam} dias`, vencido: false };
  if (faltam === 1) return { texto: "1 dia", vencido: false };
  if (faltam === 0) return { texto: "vence hoje", vencido: false };
  return { texto: faltam === -1 ? "venceu há 1 dia" : `venceu há ${-faltam} dias`, vencido: true };
}

/** O "Como fazer" do quadro, em três linhas que abrem ao toque. */
function ComoFazer({ linhas }: { linhas: string[] }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  if (linhas.length === 0) return null;
  return (
    <div style={{ marginTop: "var(--espaco-3)" }}>
      <button
        type="button"
        aria-expanded={aberto}
        aria-controls={id}
        onClick={() => setAberto((v) => !v)}
        className={`underline ${ANEL_NO_FOCO}`}
        style={LINK_DE_TEXTO}
      >
        Como fazer
      </button>
      {aberto ? (
        <ol id={id} className="list-decimal pl-5" style={{ ...LEGENDA, marginTop: "var(--espaco-2)" }}>
          {linhas.map((linha) => (
            <li key={linha}>{linha}</li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

const LINK_DE_TEXTO: CSSProperties = {
  font: "var(--texto-botao)",
  color: "var(--cor-acao)",
  background: "none",
  border: 0,
  padding: 0,
  cursor: "pointer",
};

const LEGENDA: CSSProperties = {
  margin: 0,
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
};

const TEXTO: CSSProperties = {
  margin: 0,
  font: "var(--texto-corpo)",
  color: "var(--cor-texto)",
};

const PRAZO_GRANDE: CSSProperties = {
  margin: "var(--espaco-2) 0 0",
  font: "var(--texto-numero)",
};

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
  // No visual novo (issue #2408): a aba aberta (nula, a da etapa), a folha
  // lateral da ação e se quem lê pode convidar, para a coluna de ações.
  const [aba, setAba] = useState<AbaDoComite | null>(null);
  const [folha, setFolha] = useState<Folha | null>(null);
  const [podeConvidar, setPodeConvidar] = useState(false);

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

  useEffect(() => {
    if (!visualNovo) return;
    chamarComite<{ pode_convidar?: boolean }>(`/casos/${casoId}/convites`)
      .then((corpo) => setPodeConvidar(Boolean(corpo.pode_convidar)))
      .catch(() => setPodeConvidar(false));
  }, [casoId, visualNovo]);

  const enviar = async (caminho: string, body?: unknown): Promise<boolean> => {
    setOcupado(true);
    setAviso(null);
    try {
      await chamarComite(`/casos/${casoId}/${caminho}`, { method: "POST", body: body ?? {} });
      setPasso(null);
      setFolha(null);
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

  // No visual novo, abrindo, com erro ou impedido, a página já tem o cartão
  // com a volta (issue #2408).
  const naMoldura = (conteudo: ReactNode) =>
    visualNovo ? (
      <div data-pagina-do-caso="" className="min-w-0">
        <CabecalhoDoCaso voltar={VOLTA_AOS_CASOS} titulo="Caso" />
        <div className="min-w-0" style={{ marginTop: "var(--espaco-4)" }}>
          {conteudo}
        </div>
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

  const parte = {
    quadroAntigo: (
      <>
      <OQueFazerAgora caixa={caso.o_que_fazer_agora} aoAgir={aoAgir} ocupado={ocupado} />
      </>
    ),
    rotaEspecial: (
      <>
      <RotaEspecial caso={caso} ocupado={ocupado} enviar={enviar} />
      </>
    ),
    afastamento: (
      <>
      <AfastamentoCautelar
        casoId={casoId}
        rota={caso.rota ?? null}
        citados={caso.citados ?? []}
        afastamentos={caso.afastamentos ?? []}
        podeRegistrar={Boolean(caso.pode_registrar_afastamento)}
        aoMudar={carregar}
      />
      </>
    ),
    aviso: (
      <>
      {aviso && (
        <p role="alert" className="text-sm text-red-700">
          {aviso}
        </p>
      )}
      </>
    ),
    confirmarTriagem: (
      <>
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
      </>
    ),
    contestar: (
      <>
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
      </>
    ),
    decidirContestacao: (
      <>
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
      </>
    ),
    depoimentos: (
      <>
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
      </>
    ),
    relatorio: (
      <>
      <RelatorioDaApuracao
        casoId={casoId}
        relatorio={caso.relatorio ?? null}
        cronologia={caso.cronologia ?? null}
        podeRedigir={Boolean(caso.pode_redigir_relatorio) && !encerrado}
        aoMudar={carregar}
      />
      </>
    ),
    voto: (
      <>
      <VotoETrava
        casoId={casoId}
        votacao={caso.votacao ?? null}
        trava={caso.trava ?? null}
        votando={passo === "votar"}
        aoMudar={carregar}
      />
      </>
    ),
    ata: (
      <>
      <AtaEReuniao casoId={casoId} ata={caso.ata ?? null} reuniao={caso.reuniao ?? null} aoMudar={carregar} />
      </>
    ),
    medida: (
      <>
      <MedidaERetorno casoId={casoId} dados={caso.medida_e_retorno ?? null} aoMudar={carregar} />
      </>
    ),
    verificacao: (
      <>
      <VerificacaoDeRetaliacao
        casoId={casoId}
        dados={caso.verificacao_de_retaliacao ?? null}
        registrando={passo === "registrar_verificacao"}
        aoMudar={carregar}
      />
      </>
    ),
    arquivarPapel: (
      <>
      <ArquivarPapel casoId={casoId} protocolo={caso.protocolo} guarda={caso.guarda ?? null} aoMudar={carregar} />
      </>
    ),
    triagemSecao: (
      <>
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
      </>
    ),
    contestacaoSecao: (
      <>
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
      </>
    ),
    orientacao: (
      <>
      {caso.orientacao && (
        <section aria-label="Orientação" className={`${CARTAO} px-4 py-4 space-y-1`}>
          <h2 className="text-base font-semibold text-slate-900">
            {encerrado ? "Orientação enviada" : "Resposta padrão a enviar"}
          </h2>
          <p className="text-sm text-slate-800">{caso.orientacao}</p>
        </section>
      )}
      </>
    ),
    prorrogacao: (
      <>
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
      </>
    ),
    sugestao: (
      <>
      {caso.sugestao_do_agente && <SugestaoDoAgente casoId={casoId} sugestao={caso.sugestao_do_agente} aoResponder={carregar} />}
      </>
    ),
    sinalizar: (
      <>
      <SinalizarAoNsp notas={caso.notas_ao_nsp ?? []} papel={caso.papel} ocupado={ocupado} enviar={enviar} />
      </>
    ),
    impedimento: (
      <>
      <ImpedimentoECitados casoId={casoId} caso={caso} aoMudar={carregar} aoImpedir={() => setImpedido(true)} />
      </>
    ),
    convidar: (
      <>
      <ConvidarAoCaso casoId={casoId} />
      </>
    ),
    relato: (
      <>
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
      </>
    ),
    mensagens: (
      <>
      <MensagensDoCaso casoId={casoId} dados={caso.mensagens ?? null} aoMudar={carregar} />
      </>
    ),
    trilha: (
      <>
      <TrilhaDoCaso casoId={casoId} protocolo={caso.protocolo} trilha={caso.trilha ?? null} />
      </>
    ),
  };

  const resto = (
    <>
      {parte.quadroAntigo}
      {parte.rotaEspecial}
      {parte.afastamento}
      {parte.aviso}
      {parte.confirmarTriagem}
      {parte.contestar}
      {parte.decidirContestacao}
      {parte.depoimentos}
      {parte.relatorio}
      {parte.voto}
      {parte.ata}
      {parte.medida}
      {parte.verificacao}
      {parte.arquivarPapel}
      {parte.triagemSecao}
      {parte.contestacaoSecao}
      {parte.orientacao}
      {parte.prorrogacao}
      {parte.sugestao}
      {parte.sinalizar}
      {parte.impedimento}
      {parte.convidar}
      {parte.relato}
      {parte.mensagens}
      {parte.trilha}
    </>
  );

  if (visualNovo) {
    const caixa = caso.o_que_fazer_agora;
    const abaAberta = aba ?? abaDaEtapa(caso.etapa);
    const podeProrrogar = Boolean(caso.prorrogacao && !caso.prorrogacao.justificativa && !caso.prorrogacao.bloqueio);
    const podeBaixar = Boolean(caso.trilha?.pode_baixar_dossie);
    // Só a fila comum recebe o nome de quem relatou (conduta_comite.py): para
    // o convidado e quem está só por atribuição o nome vem nulo sempre, e o
    // relato identificado não pode sair como anônimo.
    const veQuemRelatou = caso.papel !== null && PAPEIS_QUE_VEEM_QUEM_RELATOU.includes(caso.papel);
    const relatoAnonimo = veQuemRelatou && !caso.relator_nome && caso.relato !== null && caso.origem !== "ouvidoria";
    const prazo = prazoGrande(caso.faltam_dias, encerrado);
    const agir = (acao: string) => {
      const destino = ABA_DO_PASSO[acao];
      if (destino) setAba(destino);
      aoAgir(acao);
    };
    const abrirFolha = (qual: Folha) => {
      setAviso(null);
      if (qual === "prorrogar") setPasso("prorrogar");
      setFolha(qual);
    };
    const baixar = async () => {
      setAviso(null);
      try {
        await baixarDossie(casoId, caso.protocolo);
      } catch (e) {
        setAviso((e as Error).message);
      }
    };
    const outras: { rotulo: string; icone: ReactNode; aoClicar: () => void }[] = [];
    if (podeProrrogar) outras.push({ rotulo: "Prorrogar o prazo", icone: <Clock aria-hidden className="size-4" />, aoClicar: () => abrirFolha("prorrogar") });
    if (podeConvidar) outras.push({ rotulo: "Convidar ao caso", icone: <Users aria-hidden className="size-4" />, aoClicar: () => abrirFolha("convidar") });
    if (caso.papel !== null) outras.push({ rotulo: "Sinalizar ao NSP", icone: <TriangleAlert aria-hidden className="size-4" />, aoClicar: () => abrirFolha("sinalizar") });
    if (caso.pode_registrar_afastamento) outras.push({ rotulo: "Pedir afastamento cautelar", icone: <UserMinus aria-hidden className="size-4" />, aoClicar: () => abrirFolha("afastamento") });
    // O afastamento já registrado continua ao alcance, como na tela antiga,
    // mesmo sem poder pedir outro (quem não coordena, o caso encerrado).
    else if ((caso.afastamentos ?? []).length > 0) outras.push({ rotulo: "Afastamentos cautelares", icone: <UserMinus aria-hidden className="size-4" />, aoClicar: () => abrirFolha("afastamento") });
    if (podeBaixar) outras.push({ rotulo: "Baixar o dossiê do caso", icone: <Download aria-hidden className="size-4" />, aoClicar: () => void baixar() });

    return (
      <div data-pagina-do-caso="" className="min-w-0">
        <CabecalhoDoCaso
          voltar={VOLTA_AOS_CASOS}
          titulo={caso.protocolo}
          etiquetas={
            <>
              {caso.rito ? <Etiqueta tom="informacao">{`Rito ${rotuloDoRito(caso.rito)}`}</Etiqueta> : null}
              {caso.categoria ? <Etiqueta>{rotulo(CATEGORIAS, caso.categoria)}</Etiqueta> : null}
              <SeloDeSituacao
                nivel={caso.nivel_do_prazo ?? 0}
                rotulo={caso.rotulo_do_selo ?? textoDoPrazo(caso.faltam_dias, encerrado)}
              />
              {relatoAnonimo ? <Etiqueta>Relato anônimo</Etiqueta> : null}
            </>
          }
          acoes={
            caso.rito ? (
              <Link href={ENDERECO_DO_GUIA} className={`inline-flex items-center gap-(--espaco-2) ${ANEL_NO_FOCO}`} style={LINK_DE_TEXTO}>
                {`Como funciona o rito ${rotuloDoRito(caso.rito)}`}
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            ) : undefined
          }
          detalhe={detalheDoComite(caso)}
          etapas={etapasDoTrilho(caso.trilho)}
        />
        <div className="space-y-(--espaco-4)" style={{ marginTop: "var(--espaco-4)" }}>
          {parte.rotaEspecial}
        </div>
        <LeiauteDoCaso
          principal={
            <>
              <div className="min-w-0">
                <Abas
                  rotulo="Partes do caso"
                  variante="encaixada"
                  abas={ABAS_DO_COMITE}
                  ativa={abaAberta}
                  aoTrocar={(id) => setAba(id as AbaDoComite)}
                  idDoPainel="painel-do-caso"
                />
              </div>
              <CartaoDoCaso>
                <div id="painel-do-caso" role="tabpanel" aria-labelledby={`aba-${abaAberta}`} className="space-y-5 min-w-0">
                  {folha === null ? parte.aviso : null}
                  {abaAberta === "triagem" && (
                    <>
                      {parte.confirmarTriagem}
                      {parte.contestar}
                      {parte.decidirContestacao}
                      {parte.triagemSecao}
                      {parte.contestacaoSecao}
                      {parte.orientacao}
                      {parte.sugestao}
                      {caso.prorrogacao?.justificativa ? parte.prorrogacao : null}
                      {!caso.triagem_em && passo !== "confirmar_triagem" ? <p style={TEXTO}>A triagem ainda não foi feita.</p> : null}
                    </>
                  )}
                  {abaAberta === "apuracao" && (
                    <>
                      {parte.depoimentos}
                      {parte.relatorio}
                    </>
                  )}
                  {abaAberta === "voto" && (
                    <>
                      {parte.voto}
                      {parte.ata}
                    </>
                  )}
                  {abaAberta === "medida" && (
                    <>
                      {parte.medida}
                      {parte.verificacao}
                      {parte.arquivarPapel}
                    </>
                  )}
                  {abaAberta === "relato" && parte.relato}
                  {abaAberta === "mensagens" && (
                    <>
                      {parte.mensagens}
                      {parte.trilha}
                    </>
                  )}
                </div>
              </CartaoDoCaso>
            </>
          }
          lateral={
            <>
              <OQueFazerAgoraDoCaso
                titulo={caixa.frase}
                antes={
                  <div style={{ marginTop: "var(--espaco-1)" }}>
                    <p style={LEGENDA}>{`Etapa: ${rotuloDaEtapa(caso.etapa)}`}</p>
                    <p data-vencido={prazo.vencido ? "" : undefined} style={{ ...PRAZO_GRANDE, color: prazo.vencido ? "var(--cor-critico-texto)" : "var(--cor-texto-titulo)" }}>
                      {prazo.texto}
                    </p>
                    <p style={LEGENDA}>prazo do rito, contado do envio</p>
                  </div>
                }
                acoes={
                  caixa.botao
                    ? [
                        {
                          rotulo: emFrase(caixa.botao),
                          aoClicar: () => caixa.acao && agir(caixa.acao),
                          desabilitado: Boolean(caixa.bloqueio) || ocupado,
                        },
                      ]
                    : []
                }
              >
                {caixa.bloqueio ? (
                  <p className="flex items-start gap-(--espaco-2)" style={{ ...LEGENDA, marginTop: "var(--espaco-3)" }}>
                    <Lock aria-hidden className="size-4 shrink-0" />
                    <span>{caixa.bloqueio}</span>
                  </p>
                ) : null}
                <ComoFazer linhas={caixa.como_fazer} />
              </OQueFazerAgoraDoCaso>
              <CartaoDeApoio rotulo="Outras ações do caso" titulo>
                <div className="flex flex-col gap-(--espaco-2)">
                  {outras.map((acao) => (
                    <Botao key={acao.rotulo} variante="contorno" className="w-full justify-start" onClick={acao.aoClicar}>
                      {acao.icone}
                      {acao.rotulo}
                    </Botao>
                  ))}
                  <hr aria-hidden style={{ border: 0, borderTop: "var(--espessura-borda) solid var(--cor-borda)", margin: "var(--espaco-2) 0" }} />
                  <Botao variante="destrutivo" className="w-full" onClick={() => abrirFolha("impedimento")}>
                    Declarar impedimento
                  </Botao>
                </div>
              </CartaoDeApoio>
            </>
          }
        />
        <FolhaLateral
          aberta={folha !== null}
          aoFechar={() => {
            setFolha(null);
            if (passo === "prorrogar") setPasso(null);
          }}
          titulo={folha ? TITULO_DA_FOLHA[folha] : ""}
        >
          {/* A recusa do servidor aparece na folha, onde a pessoa tocou o botão. */}
          {parte.aviso}
          {folha === "prorrogar" && parte.prorrogacao}
          {folha === "convidar" && parte.convidar}
          {folha === "sinalizar" && parte.sinalizar}
          {folha === "afastamento" && parte.afastamento}
          {folha === "impedimento" && parte.impedimento}
        </FolhaLateral>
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
