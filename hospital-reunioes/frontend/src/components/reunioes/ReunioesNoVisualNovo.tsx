"use client";

// A lista de Reuniões no visual novo (issue #2413, PRD #2342, ADR 0118): a
// faixa com a frase e os quatro números, a barra com os filtros e a busca, e
// os três grupos da referência ("Precisam de você", "Próximas", "Já
// aconteceram"), cada linha com a caixa de data, o selo pelo Nível do prazo
// do servidor e o verbo pelo estado da Ata e pelo papel de quem vê.

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarDays, CircleAlert, ClipboardList, Clock, SlidersHorizontal } from "lucide-react";

import { AgendarReuniaoModal } from "@/components/reunioes/AgendarReuniaoModal";
import { Aviso } from "@/components/ui/Aviso";
import { Botao, classeDoBotao } from "@/components/ui/Botao";
import { Busca } from "@/components/ui/Busca";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { FiltroEmPilula } from "@/components/ui/FiltroEmPilula";
import { ListaDeLinhas, type GrupoDaLista } from "@/components/ui/ListaDeLinhas";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { isSecretaria } from "@/lib/auth";
import { seloDaReuniao, type EventoCalendario } from "@/lib/reunioes/calendario";
import {
  OPCOES_DO_ESTADO,
  OPCOES_DO_PAPEL,
  caixaDeData,
  contextoDaLinha,
  fraseDasReunioes,
  gruposDasReunioes,
  naBusca,
  noEstado,
  noPapel,
  numerosDasReunioes,
  verboDaReuniao,
  type PapelDoFiltro,
  type QuemVe,
} from "@/lib/reunioes/lista";
import { createClient } from "@/lib/supabase/client";

/** A margem da grade, a mesma da faixa do topo. */
const MARGEM_DA_GRADE = "px-5 md:px-6 lg:px-8";

const ICONE = { size: 20, strokeWidth: 1.75 } as const;

/** A janela da lista: 90 dias para trás e 60 para a frente, mais as Atas ainda abertas de antes. */
export const DIAS_PARA_TRAS = 90;
export const DIAS_PARA_FRENTE = 60;

function chaveDoDia(data: Date): string {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

function diasDepois(dias: number): string {
  const data = new Date();
  data.setDate(data.getDate() + dias);
  return chaveDoDia(data);
}

/** O número do cartão em dois dígitos, como na referência ("05"). */
function emDoisDigitos(numero: number): string {
  return String(numero).padStart(2, "0");
}

/** As Reuniões da janela da lista, com o token da sessão. */
export async function buscarReunioesDaJanela(dataInicio: string, dataFim: string): Promise<EventoCalendario[]> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  const token = session?.access_token;
  const resposta = await fetch(
    `/api/reunioes/calendario?data_inicio=${dataInicio}&data_fim=${dataFim}&incluir_abertas=true`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  );
  if (!resposta.ok) throw new Error("Não foi possível carregar as Reuniões");
  return resposta.json();
}

