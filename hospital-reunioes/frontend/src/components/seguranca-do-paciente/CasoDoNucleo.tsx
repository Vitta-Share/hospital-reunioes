"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";

import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { Aviso } from "@/components/ui/Aviso";
import { classeDoBotao } from "@/components/ui/Botao";
import { CabecalhoDoCaso, etapasPelaPosicao } from "@/components/ui/CabecalhoDoCaso";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Gravidade, type LetraDaGravidade } from "@/components/ui/Gravidade";
import { CartaoDoCaso, LeiauteDoCaso } from "@/components/ui/LeiauteDoCaso";
import { LinhaDoTempo, type MarcoDoTempo } from "@/components/ui/LinhaDoTempo";
import { CartaoDeApoio } from "@/components/ui/OQueFazerAgora";
import { ParesDeDados } from "@/components/ui/ParesDeDados";
import { SeloDeSituacao, type NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { esperaATriagem, linhaDoCasoDoNucleo } from "@/lib/seguranca-do-paciente/etapas";
import { formatarDataHora } from "@/lib/seguranca-do-paciente/prazos";
import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";
import { CHEGOU_AO_PACIENTE, rotuloDoTurno } from "@/lib/seguranca-do-paciente/notificacao";
import type { NotificacaoExterna, PrazoDoCaso } from "@/lib/seguranca-do-paciente/prazos";
import { MesmoIncidente, type ReferenciaDoCaso, type RelatoDoIncidente } from "./MesmoIncidente";
import {
  AnexosDoCaso,
  ESTADOS,
  EstadoDoCaso,
  formatarData,
  GraveOuMorte,
  ORIGENS,
  QuemNotificou,
  type Caso,
} from "./NotificacoesDoNucleo";
import { PrazosDoCaso } from "./PrazosDoCaso";
import { SeloDaOuvidoria } from "./SeloDaOuvidoria";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

export interface CasoAberto extends Caso {
  justificativa_tecnica?: string | null;
  /** Os prazos congelados na confirmação da triagem (issue #1993). */
  prazos?: PrazoDoCaso[];
  notificacao_externa?: NotificacaoExterna | null;
  /** Só para a Presidência, quem investiga e o Acesso pleno: o servidor decide (issue #2527). */
  paciente?: PacienteDaNotificacao;
  /** Os Dados mínimos que não vieram (issue #2527). */
  dados_minimos?: { faltam: DadoQueFalta[] };
  /** O que a Ouvidoria completou e o que ficou não informado, com o motivo (issue #2369). */
  dados_da_ouvidoria?: DadosDaOuvidoria;
  /** O mesmo incidente (issue #2534): o principal do vinculado e os relatos dos vinculados no principal. */
  caso_principal?: ReferenciaDoCaso | null;
  relatos_do_incidente?: RelatoDoIncidente[];
  /** Só a Presidência e o Acesso pleno vinculam: o servidor decide. */
  pode_vincular?: boolean;
  /** O selo do cabeçalho do caso (issue #2408), pela conta da lista. */
  nivel_do_prazo?: NivelDoPrazo;
  rotulo_do_selo?: string;
  /**
   * O cartão do caso (issue #2408): a faixa confirmada na triagem, a que o
   * agente sugeriu, o tipo do incidente e a linha do tempo da triagem.
   * Opcionais: o backend da versão anterior não os manda.
   */
  faixa?: string | null;
  faixa_sugerida?: string | null;
  categoria?: string | null;
  linha_do_tempo?: MarcoDaTriagem[];
}

interface MarcoDaTriagem {
  marco: "registrada" | "sugestao" | "triagem" | string;
  em: string | null;
  origem?: string | null;
  faixa?: string | null;
  /** Só para quem vê a identidade: a Diretoria recebe sem o nome. */
  quem?: string | null;
}

/** Para onde a volta da faixa leva, no visual novo (issue #2408). */
export interface VoltaDoCaso {
  href: string;
  texto: string;
}

const VOLTA_PADRAO: VoltaDoCaso = { href: "/seguranca-do-paciente/notificacoes", texto: "Notificações" };

/** O selo pelo nível do servidor; o backend da versão anterior deixa cinza. */
function seloDoCaso(caso: CasoAberto): { nivel: NivelDoPrazo; rotulo: string } {
  const estado = ESTADOS[caso.estado] ?? caso.estado;
  return { nivel: caso.nivel_do_prazo ?? 0, rotulo: caso.rotulo_do_selo ?? estado };
}

interface DadosDaOuvidoria {
  completados: Partial<Record<"data" | "setor" | "fato", string>>;
  nao_informados: { campo: string; rotulo: string; motivo: string }[];
}

/** A data do caso. Sem o dia (issue #2531): a data que o ouvidor escreveu na janela, "data no relato" quando o
 * relato traz e ninguém marcou, ou "data não informada" quando o manifestante não informou. */
function quandoDoCaso(caso: CasoAberto): string {
  if (caso.data_ocorrencia) return formatarData(caso.data_ocorrencia);
  const escrita = caso.dados_da_ouvidoria?.completados.data;
  if (escrita) return escrita;
  const estado = caso.dados_minimos?.faltam.find((f) => f.campo === "data")?.estado;
  return estado === "ausente" ? "data no relato" : formatarData(null);
}

const ROTULO_DO_COMPLETADO: Record<string, string> = {
  data: "Data ou período",
  setor: "Setor ou local",
  fato: "Fato",
};

interface PacienteDaNotificacao {
  envolveu: boolean | null;
  nome: string | null;
  /** Vem da Ouvidoria, com o nome (issue #2369). */
  nascimento?: string | null;
  leito: string | null;
  atendimento: string | null;
}

interface DadoQueFalta {
  campo: string;
  rotulo: string;
  estado: "ausente" | "nao_informado";
}

const ESTADO_DO_DADO: Record<DadoQueFalta["estado"], string> = {
  ausente: "ausente",
  nao_informado: "não informado por quem enviou",
};

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</h3>
      <div className="text-sm text-slate-800 leading-relaxed">{children}</div>
    </section>
  );
}

