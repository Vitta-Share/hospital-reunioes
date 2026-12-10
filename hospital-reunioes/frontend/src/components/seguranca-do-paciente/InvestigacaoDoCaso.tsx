"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { Select } from "@/components/ui/Select";
import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";
const ROTULO = "text-xs uppercase tracking-wide text-slate-500";
const CAMPO = "block w-full min-h-[44px] rounded-xl border border-border px-3 py-2 text-sm";

type Roteiro = Record<"o_que_apurar" | "o_que_reunir" | "cronologia" | "fatores_a_investigar", string[]>;

interface TipoDoNotivisa {
  nome: string;
  sublista: { pergunta: string; opcoes: string[]; multipla: boolean }[];
}

interface CampoDoBloco {
  pergunta: string;
  opcoes: string[];
  quando: [string, string] | null;
}

interface SecaoCompleta {
  numero: number;
  titulo: string;
  campos: { rotulo: string; grupo: string | null; opcoes: string[] }[];
}

type Sublista = Record<string, string | string[]>;

export interface Retorno {
  paciente?: { nome?: string; atendimento?: string; leito?: string };
  tipo?: string;
  sublista?: Sublista;
  bloco_do_tipo?: Record<string, string>;
  fatores_contribuintes?: string;
  acao_imediata?: string;
  secoes?: Record<string, Record<string, string[]>>;
}

export interface Investigacao {
  protocolo: string;
  relato: string;
  setor: string | null;
  data_ocorrencia: string | null;
  papel: "investigador" | "colaborador";
  pode_concluir: boolean;
  faixa_da_designacao: string;
  paciente?: {
    nome: string | null;
    leito: string | null;
    atendimento: string | null;
    envolveu: boolean | null;
  };
  roteiro: Roteiro | null;
  perguntas_de_esclarecimento: string[];
  retorno: Retorno;
  notivisa: { tipo: string | null; sublista: Sublista; destino: string | null };
  exige_secoes_completas: boolean;
  concluida_em: string | null;
  /** A Presidência devolveu a investigação concluída (issue #2538). */
  devolucao?: { em: string; motivo: string } | null;
  opcoes: {
    tipos: TipoDoNotivisa[];
    blocos: Record<string, CampoDoBloco[]>;
    secoes: SecaoCompleta[];
  };
}

const PARTES_DO_ROTEIRO: [keyof Roteiro, string][] = [
  ["o_que_apurar", "O que apurar"],
  ["o_que_reunir", "O que reunir"],
  ["cronologia", "Primeira cronologia"],
  ["fatores_a_investigar", "Fatores a investigar"],
];