export function ReunioesNoVisualNovo() {
  const { participante } = useCurrentParticipante();
  const telaEstreita = useTelaEstreita();
  const [hoje, setHoje] = useState("");
  const [eventos, setEventos] = useState<EventoCalendario[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [estados, setEstados] = useState<string[]>([]);
  const [papel, setPapel] = useState<PapelDoFiltro>("todos");
  const [busca, setBusca] = useState("");
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [agendando, setAgendando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const secretaria = isSecretaria(participante);
  const quem: QuemVe = { id: participante?.id ?? null, secretaria, hoje };

  const carregar = useCallback(async () => {
    try {
      setEventos(await buscarReunioesDaJanela(diasDepois(-DIAS_PARA_TRAS), diasDepois(DIAS_PARA_FRENTE)));
      setFalhou(false);
    } catch {
      setFalhou(true);
    }
  }, []);

  useEffect(() => {
    setHoje(chaveDoDia(new Date()));
    void carregar();
  }, [carregar]);

  const filtrados = useMemo(
    () =>
      (eventos ?? []).filter(
        (e) =>
          noEstado(e, estados) && (secretaria || noPapel(e, papel, participante?.id ?? null)) && naBusca(e, busca),
      ),
    [eventos, estados, papel, busca, secretaria, participante?.id],
  );

  const todos = eventos ?? [];
  const numeros = numerosDasReunioes(todos, quem);
  const cartoes: NumeroDoModulo[] | undefined = eventos
    ? [
        {
          rotulo: "Precisam de você",
          valor: emDoisDigitos(numeros.precisam),
          icone: <CircleAlert {...ICONE} />,
          tom: numeros.precisam > 0 ? "critico" : "neutro",
        },
        { rotulo: "Hoje", valor: emDoisDigitos(numeros.hoje), icone: <Clock {...ICONE} /> },
        { rotulo: "Próximos 7 dias", valor: emDoisDigitos(numeros.proximos7), icone: <CalendarDays {...ICONE} /> },
        { rotulo: "Atas paradas", valor: emDoisDigitos(numeros.paradas), icone: <ClipboardList {...ICONE} /> },
      ]
    : undefined;

  const grupos: GrupoDaLista[] = gruposDasReunioes(filtrados, quem).map((grupo) => ({
    chave: grupo.chave,
    titulo: grupo.titulo,
    etapa: grupo.etapa,
    vazio: grupo.vazio,
    itens: grupo.eventos.map((evento) => {
      const selo = seloDaReuniao(evento);
      const verbo = verboDaReuniao(evento, quem);
      const titulo = evento.titulo || evento.tipo || "Reunião";
      return {
        chave: evento.id_reuniao,
        nivel: selo.nivel,
        situacao: selo.rotulo,
        titulo,
        contexto: contextoDaLinha(evento, quem.id),
        caixaDeData: caixaDeData(evento.data, hoje),
        acao: { rotulo: verbo.rotulo, href: verbo.href, rotuloAcessivel: `${verbo.rotulo}: ${titulo}` },
      };
    }),
  }));

  const acao = secretaria ? (
    <Link href="/secretaria" className={classeDoBotao({ variante: "clara" })} data-variante="clara">
      Marcar Reunião
    </Link>
  ) : (
    <Botao variante="clara" desabilitado={!participante} onClick={() => setAgendando(true)}>
      Agendar Reunião
    </Botao>
  );

  const filtros = (
    <>
      <FiltroEmPilula
        rotulo="Estado"
        multiplo
        todos="Todos"
        opcoes={OPCOES_DO_ESTADO}
        valores={estados}
        aoMudar={setEstados}
      />
      {secretaria ? null : (
        <FiltroEmPilula
          rotulo="Papel"
          opcoes={OPCOES_DO_PAPEL}
          valor={papel}
          aoEscolher={(valor) => setPapel(valor as PapelDoFiltro)}
        />
      )}
    </>
  );
  const filtrosLigados = estados.length > 0 || papel !== "todos";

  return (
    // A faixa vai de borda a borda da área de conteúdo, como no Início.
    <div data-reunioes-visual-novo="" className="-mx-4 -mt-4 md:-mx-8 md:-mt-8 flex min-w-0 flex-col">
      {agendando && (
        <AgendarReuniaoModal
          defaultDate={new Date()}
          onClose={() => setAgendando(false)}
          onSuccess={() => {
            setAgendando(false);
            setAviso("Reunião agendada. Os participantes foram avisados por email.");
            void carregar();
          }}
        />
      )}
      <FaixaDoTopo
        modulo="reunioes"
        sobre="Reuniões e metas"
        titulo="Reuniões"
        situacao={<span aria-live="polite">{eventos ? fraseDasReunioes(todos, quem) : "Carregando as Reuniões"}</span>}
        cartoes={cartoes}
        acao={acao}
        acaoDeApoio={
          <Link href="/reunioes/calendario" className={classeDoBotao({ variante: "vidro" })} data-variante="vidro">
            Ver no Calendário
          </Link>
        }
      />

      <div className={`${MARGEM_DA_GRADE} flex min-w-0 flex-col gap-4 pt-4`}>
        {aviso && (
          <Aviso estado="sucesso" titulo="Feito">
            {aviso}
          </Aviso>
        )}
        {falhou && (
          <Aviso estado="critico" titulo="As Reuniões não carregaram">
            Confira a conexão e recarregue a página.
          </Aviso>
        )}

        <section aria-label="Reuniões" className="flex min-w-0 flex-col gap-4" style={CARTAO}>
          <div data-barra-da-lista="" className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            {telaEstreita ? (
              <Botao
                variante="contorno"
                aria-expanded={filtrosAbertos}
                aria-controls="filtros-das-reunioes"
                onClick={() => setFiltrosAbertos((antes) => !antes)}
                className="w-full"
              >
                <SlidersHorizontal aria-hidden="true" className="h-4 w-4 shrink-0" />
                {filtrosLigados ? "Filtros ligados" : "Filtros"}
              </Botao>
            ) : null}
            {!telaEstreita || filtrosAbertos ? (
              <div
                id="filtros-das-reunioes"
                role="group"
                aria-label="Filtros das Reuniões"
                className="flex min-w-0 flex-wrap items-center gap-2"
              >
                {filtros}
              </div>
            ) : null}
            <div className="min-w-0 max-md:w-full md:w-[340px]">
              <Busca rotulo="Buscar por título, pauta ou Participante" valor={busca} aoMudar={setBusca} />
            </div>
          </div>

          {eventos ? (
            <ListaDeLinhas rotulo="Reuniões" grupos={grupos} semAcaoCheia />
          ) : falhou ? null : (
            <p style={LEGENDA}>Carregando as Reuniões</p>
          )}
        </section>
      </div>
    </div>
  );
}

/** O cartão da lista: superfície branca, borda e raio, como o `.cartao` da referência. */
const CARTAO: CSSProperties = {
  padding: "var(--espaco-5)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
};

const LEGENDA: CSSProperties = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };
