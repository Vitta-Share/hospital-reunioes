"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, FileText, Image as IconeDeFoto, Inbox, Loader2 } from "lucide-react";

import { tamanhoLegivel } from "@/lib/seguranca-do-paciente/anexos";
import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";
import { createClient } from "@/lib/supabase/client";
import { Etiqueta, type TomDaEtiqueta } from "@/components/ui/Etiqueta";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { CHEGOU_AO_PACIENTE, rotuloDoTurno } from "@/lib/seguranca-do-paciente/notificacao";
import { ListaDasNotificacoes } from "./ListaDasNotificacoes";
import { SeloDaOuvidoria } from "./SeloDaOuvidoria";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

/**
 * A pílula do visual de sempre. O raio de 12 px, numa pílula de uma linha,
 * desenha a mesma ponta redonda de antes, sem a classe da ponta totalmente
 * redonda, que o design system reserva ao avatar (issue #2409, ADR 0118).
 */
const PILULA = "rounded-3xl px-2 py-0.5 text-xs font-semibold";

/**
 * O estado do caso ("Recebida", "Classificada"). Com o visual novo, é a
 * etiqueta neutra do design system: atributo não é selo (`PLATAFORMA.md` 4.3).
 */
export function EstadoDoCaso({ estado }: { estado: string }) {
  const rotulo = ESTADOS[estado] ?? estado;
  if (useVisualNovo()) return <Etiqueta>{rotulo}</Etiqueta>;
  return <span className={`${PILULA} bg-slate-100 text-slate-700`}>{rotulo}</span>;
}

/** O "Grave ou houve morte" de quem notificou: com o visual novo, o tom claro do crítico. */
export function GraveOuMorte() {
  if (useVisualNovo()) return <Etiqueta tom="critico">Grave ou houve morte</Etiqueta>;
  return <span className={`${PILULA} bg-red-100 text-red-700`}>Grave ou houve morte</span>;
}

export interface Caso {
  id: string;
  protocolo: string;
  estado: string;
  origem: string;
  relato: string;
  leito_ou_atendimento: string | null;
  setor: string | null;
  data_ocorrencia: string | null;
  turno: string | null;
  chegou_ao_paciente: string | null;
  grave_ou_morte: boolean | null;
  criado_em: string;
  /** Só para a Presidência e o Acesso pleno: o servidor decide. */
  anonimo?: boolean;
  notificante?: { nome: string | null; contato: string | null } | null;
  /** Só no caso que veio da Ouvidoria: o estado da manifestação (issue #1997). */
  ouvidoria?: { estado: string | null };
  /** Os arquivos que vieram com a notificação (issue #1988), sem o nome original. */
  anexos?: Anexo[];
  /** O Nível do prazo do prazo mais próximo, calculado pelo servidor (issue #2389). */
  nivel_do_prazo?: number | null;
  /** O que o selo diz, também do servidor ("Vencido há 2 dias"). */
  rotulo_do_selo?: string | null;
  /** O prazo mais próximo do caso, nulo antes da triagem: dá a ordem da fila. */
  prazo_mais_proximo?: { marco: string; rotulo: string; vence_em: string } | null;
  /** O encaminhamento da notificação externa (issue #2533), quando há. */
  encaminhamento_externo?: EncaminhamentoExterno | null;
}

export interface EncaminhamentoExterno {
  id: string;
  rotulo: string;
  sistema: string;
  status: "enviado" | "ok" | "atrasado";
  numero: string | null;
}

const COR_DO_STATUS: Record<EncaminhamentoExterno["status"], string> = {
  enviado: "bg-slate-100 text-slate-700",
  ok: "bg-emerald-100 text-emerald-800",
  atrasado: "bg-red-100 text-red-700",
};

/** O tom da etiqueta do status no visual novo (issue #2409). */
const TOM_DO_STATUS: Record<EncaminhamentoExterno["status"], TomDaEtiqueta> = {
  enviado: "neutro",
  ok: "sucesso",
  atrasado: "critico",
};

/** O status do encaminhamento da notificação externa, para a Presidência. */
export function StatusDaNotificacaoExterna({ externo }: { externo: EncaminhamentoExterno }) {
  const visualNovo = useVisualNovo();
  const status = externo.status === "ok" ? `ok, nº ${externo.numero ?? ""}` : externo.status;
  const texto = `${externo.rotulo} (${externo.sistema}): ${status}`;
  if (visualNovo) {
    return (
      <span data-testid="status-da-notificacao-externa">
        <Etiqueta tom={TOM_DO_STATUS[externo.status] ?? "neutro"}>{texto}</Etiqueta>
      </span>
    );
  }
  return (
    <span
      data-testid="status-da-notificacao-externa"
      className={`${PILULA} ${COR_DO_STATUS[externo.status] ?? COR_DO_STATUS.enviado}`}
    >
      {texto}
    </span>
  );
}

interface Anexo {
  id: string;
  content_type: string;
  tamanho_bytes: number;
}

export const ESTADOS: Record<string, string> = {
  recebida: "Recebida",
  em_triagem: "Em triagem",
  classificada: "Classificada",
  encaminhada: "Encaminhada",
  fora_de_escopo: "Fora de escopo",
  em_analise_agregada: "Em análise agregada",
};

export const ORIGENS: Record<string, string> = {
  qr: "Pelo QR",
  endereco: "Pelo endereço",
  modulo: "Pelo módulo",
  ouvidoria: "Da Ouvidoria",
  busca_ativa: "Busca ativa",
  ronda: "Ronda",
  reuniao_rapida: "Reunião rápida",
  auditoria: "Auditoria",
  outra: "Outra",
};