/** O Paciente da notificação, fora do relato (ADR 0119, decisão 2). */
function Paciente({ paciente }: { paciente: PacienteDaNotificacao }) {
  const dados = [
    ["Nome", paciente.nome],
    ["Nascimento", paciente.nascimento ? formatarData(paciente.nascimento) : null],
    ["Leito", paciente.leito],
    ["Atendimento", paciente.atendimento],
  ].filter((par): par is [string, string] => Boolean(par[1]));
  return (
    <div data-testid="paciente-da-notificacao">
      <Bloco titulo="Paciente">
        {paciente.envolveu === false ? (
          <p>Não envolveu paciente.</p>
        ) : paciente.envolveu === null ? (
          <p>Quem enviou não disse se envolveu paciente.</p>
        ) : dados.length === 0 ? (
          <p>Envolveu paciente, sem nome, leito ou atendimento.</p>
        ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3">
            {dados.map(([rotulo, valor]) => (
              <div key={rotulo} className="contents">
                <dt className="text-slate-500">{rotulo}</dt>
                <dd className="break-words">{valor}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-1 text-xs text-slate-500">Só a Presidência, quem investiga e o Acesso pleno veem o paciente.</p>
      </Bloco>
    </div>
  );
}

/** Os Dados mínimos que não vieram, cada um com o estado (ADR 0119, decisão 1). */
function DadosQueFaltam({ faltam }: { faltam: DadoQueFalta[] }) {
  return (
    <section
      data-testid="dados-minimos-que-faltam"
      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 space-y-1"
    >
      <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-800">Falta dos dados mínimos</h3>
      <ul className="text-sm text-amber-900 list-disc pl-5">
        {faltam.map((dado) => (
          <li key={dado.campo}>{`${dado.rotulo}: ${ESTADO_DO_DADO[dado.estado] ?? dado.estado}`}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Os Dados mínimos com que a Ouvidoria encaminhou o caso (ADR 0125, decisão
 * 4): o que o ouvidor completou e o que ficou não informado pelo manifestante,
 * com o motivo, para o Núcleo saber o que não adianta perguntar de novo.
 */
function DadosDaOuvidoriaNoCaso({ dados }: { dados: DadosDaOuvidoria }) {
  const completados = Object.entries(dados.completados).filter(([, valor]) => Boolean(valor));
  return (
    <div data-testid="dados-da-ouvidoria" className="space-y-3">
      {dados.nao_informados.length > 0 && (
        <Bloco titulo="Não informado pelo manifestante">
          <ul className="list-disc pl-5">
            {dados.nao_informados.map((item) => (
              <li key={item.campo}>{`${item.rotulo}: ${item.motivo}`}</li>
            ))}
          </ul>
        </Bloco>
      )}
      {completados.length > 0 && (
        <Bloco titulo="Completado pela Ouvidoria">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3">
            {completados.map(([campo, valor]) => (
              <div key={campo} className="contents">
                <dt className="text-slate-500">{ROTULO_DO_COMPLETADO[campo] ?? campo}</dt>
                <dd className="whitespace-pre-wrap break-words">{valor}</dd>
              </div>
            ))}
          </dl>
        </Bloco>
      )}
    </div>
  );
}

/**
 * Um caso do Núcleo aberto (issue #1997). É a tela que o e-mail de ciência
 * da Ouvidoria abre, com login, e abrir o caso que veio dela já marca o
 * Recebido na Ouvidoria: quem marca é o servidor, ao entregar o caso.
 */
export function CasoDoNucleo({ id, voltar = VOLTA_PADRAO }: { id: string; voltar?: VoltaDoCaso }) {
  const visualNovo = useVisualNovo();
  const { participante } = useCurrentParticipante();
  const podeTriar = participante?.recursos_nsp?.includes("triagem") ?? false;
  const [caso, setCaso] = useState<CasoAberto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let vivo = true;
    chamarNsp<CasoAberto>(`/api/nsp/notificacoes/${encodeURIComponent(id)}`)
      .then((corpo) => vivo && setCaso(corpo))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [id, versao]);

  // No visual novo, enquanto o caso não chega, a volta e o cartão com o
  // título genérico (issue #2408).
  if (visualNovo && (erro || caso === null)) {
    return (
      <div data-pagina-do-caso="" className="min-w-0">
        <CabecalhoDoCaso voltar={voltar} titulo="Caso" />
        <div style={{ marginTop: "var(--espaco-4)" }}>
          {erro ? (
            <Aviso estado="critico">{erro}</Aviso>
          ) : (
            <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />
          )}
        </div>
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
  if (caso === null) {
    return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;
  }

  const chegou = CHEGOU_AO_PACIENTE.find((c) => c.valor === caso.chegou_ao_paciente)?.rotulo;
  const turno = rotuloDoTurno(caso.turno);
  // O que a main trouxe ao caso (dados mínimos, mesmo incidente, paciente e
  // o que a Ouvidoria completou), nos dois visuais.
  const dadosQueFaltam = caso.dados_minimos && caso.dados_minimos.faltam.length > 0 && (
    <DadosQueFaltam faltam={caso.dados_minimos.faltam} />
  );
  const doIncidenteAoPaciente = (
    <>
      <MesmoIncidente
        casoId={caso.id}
        principal={caso.caso_principal ?? null}
        relatos={caso.relatos_do_incidente ?? []}
        podeVincular={caso.pode_vincular ?? false}
        aoMudar={() => setVersao((v) => v + 1)}
      />

      {caso.paciente && <Paciente paciente={caso.paciente} />}

      {caso.dados_da_ouvidoria &&
        (caso.dados_da_ouvidoria.nao_informados.length > 0 ||
          Object.values(caso.dados_da_ouvidoria.completados).some(Boolean)) && (
          <DadosDaOuvidoriaNoCaso dados={caso.dados_da_ouvidoria} />
        )}
    </>
  );

  if (visualNovo) {
    return (
      <CasoDoNucleoNoVisualNovo
        caso={caso}
        voltar={voltar}
        podeTriar={podeTriar}
        antes={dadosQueFaltam}
        depois={doIncidenteAoPaciente}
      />
    );
  }
  return (
    <article className={`${CARTAO} px-4 py-4 md:px-6 md:py-5 space-y-4`}>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold text-slate-900 tabular-nums">{caso.protocolo}</h2>
          <EstadoDoCaso estado={caso.estado} />
          {caso.origem === "ouvidoria" ? (
            <SeloDaOuvidoria estado={caso.ouvidoria?.estado ?? null} />
          ) : (
            <span className="text-xs text-slate-500">{ORIGENS[caso.origem] ?? caso.origem}</span>
          )}
          {caso.grave_ou_morte && <GraveOuMorte />}
        </div>
        <p className="text-sm text-slate-600">
          <span>{caso.setor ?? "Setor não informado"}</span>
          {`, ${quandoDoCaso(caso)}`}
          {turno ? `, ${turno.toLowerCase()}` : ""}
          {chegou ? `. ${chegou}.` : "."}
        </p>
        <QuemNotificou caso={caso} />
        {/* Com o visual novo, os anexos saem da lista e ficam aqui (issue #2409). */}
        {visualNovo && <AnexosDoCaso caso={caso} />}
      </header>

      {dadosQueFaltam}

      <PrazosDoCaso prazos={caso.prazos ?? []} notificacaoExterna={caso.notificacao_externa ?? null} />

      <Bloco titulo="O que aconteceu">
        <p className="whitespace-pre-wrap break-words">{caso.relato}</p>
      </Bloco>

      {doIncidenteAoPaciente}

      {caso.justificativa_tecnica && (
        <Bloco titulo="O que a Ouvidoria apurou">
          <p className="whitespace-pre-wrap break-words">{caso.justificativa_tecnica}</p>
        </Bloco>
      )}
    </article>
  );
}

/** O nome da faixa, pelo verbete Faixa (A a E) do `CONTEXT.md`. */
const NOME_DA_FAIXA: Record<string, string> = {
  A: "Óbito ou evento que nunca deveria ocorrer",
  B: "Dano grave",
  C: "Dano moderado",
  D: "Dano leve ou sem dano",
  E: "Quase erro ou circunstância de risco",
};

function ehLetra(faixa: string | null | undefined): faixa is LetraDaGravidade {
  return faixa === "A" || faixa === "B" || faixa === "C" || faixa === "D" || faixa === "E";
}

/** Há quanto tempo, em palavras: "há 20 horas", "há 3 dias". */
function haQuanto(iso: string | null | undefined, agora: Date = new Date()): string {
  if (!iso) return "";
  const quando = new Date(iso);
  if (Number.isNaN(quando.getTime())) return "";
  const minutos = Math.max(0, Math.floor((agora.getTime() - quando.getTime()) / 60_000));
  if (minutos < 60) return minutos <= 1 ? "há 1 minuto" : `há ${minutos} minutos`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return horas === 1 ? "há 1 hora" : `há ${horas} horas`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? "há 1 dia" : `há ${dias} dias`;
}

/** O detalhe do cartão: onde, há quanto tempo e a faixa. */
function detalheDoCaso(caso: CasoAberto): string {
  const onde = caso.leito_ou_atendimento || caso.setor || "Local não informado";
  const faixa = caso.faixa
    ? `faixa ${caso.faixa}, ${(NOME_DA_FAIXA[caso.faixa] ?? "").toLowerCase()}`.replace(/, $/, "")
    : caso.faixa_sugerida
      ? `faixa sugerida ${caso.faixa_sugerida}, aguardando confirmação`
      : "aguardando a triagem";
  const ha = haQuanto(caso.criado_em);
  return [onde, ha ? `registrado ${ha}` : null, faixa].filter(Boolean).join(" · ");
}

/** Quem notificou, com o mesmo corte de hoje: o servidor decide quem vê. */
function quemNotificou(caso: CasoAberto): string {
  if (caso.origem === "ouvidoria") return "Da Ouvidoria, sem quem manifestou";
  if (caso.notificante === undefined) return "Visível só para a Presidência e o Acesso pleno";
  if (caso.anonimo || !caso.notificante) return "Anônimo";
  const { nome, contato } = caso.notificante;
  return `${nome ?? "Pessoa sem nome"}${contato ? ` (${contato})` : ""}`;
}

/** A linha do tempo da triagem, com o passo que falta quando ainda falta. */
function marcosDoCaso(caso: CasoAberto): MarcoDoTempo[] {
  const marcos: MarcoDoTempo[] = (caso.linha_do_tempo ?? []).map((m) => {
    if (m.marco === "registrada") {
      const origem = m.origem ? (ORIGENS[m.origem] ?? m.origem) : null;
      return { titulo: "Notificação registrada", quando: [haQuanto(m.em), origem].filter(Boolean).join(" · "), estado: "feito" };
    }
    if (m.marco === "sugestao") {
      return { titulo: `Agente sugeriu a faixa ${m.faixa ?? ""}`.trim(), quando: m.em ? formatarDataHora(m.em) : "", estado: "feito" };
    }
    return {
      titulo: `Triagem confirmada na faixa ${m.faixa ?? ""}`.trim(),
      quando: [m.em ? formatarDataHora(m.em) : null, m.quem ? `por ${m.quem}` : null].filter(Boolean).join(" · "),
      estado: "feito",
    };
  });
  if (esperaATriagem(caso.estado) && !caso.faixa) {
    marcos.push({ titulo: "Aguardando a triagem", quando: "Presidência", estado: "agora" });
  }
  return marcos;
}

const UNIDADE_POR_EXTENSO: Record<string, string> = {
  horas_corridas: "horas corridas",
  horas_uteis: "horas úteis",
  dias_corridos: "dias corridos",
  dias_uteis: "dias úteis",
};

/** A regra do prazo numa linha: "72 horas corridas", "Prazo interno". */
function regraDoPrazo(prazo: PrazoDoCaso): string {
  const unidade = UNIDADE_POR_EXTENSO[prazo.unidade];
  const tipo = prazo.tipo === "legal" ? "Prazo legal" : "Prazo interno";
  return unidade ? `${prazo.valor} ${unidade}` : tipo;
}

/**
 * O selo de cada prazo do caso, pela mesma régua do Nível do prazo: vencido,
 * vence hoje, vence em até dois dias, no prazo.
 */
function seloDoPrazo(prazo: PrazoDoCaso, agora: Date = new Date()): { nivel: NivelDoPrazo; rotulo: string } {
  const vence = new Date(prazo.vence_em);
  const quando = formatarDataHora(prazo.vence_em);
  if (vence.getTime() < agora.getTime()) return { nivel: 5, rotulo: `Venceu ${quando}` };
  const mesmoDia = vence.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) ===
    agora.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  if (mesmoDia) return { nivel: 4, rotulo: "Vence hoje" };
  const dias = (vence.getTime() - agora.getTime()) / 86_400_000;
  return { nivel: dias <= 2 ? 3 : 2, rotulo: `Vence ${quando}` };
}

/**
 * O caso do Núcleo no visual novo (issue #2408), igual ao site de
 * referência: o cartão do caso com a marca da faixa, o selo, a origem e o
 * "Grave ou houve morte" na linha de cima, a ação de triar à direita, o
 * título "protocolo · tipo do incidente", o detalhe e as etapas. Embaixo, o
 * que aconteceu e, na lateral, os prazos e a notificação externa. Sem o
 * quadro "O que fazer agora", como na referência.
 */
function CasoDoNucleoNoVisualNovo({
  caso,
  voltar,
  podeTriar,
  antes,
  depois,
}: {
  caso: CasoAberto;
  voltar: VoltaDoCaso;
  podeTriar: boolean;
  /** Os Dados mínimos que faltam, acima do cartão. */
  antes?: ReactNode;
  /** O mesmo incidente, o paciente e o que a Ouvidoria completou, abaixo do cartão. */
  depois?: ReactNode;
}) {
  const linha = linhaDoCasoDoNucleo(caso.estado);
  const letra = caso.faixa ?? caso.faixa_sugerida;
  const titulo = caso.categoria ? `${caso.protocolo} · ${caso.categoria}` : caso.protocolo;
  const chegou = CHEGOU_AO_PACIENTE.find((c) => c.valor === caso.chegou_ao_paciente)?.rotulo;
  const prazos = caso.prazos ?? [];

  return (
    <div data-pagina-do-caso="" className="min-w-0">
      <CabecalhoDoCaso
        voltar={voltar}
        titulo={titulo}
        tituloEhConteudo
        etiquetas={
          <>
            {ehLetra(letra) ? <Gravidade letra={letra} /> : null}
            <SeloDeSituacao nivel={seloDoCaso(caso).nivel} rotulo={seloDoCaso(caso).rotulo} />
            {caso.origem === "ouvidoria" ? (
              <SeloDaOuvidoria estado={caso.ouvidoria?.estado ?? null} />
            ) : (
              <Etiqueta>{ORIGENS[caso.origem] ?? caso.origem}</Etiqueta>
            )}
            {caso.grave_ou_morte ? <Etiqueta tom="critico">Grave ou houve morte</Etiqueta> : null}
          </>
        }
        acoes={
          podeTriar && esperaATriagem(caso.estado) ? (
            <Link
              href={`/seguranca-do-paciente/notificacoes/${encodeURIComponent(caso.id)}/triagem`}
              data-variante="cheio"
              className={classeDoBotao({ variante: "cheio" })}
            >
              Triar este caso
            </Link>
          ) : undefined
        }
        detalhe={detalheDoCaso(caso)}
        etapas={etapasPelaPosicao(linha.rotulos, linha.atual)}
      />
      <LeiauteDoCaso
        principal={
          <div className="min-w-0 space-y-4">
          {antes}
          <CartaoDoCaso rotulo="O que aconteceu">
            <h2 style={TITULO_DO_BLOCO}>O que aconteceu</h2>
            <p className="whitespace-pre-wrap break-words" style={RELATO}>
              {caso.relato}
            </p>
            <div style={{ marginTop: "var(--espaco-4)" }}>
              <ParesDeDados
                pares={[
                  { rotulo: "Onde", valor: caso.leito_ou_atendimento || caso.setor || "Não informado" },
                  { rotulo: "O paciente foi atingido?", valor: chegou ?? "Não informado" },
                  { rotulo: "Quem notificou", valor: quemNotificou(caso) },
                ]}
              />
            </div>
            {caso.anexos?.length ? (
              <>
                <h3 style={TITULO_DA_PARTE}>Anexos</h3>
                <AnexosDoCaso caso={caso} />
              </>
            ) : null}
            <h3 style={TITULO_DA_PARTE}>Linha do tempo</h3>
            <LinhaDoTempo rotulo="Linha do tempo" marcos={marcosDoCaso(caso)} />
            {caso.justificativa_tecnica ? (
              <>
                <h3 style={TITULO_DA_PARTE}>O que a Ouvidoria apurou</h3>
                <p className="whitespace-pre-wrap break-words" style={{ font: "var(--texto-corpo)", margin: 0 }}>
                  {caso.justificativa_tecnica}
                </p>
              </>
            ) : null}
          </CartaoDoCaso>
          {depois}
          </div>
        }
        lateral={
          <>
            <CartaoDeApoio rotulo="Prazos" titulo>
              {prazos.length === 0 ? (
                <p style={LEGENDA}>Os prazos começam a correr na confirmação da triagem.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-(--espaco-4) p-0">
                  {prazos.map((prazo) => {
                    const selo = seloDoPrazo(prazo);
                    return (
                      <li key={prazo.marco} className="min-w-0">
                        <span style={{ display: "block", font: "var(--texto-corpo)", color: "var(--cor-texto-titulo)" }}>
                          {prazo.rotulo}
                        </span>
                        {/* A etiqueta Legal ou Interno do #2409, ao lado da regra do prazo. */}
                        <span className="flex flex-wrap items-center gap-(--espaco-2)" style={LEGENDA}>
                          <Etiqueta tom={prazo.tipo === "legal" ? "critico" : "neutro"}>
                            {prazo.tipo === "legal" ? "Legal" : "Interno"}
                          </Etiqueta>
                          <span>{regraDoPrazo(prazo)}</span>
                        </span>
                        <div style={{ marginTop: "var(--espaco-2)" }}>
                          <SeloDeSituacao nivel={selo.nivel} rotulo={selo.rotulo} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p style={{ ...LEGENDA, marginTop: "var(--espaco-4)" }}>Prazo legal não pausa e não muda pela tela.</p>
            </CartaoDeApoio>
            {caso.notificacao_externa ? (
              <CartaoDeApoio
                rotulo="Notificação externa"
                titulo
                texto={`Destino: ${caso.notificacao_externa.rotulo}, até ${formatarDataHora(
                  caso.notificacao_externa.prazo_legal,
                )}. O app prepara o texto; quem envia é a Presidência.`}
              />
            ) : null}
          </>
        }
      />
    </div>
  );
}

const TITULO_DO_BLOCO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

const TITULO_DA_PARTE: CSSProperties = {
  margin: "var(--espaco-5) 0 var(--espaco-3)",
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

const RELATO: CSSProperties = {
  margin: "var(--espaco-4) 0 0",
  padding: "var(--espaco-4)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie-rebaixada)",
  font: "var(--texto-leitura)",
  color: "var(--cor-texto-titulo)",
};

const LEGENDA: CSSProperties = {
  margin: 0,
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
};