function RoteiroDoAgente({ roteiro }: { roteiro: Roteiro | null }) {
  if (!roteiro) {
    return (
      <p className="text-sm text-slate-500">
        O roteiro do agente não está disponível. A investigação segue sem ele.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {PARTES_DO_ROTEIRO.map(([chave, titulo]) => (
        <div key={chave} className="space-y-1">
          <h4 className="text-sm text-slate-900">{titulo}</h4>
          <ul className="list-disc pl-5 space-y-0.5">
            {roteiro[chave].map((item) => (
              <li key={item} className="text-sm text-slate-700">
                {item}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Marcacoes({
  rotulo,
  opcoes,
  marcadas,
  aoMudar,
}: {
  rotulo: string;
  opcoes: string[];
  marcadas: string[];
  aoMudar: (marcadas: string[]) => void;
}) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm text-slate-800">{rotulo}</legend>
      {opcoes.map((opcao) => (
        <label key={opcao} className="flex items-start gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-1"
            checked={marcadas.includes(opcao)}
            onChange={(e) =>
              aoMudar(e.target.checked ? [...marcadas, opcao] : marcadas.filter((m) => m !== opcao))
            }
          />
          {opcao}
        </label>
      ))}
    </fieldset>
  );
}

/**
 * A investigação, para quem foi designado ou colabora (issues #2536 e
 * #2537). Abre só com login: o e-mail traz apenas o link, e o servidor recusa
 * quem a designação não aponta. Mostra o roteiro do agente (ou avisa que não
 * há), as perguntas de esclarecimento da triagem e o retorno em camadas: o
 * mínimo em todo caso e as seções 5 a 10 quando exigidas. Só quem investiga
 * conclui. Ao concluir, o agente revisa (issue #2538): insuficiente mostra os
 * motivos, e a pessoa corrige ou conclui assim mesmo.
 */
export function InvestigacaoDoCaso({ id }: { id: string }) {
  const [caso, setCaso] = useState<Investigacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [retorno, setRetorno] = useState<Retorno>({});
  const [enviando, setEnviando] = useState(false);
  const [erroDoRetorno, setErroDoRetorno] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [concluida, setConcluida] = useState(false);
  const [motivosDoAviso, setMotivosDoAviso] = useState<string[] | null>(null);

  useEffect(() => {
    let vivo = true;
    chamarNsp<Investigacao>(`/api/nsp/investigacoes/${encodeURIComponent(id)}`)
      .then((corpo) => {
        if (!vivo) return;
        setCaso(corpo);
        const gravado = corpo.retorno ?? {};
        const vaiAoNotivisa = (corpo.notivisa?.destino ?? "notivisa") === "notivisa";
        setRetorno(
          vaiAoNotivisa && !gravado.tipo && corpo.notivisa?.tipo
            ? { ...gravado, tipo: corpo.notivisa.tipo, sublista: corpo.notivisa.sublista ?? {} }
            : gravado,
        );
      })
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [id]);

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

  const paciente = caso.paciente;
  const dadosDoPaciente = [paciente?.nome, paciente?.leito, paciente?.atendimento].filter(Boolean).join(", ");
  const fechada = concluida || Boolean(caso.concluida_em);
  const vaiAoNotivisa = (caso.notivisa?.destino ?? "notivisa") === "notivisa";
  const tipo = caso.opcoes.tipos.find((t) => t.nome === retorno.tipo);
  const sublista = retorno.sublista ?? {};
  const bloco = (caso.opcoes.blocos[retorno.tipo ?? ""] ?? []).filter(
    (c) => !c.quando || sublista[c.quando[0]] === c.quando[1],
  );

  function mudar(campos: Partial<Retorno>) {
    setRetorno((antes) => ({ ...antes, ...campos }));
  }

  async function enviar(concluir: boolean, assimMesmo = false) {
    setEnviando(true);
    setErroDoRetorno(null);
    setAviso(null);
    try {
      const resposta = await chamarNsp<{ concluida?: boolean; revisao?: { veredito: string; motivos: string[] } }>(
        `/api/nsp/investigacoes/${encodeURIComponent(id)}/${concluir ? "conclusao" : "retorno"}`,
        {
          method: concluir ? "POST" : "PUT",
          body: concluir ? { retorno, concluir_assim_mesmo: assimMesmo } : { retorno },
        },
      );
      if (!concluir) setAviso("Rascunho gravado.");
      else if (resposta?.concluida === false) setMotivosDoAviso(resposta.revisao?.motivos ?? []);
      else {
        setMotivosDoAviso(null);
        setConcluida(true);
      }
    } catch (e) {
      setErroDoRetorno((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-4">
      <article className={`${CARTAO} px-4 py-4 md:px-6 md:py-5 space-y-4`}>
        <header className="space-y-1">
          <h2 className="text-lg text-slate-900 tabular-nums">{caso.protocolo}</h2>
          <p className="text-sm text-slate-600">
            {`Faixa ${caso.faixa_da_designacao}. ${caso.setor ?? "Setor não informado"}.`}
          </p>
          <p className="text-sm text-slate-700">
            {caso.papel === "investigador"
              ? "Você investiga este caso."
              : "Você colabora nesta investigação. Quem conclui é quem foi designado."}
          </p>
        </header>
        <section className="space-y-1">
          <h3 className={ROTULO}>O que aconteceu</h3>
          <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">{caso.relato}</p>
        </section>
        {paciente && (
          <section className="space-y-1">
            <h3 className={ROTULO}>Paciente</h3>
            <p className="text-sm text-slate-800">
              {paciente.envolveu === false
                ? "Não envolveu paciente."
                : dadosDoPaciente || "Sem nome, leito ou atendimento."}
            </p>
          </section>
        )}
      </article>

      <section aria-label="Roteiro" className={`${CARTAO} px-4 py-4 md:px-6 md:py-5 space-y-3`}>
        <h3 className={ROTULO}>Roteiro do agente</h3>
        <RoteiroDoAgente roteiro={caso.roteiro} />
        {caso.perguntas_de_esclarecimento.length > 0 && (
          <div className="space-y-1">
            <h4 className="text-sm text-slate-900">Perguntas de esclarecimento da triagem</h4>
            <ul className="list-disc pl-5 space-y-0.5">
              {caso.perguntas_de_esclarecimento.map((p) => (
                <li key={p} className="text-sm text-slate-700">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-label="Retorno" className={`${CARTAO} px-4 py-4 md:px-6 md:py-5 space-y-4`}>
        <h3 className={ROTULO}>Retorno da investigação</h3>
        {fechada ? (
          <p role="status" className="text-sm text-emerald-700">
            Investigação concluída.
          </p>
        ) : (
          <>
            {caso.devolucao && (
              <p role="status" className="text-sm text-amber-800">
                {`A Presidência devolveu esta investigação: ${caso.devolucao.motivo}`}
              </p>
            )}
            {paciente?.envolveu !== false && (
              <fieldset className="space-y-2">
                <legend className="text-sm text-slate-900">Paciente tirado do prontuário</legend>
                {(
                  [
                    ["nome", "Nome do paciente"],
                    ["atendimento", "Número do atendimento"],
                    ["leito", "Leito"],
                  ] as const
                ).map(([chave, rotulo]) => (
                  <label key={chave} className="block space-y-1">
                    <span className="text-sm text-slate-700">{rotulo}</span>
                    <input
                      value={retorno.paciente?.[chave] ?? ""}
                      onChange={(e) => mudar({ paciente: { ...retorno.paciente, [chave]: e.target.value } })}
                      maxLength={200}
                      className={CAMPO}
                    />
                  </label>
                ))}
              </fieldset>
            )}

            {vaiAoNotivisa && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor={`tipo-${id}`} className="text-sm text-slate-900">
                    Tipo do Notivisa
                  </label>
                  <Select
                    id={`tipo-${id}`}
                    value={retorno.tipo ?? ""}
                    onChange={(valor) => mudar({ tipo: valor, sublista: {}, bloco_do_tipo: {} })}
                    options={[
                      { value: "", label: "Escolha o tipo" },
                      ...caso.opcoes.tipos.map((t) => ({ value: t.nome, label: t.nome })),
                    ]}
                  />
                </div>
                {tipo?.sublista.map((campo) =>
                  campo.multipla ? (
                    <Marcacoes
                      key={campo.pergunta}
                      rotulo={campo.pergunta}
                      opcoes={campo.opcoes}
                      marcadas={(sublista[campo.pergunta] as string[] | undefined) ?? []}
                      aoMudar={(marcadas) => mudar({ sublista: { ...sublista, [campo.pergunta]: marcadas } })}
                    />
                  ) : (
                    <div key={campo.pergunta} className="space-y-1">
                      <span className="text-sm text-slate-800">{campo.pergunta}</span>
                      <Select
                        aria-label={campo.pergunta}
                        value={(sublista[campo.pergunta] as string | undefined) ?? ""}
                        onChange={(valor) => {
                          const nova = { ...sublista };
                          if (valor) nova[campo.pergunta] = valor;
                          else delete nova[campo.pergunta];
                          mudar({ sublista: nova });
                        }}
                        options={[{ value: "", label: "Sem resposta" }, ...campo.opcoes.map((o) => ({ value: o, label: o }))]}
                      />
                    </div>
                  ),
                )}
                {bloco.map((campo) => (
                  <div key={campo.pergunta} className="space-y-1">
                    {campo.opcoes.length ? (
                      <>
                        <span className="text-sm text-slate-800">{campo.pergunta}</span>
                        <Select
                          aria-label={campo.pergunta}
                          value={retorno.bloco_do_tipo?.[campo.pergunta] ?? ""}
                          onChange={(valor) =>
                            mudar({ bloco_do_tipo: { ...retorno.bloco_do_tipo, [campo.pergunta]: valor } })
                          }
                          options={[
                            { value: "", label: "Sem resposta" },
                            ...campo.opcoes.map((o) => ({ value: o, label: o })),
                          ]}
                        />
                      </>
                    ) : (
                      <label className="block space-y-1">
                        <span className="text-sm text-slate-800">{campo.pergunta}</span>
                        <input
                          value={retorno.bloco_do_tipo?.[campo.pergunta] ?? ""}
                          onChange={(e) =>
                            mudar({ bloco_do_tipo: { ...retorno.bloco_do_tipo, [campo.pergunta]: e.target.value } })
                          }
                          maxLength={200}
                          className={CAMPO}
                        />
                      </label>
                    )}
                  </div>
                ))}
              </div>
            )}

            {(
              [
                ["fatores_contribuintes", "Fatores contribuintes"],
                ["acao_imediata", "Ação imediata"],
              ] as const
            ).map(([chave, rotulo]) => (
              <label key={chave} className="block space-y-1">
                <span className="text-sm text-slate-900">{rotulo}</span>
                <textarea
                  value={retorno[chave] ?? ""}
                  onChange={(e) => mudar({ [chave]: e.target.value })}
                  maxLength={4000}
                  rows={3}
                  className={CAMPO}
                />
              </label>
            ))}

            {caso.exige_secoes_completas && (
              <div className="space-y-4">
                <p className="text-sm text-slate-700">
                  Este caso pede as seções 5 a 10 do Notivisa completas: marque ao menos uma opção em cada seção.
                </p>
                {caso.opcoes.secoes.map((secao) => (
                  <section key={secao.numero} aria-label={`${secao.numero}. ${secao.titulo}`} className="space-y-2">
                    <h4 className="text-sm text-slate-900">{`${secao.numero}. ${secao.titulo}`}</h4>
                    {secao.campos.map((campo) => {
                      const daSecao = retorno.secoes?.[String(secao.numero)] ?? {};
                      return (
                        <Marcacoes
                          key={campo.rotulo}
                          rotulo={campo.grupo ? `${campo.grupo}: ${campo.rotulo}` : campo.rotulo}
                          opcoes={campo.opcoes}
                          marcadas={daSecao[campo.rotulo] ?? []}
                          aoMudar={(marcadas) =>
                            mudar({
                              secoes: {
                                ...retorno.secoes,
                                [String(secao.numero)]: { ...daSecao, [campo.rotulo]: marcadas },
                              },
                            })
                          }
                        />
                      );
                    })}
                  </section>
                ))}
              </div>
            )}

            {erroDoRetorno && (
              <p role="alert" className="text-sm text-red-700">
                {erroDoRetorno}
              </p>
            )}
            {aviso && (
              <p role="status" className="text-sm text-emerald-700">
                {aviso}
              </p>
            )}
            {motivosDoAviso && (
              <section
                aria-label="Revisão do agente"
                className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3"
              >
                <p className="text-sm text-amber-900">O agente achou o retorno insuficiente:</p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {motivosDoAviso.map((motivo) => (
                    <li key={motivo} className="text-sm text-amber-900">
                      {motivo}
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-amber-900">Quer corrigir antes de concluir?</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setMotivosDoAviso(null)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 py-2 text-sm text-white hover:bg-primary/90"
                  >
                    Corrigir
                  </button>
                  <button
                    type="button"
                    onClick={() => enviar(true, true)}
                    disabled={enviando}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-white px-5 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Concluir assim mesmo
                  </button>
                </div>
              </section>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => enviar(false)}
                disabled={enviando}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-5 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Gravar rascunho
              </button>
              {caso.pode_concluir && (
                <button
                  type="button"
                  onClick={() => enviar(true)}
                  disabled={enviando}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm text-white hover:bg-primary/90 disabled:opacity-50"
                >
                  {enviando && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                  Concluir a investigação
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