export function formatarData(iso: string | null): string {
  // A Ouvidoria pode mandar o caso sem a data do ocorrido (issue #2531).
  if (!iso) return "data não informada";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function QuemNotificou({ caso }: { caso: Caso }) {
  // O caso da Ouvidoria chega sem quem manifestou, e o selo já diz de onde veio.
  if (caso.notificante === undefined || caso.origem === "ouvidoria") return null;
  if (caso.anonimo || !caso.notificante) {
    return <p className="text-sm text-slate-500">Notificado sem identificação</p>;
  }
  const { nome, contato } = caso.notificante;
  return (
    <p className="text-sm text-slate-500">
      {`Notificado por ${nome ?? "pessoa sem nome"}${contato ? ` (${contato})` : ""}`}
    </p>
  );
}

/** Os anexos do caso. O arquivo sai pelo backend, com a sessão de quem abre:
 * não há link que valha fora do app. */
export function AnexosDoCaso({ caso }: { caso: Caso }) {
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  if (!caso.anexos?.length) return null;

  async function abrir(anexo: Anexo) {
    setAbrindo(anexo.id);
    setErro(null);
    try {
      const {
        data: { session },
      } = await createClient().auth.getSession();
      const res = await fetch(`/api/nsp/notificacoes/${caso.id}/anexos/${anexo.id}`, {
        headers: { Authorization: `Bearer ${session?.access_token ?? ""}` },
      });
      if (!res.ok) {
        const corpo = await res.json().catch(() => null);
        setErro(typeof corpo?.detail === "string" ? corpo.detail : "Não foi possível abrir o arquivo. Tente de novo.");
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      link.click();
      // A aba nova precisa do endereço por um tempo antes de ele sair.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setErro("Não foi possível abrir o arquivo. Verifique sua conexão e tente de novo.");
    } finally {
      setAbrindo(null);
    }
  }

  return (
    <div className="space-y-1.5">
      <ul aria-label="Anexos" className="flex flex-wrap gap-2">
        {caso.anexos.map((anexo, indice) => {
          const foto = anexo.content_type.startsWith("image/");
          const Icone = foto ? IconeDeFoto : FileText;
          return (
            <li key={anexo.id}>
              <button
                type="button"
                onClick={() => abrir(anexo)}
                disabled={abrindo !== null}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:border-primary/40 disabled:opacity-50"
              >
                {abrindo === anexo.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                ) : (
                  <Icone className="w-4 h-4" aria-hidden />
                )}
                {`${foto ? "Foto" : "PDF"} ${indice + 1} (${tamanhoLegivel(anexo.tamanho_bytes)})`}
              </button>
            </li>
          );
        })}
      </ul>
      {erro && (
        <p role="alert" className="text-sm text-red-700">
          {erro}
        </p>
      )}
    </div>
  );
}

/**
 * Notificações (issue #1987): todos os casos do Núcleo, do mais novo ao mais
 * velho, para quem tem o recurso de casos. Quem notificou aparece só quando o
 * servidor manda, para a Presidência e o Acesso pleno.
 */
export function NotificacoesDoNucleo() {
  const [casos, setCasos] = useState<Caso[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const visualNovo = useVisualNovo();

  useEffect(() => {
    let vivo = true;
    chamarNsp<{ notificacoes: Caso[] }>("/api/nsp/notificacoes")
      .then((corpo) => vivo && setCasos(corpo.notificacoes))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, []);

  if (erro) {
    return (
      <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>
    );
  }
  if (casos === null) {
    return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;
  }
  if (casos.length === 0) {
    return (
      <div className={`${CARTAO} flex flex-col items-center text-center gap-2 px-4 py-10`}>
        <Inbox className="w-8 h-8 text-slate-300" aria-hidden />
        <p className="text-sm font-semibold text-slate-900">Nenhuma notificação ainda.</p>
      </div>
    );
  }

  if (visualNovo) return <ListaDasNotificacoes casos={casos} />;

  return (
    <ul className="space-y-3">
      {casos.map((caso) => {
        const idDoTitulo = `caso-${caso.id}`;
        const chegou = CHEGOU_AO_PACIENTE.find((c) => c.valor === caso.chegou_ao_paciente)?.rotulo;
        const turno = rotuloDoTurno(caso.turno);
        return (
          <li key={caso.id}>
            <article aria-labelledby={idDoTitulo} className={`${CARTAO} px-4 py-4 space-y-2`}>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={idDoTitulo} className="text-base font-bold text-slate-900 tabular-nums">
                  <Link href={`/seguranca-do-paciente/notificacoes/${caso.id}`} className="hover:underline">
                    {caso.protocolo}
                  </Link>
                </h2>
                <EstadoDoCaso estado={caso.estado} />
                {caso.origem === "ouvidoria" ? (
                  <SeloDaOuvidoria estado={caso.ouvidoria?.estado ?? null} />
                ) : (
                  <span className="text-xs text-slate-500">{ORIGENS[caso.origem] ?? caso.origem}</span>
                )}
                {caso.encaminhamento_externo && <StatusDaNotificacaoExterna externo={caso.encaminhamento_externo} />}
                {caso.grave_ou_morte && <GraveOuMorte />}
              </div>
              <p className="text-sm text-slate-600">
                <span>{caso.setor ?? "Setor não informado"}</span>
                {`, ${formatarData(caso.data_ocorrencia)}`}
                {turno ? `, ${turno.toLowerCase()}` : ""}
                {chegou ? `. ${chegou}.` : "."}
              </p>
              <p className="text-sm text-slate-800 whitespace-pre-line line-clamp-4">{caso.relato}</p>
              <AnexosDoCaso caso={caso} />
              <QuemNotificou caso={caso} />
            </article>
          </li>
        );
      })}
    </ul>
  );
}
