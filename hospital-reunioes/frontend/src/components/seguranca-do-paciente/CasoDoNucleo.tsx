"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";
import { CHEGOU_AO_PACIENTE, rotuloDoTurno } from "@/lib/seguranca-do-paciente/notificacao";
import type { NotificacaoExterna, PrazoDoCaso } from "@/lib/seguranca-do-paciente/prazos";
import { MesmoIncidente, type ReferenciaDoCaso, type RelatoDoIncidente } from "./MesmoIncidente";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import {
  AnexosDoCaso,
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

interface CasoAberto extends Caso {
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
export function CasoDoNucleo({ id }: { id: string }) {
  const [caso, setCaso] = useState<CasoAberto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const visualNovo = useVisualNovo();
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

      {caso.dados_minimos && caso.dados_minimos.faltam.length > 0 && (
        <DadosQueFaltam faltam={caso.dados_minimos.faltam} />
      )}

      <PrazosDoCaso prazos={caso.prazos ?? []} notificacaoExterna={caso.notificacao_externa ?? null} />

      <Bloco titulo="O que aconteceu">
        <p className="whitespace-pre-wrap break-words">{caso.relato}</p>
      </Bloco>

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

      {caso.justificativa_tecnica && (
        <Bloco titulo="O que a Ouvidoria apurou">
          <p className="whitespace-pre-wrap break-words">{caso.justificativa_tecnica}</p>
        </Bloco>
      )}
    </article>
  );
}
