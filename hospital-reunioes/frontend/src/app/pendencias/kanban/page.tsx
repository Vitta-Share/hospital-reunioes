"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { fetchParticipantesAtivos } from "@/lib/participantes";
import { resolverHighlight } from "@/lib/pendencias/resolverHighlight";
import {
  AlertTriangle,
  Loader2,
  User,
  GripVertical,
  LayoutGrid,
  List,
  Filter,
} from "lucide-react";
import { ComandoPendencia, Pendencia, SituacaoPendencia } from "@/types";
import { PendenciaDetailModal } from "@/components/pendencias/PendenciaDetailModal";
import { EtiquetaDaReuniao } from "@/components/pendencias/EtiquetaDaReuniao";
import { comFiltros } from "@/lib/pendencias/filtrosNaUrl";
import { useToast } from "@/components/ui/Toast";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { PENDENCIA_STATUS_CONFIG } from "@/constants/pendencias";
import { isSuperAdmin } from "@/lib/auth";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { useFacilitadores } from "@/hooks/useFacilitadores";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { FiltrosNoCelular } from "@/components/pendencias/FiltrosNoCelular";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { Avatar } from "@/components/ui/Avatar";
import { CabecalhoDeGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import {
  GRUPO_DA_COLUNA,
  ListaDasPendencias,
  nivelDaPendencia,
  peloPrazo,
  rotuloDoSelo,
} from "@/components/pendencias/ListaDasPendencias";

// ─── Constantes ──────────────────────────────────────────────────────────────

const COLUMN_ORDER: SituacaoPendencia[] = [
  "PENDENTE",
  "EM_PROGRESSO",
  "ATRASADO",
  "CONCLUIDO",
  "CANCELADO",
  "REPACTUADA",
];

// ─── Kanban Card ─────────────────────────────────────────────────────────────

function KanbanCard({
  pendencia,
  onOpenDetail,
  isDragging,
}: {
  pendencia: Pendencia;
  onOpenDetail: (p: Pendencia) => void;
  isDragging: boolean;
}) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", pendencia.id_acao);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onOpenDetail(pendencia)}
      className={`group bg-white rounded-xl border border-slate-100 p-4 cursor-pointer
        shadow-sm hover:shadow-premium hover:-translate-y-0.5
        transition-all duration-200 select-none
        ${isDragging ? "opacity-50 scale-95 rotate-1" : "opacity-100"}
      `}
    >
      {/* Grip + ID */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <GripVertical className="w-3.5 h-3.5 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab" />
          <span className="text-[10px] font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded">
            {pendencia.id_acao}
          </span>
        </div>
        {pendencia.id_reuniao && (
          <span className="text-[10px] text-slate-300 font-mono">
            {pendencia.id_reuniao}
          </span>
        )}
      </div>

      {/* Description */}
      <p className="text-sm font-medium text-slate-800 line-clamp-2 mb-3 leading-snug">
        {pendencia.descricao_acao}
      </p>

      {/* Meta entregavel */}
      {pendencia.meta_entregavel && (
        <p className="text-xs text-slate-400 line-clamp-1 mb-3">
          → {pendencia.meta_entregavel}
        </p>
      )}

      {/* Footer: Responsavel com nome completo (prazo removido para dar espaco) */}
      {pendencia.responsavel_nome ? (
        <div className="flex items-start gap-1.5 min-w-0">
          <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
            <span className="text-[10px] font-bold text-primary">
              {pendencia.responsavel_nome
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </span>
          </div>
          <div className="flex flex-col gap-1 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="text-xs font-medium text-slate-700 leading-snug break-words"
                title={pendencia.responsavel_nome}
              >
                {pendencia.responsavel_nome}
              </span>
              {pendencia.responsavel_is_externo && (
                <span
                  className="text-[9px] font-semibold text-amber-700 bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded-full uppercase tracking-wide"
                  title="Responsável externo (fora do quadro)"
                >
                  Externo
                </span>
              )}
            </div>
            {pendencia.co_responsavel_nome && (
              <span
                className="text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full self-start break-words"
                title={`Co-resp: ${pendencia.co_responsavel_nome}`}
              >
                co: {pendencia.co_responsavel_nome}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <User className="w-3.5 h-3.5 text-slate-300" />
          <span className="text-xs text-slate-300">Sem responsável</span>
        </div>
      )}
    </div>
  );
}

// ─── Cartão no visual novo (issue #2406) ─────────────────────────────────────
// O selo pinta pelo Nível do prazo do servidor; o avatar é o único redondo.

function CartaoDoKanban({
  pendencia,
  onOpenDetail,
  isDragging,
}: {
  pendencia: Pendencia;
  onOpenDetail: (p: Pendencia) => void;
  isDragging: boolean;
}) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", pendencia.id_acao);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onOpenDetail(pendencia)}
      className={`flex flex-col gap-3 p-4 cursor-pointer select-none rounded-(--raio) border border-(--cor-borda) bg-(--cor-superficie) transition-colors duration-(--tempo-hover) motion-reduce:transition-none hover:bg-(--cor-superficie-rebaixada) ${
        isDragging ? "opacity-50" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <SeloDeSituacao nivel={nivelDaPendencia(pendencia)} rotulo={rotuloDoSelo(pendencia)} />
        <span className="text-xs font-mono text-(--cor-texto-secundario)">{pendencia.id_acao}</span>
      </div>

      <p className="text-sm text-(--cor-texto) line-clamp-2" title={pendencia.descricao_acao}>
        {pendencia.descricao_acao}
      </p>

      {pendencia.meta_entregavel && (
        <p className="text-xs text-(--cor-texto-secundario) line-clamp-1">{pendencia.meta_entregavel}</p>
      )}

      {pendencia.responsavel_nome ? (
        <div className="flex items-center gap-2 min-w-0">
          <Avatar nome={pendencia.responsavel_nome} />
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-xs text-(--cor-texto) break-words normal-case" title={pendencia.responsavel_nome}>
              {pendencia.responsavel_nome}
            </span>
            {pendencia.co_responsavel_nome && (
              <span className="text-xs text-(--cor-texto-secundario) break-words normal-case">
                {`Co-responsável: ${pendencia.co_responsavel_nome}`}
              </span>
            )}
          </div>
          {pendencia.responsavel_is_externo && <Etiqueta tom="atencao">Externo</Etiqueta>}
        </div>
      ) : (
        <span className="text-xs text-(--cor-texto-secundario)">Sem responsável</span>
      )}
    </div>
  );
}

// ─── Kanban Column ───────────────────────────────────────────────────────────

function KanbanColumn({
  status,
  pendencias,
  onDrop,
  onOpenDetail,
  draggingId,
  visualNovo = false,
}: {
  status: SituacaoPendencia;
  pendencias: Pendencia[];
  onDrop: (id_acao: string, newStatus: SituacaoPendencia) => void;
  onOpenDetail: (p: Pendencia) => void;
  draggingId: string | null;
  visualNovo?: boolean;
}) {
  const [isOver, setIsOver] = useState(false);
  const cfg = PENDENCIA_STATUS_CONFIG[status];
  const Icon = cfg.icon;

  const soltar = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setIsOver(true);
    },
    onDragLeave: () => setIsOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setIsOver(false);
      const id_acao = e.dataTransfer.getData("text/plain");
      if (id_acao) onDrop(id_acao, status);
    },
  };

  // No visual novo (issue #2406): o cabeçalho de grupo pela etapa da coluna e
  // os cartões com o selo, do mais vencido para o mais distante.
  if (visualNovo) {
    const grupo = GRUPO_DA_COLUNA[status];
    return (
      <div data-coluna={status} className="flex flex-col gap-1 min-w-[280px] w-[280px]" {...soltar}>
        <CabecalhoDeGrupo titulo={grupo.titulo} etapa={grupo.etapa} contador={pendencias.length} />
        <div
          className={`flex-1 flex flex-col gap-2 p-2 overflow-y-auto max-h-[calc(100vh-250px)] min-h-[120px] rounded-(--raio) border transition-colors ${
            isOver ? "border-(--cor-acao) bg-(--cor-superficie-selecionada)" : "border-transparent"
          }`}
        >
          {pendencias.length === 0 ? (
            <div className="flex items-center justify-center h-20 rounded-(--raio) border border-dashed border-(--cor-borda)">
              <span className="text-xs text-(--cor-texto-secundario)">Solte aqui</span>
            </div>
          ) : (
            peloPrazo(pendencias).map((p) => (
              <CartaoDoKanban
                key={p.id_acao}
                pendencia={p}
                onOpenDetail={onOpenDetail}
                isDragging={draggingId === p.id_acao}
              />
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col min-w-[280px] w-[280px] rounded-2xl border transition-all duration-200 ${
        isOver
          ? `${cfg.borderColor} bg-gradient-to-b ${cfg.bgLight} shadow-lg scale-[1.01]`
          : "border-slate-100 bg-slate-50/50"
      }`}
      {...soltar}
    >
      {/* Column Header */}
      <div
        className={`flex items-center justify-between px-4 py-3 rounded-t-2xl bg-gradient-to-r ${cfg.headerGradient}`}
      >
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-white/90" strokeWidth={2.5} />
          <span className="text-sm font-semibold text-white">{cfg.label}</span>
        </div>
        <span className="text-xs font-bold text-white/80 bg-white/20 px-2 py-0.5 rounded-full">
          {pendencias.length}
        </span>
      </div>

      {/* Cards */}
      <div className="flex-1 p-3 space-y-2.5 overflow-y-auto max-h-[calc(100vh-250px)] min-h-[120px]">
        {pendencias.length === 0 ? (
          <div
            className={`flex items-center justify-center h-20 rounded-xl border-2 border-dashed transition-colors ${
              isOver ? cfg.borderColor : "border-slate-200"
            }`}
          >
            <span className="text-xs text-slate-400">Solte aqui</span>
          </div>
        ) : (
          pendencias.map((p) => (
            <KanbanCard
              key={p.id_acao}
              pendencia={p}
              onOpenDetail={onOpenDetail}
              isDragging={draggingId === p.id_acao}
            />
          ))
        )}
      </div>
    </div>
  );
}

// ─── Página Principal ─────────────────────────────────────────────────────────

export default function KanbanPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      }
    >
      <KanbanContent />
    </Suspense>
  );
}

function KanbanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pendencias, setPendencias] = useState<Pendencia[]>([]);
  const [participantes, setParticipantes] = useState<{ id: string; nome_completo: string; setor?: string; email?: string; is_super_admin?: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string>("");
  const { participante: currentUser } = useCurrentParticipante();
  const { facilitadores } = useFacilitadores();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedPendencia, setSelectedPendencia] = useState<Pendencia | null>(null);
  const [acaoInicial, setAcaoInicial] = useState<ComandoPendencia | null>(null);
  const [total, setTotal] = useState(0);
  const { toast } = useToast();
  const visualNovo = useVisualNovo();
  const telaEstreita = useTelaEstreita();

  // Filtros
  const [filtroResponsavel, setFiltroResponsavel] = useState<string[]>(
    searchParams.get("responsavel") ? searchParams.get("responsavel")!.split(",").filter(Boolean) : []
  );
  const [filtroSetor, setFiltroSetor] = useState<string[]>(
    searchParams.get("setor") ? searchParams.get("setor")!.split(",").filter(Boolean) : []
  );
  const [filtroFacilitadores, setFiltroFacilitadores] = useState<string[]>(
    searchParams.get("facilitador") ? searchParams.get("facilitador")!.split(",").filter(Boolean) : []
  );
  const [filtroPrazoDe, setFiltroPrazoDe] = useState<string>(searchParams.get("prazo_de") || "");
  const [filtroPrazoAte, setFiltroPrazoAte] = useState<string>(searchParams.get("prazo_ate") || "");
  // Issue #2331: o "Ver Pendências" da Reunião chega com `?reuniao=<id>`.
  const [filtroReuniao, setFiltroReuniao] = useState<string>(searchParams.get("reuniao") || "");
  // Init
  useEffect(() => {
    async function init() {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const sessionToken = session?.access_token ?? null;
      setToken(sessionToken);
      setUserRole(session?.user?.user_metadata?.role || "coordenador");

      if (sessionToken) {
        return { tk: sessionToken };
      }
      return null;
    }
    init().then((res) => {
      if (res) {
        fetchPendencias(res.tk);
        // Roster completo (paginado) para o MultiSelect do modal e para resolver
        // responsavel_id -> nome/setor. O currentUser (is_super_admin etc.) vem
        // via useCurrentParticipante.
        fetchParticipantesAtivos<{ id: string; nome_completo: string; setor?: string; email?: string; is_super_admin?: boolean }>(res.tk)
          .then(setParticipantes)
          .catch(console.error);
      }
    });
  }, []); // Mount only

  const canSuperAdmin = isSuperAdmin(currentUser);

  const FETCH_LIMIT = 500;

  const fetchPendencias = useCallback(
    async (tk?: string) => {
      setLoading(true);
      try {
        const accessToken = tk ?? token;
        if (!accessToken) return;

        const params = new URLSearchParams();
        params.append("limit", String(FETCH_LIMIT));
        if (filtroResponsavel.length > 0) params.set("responsavel_id", filtroResponsavel.join(","));
        if (filtroFacilitadores.length > 0) params.set("facilitador_id", filtroFacilitadores.join(","));
        if (filtroPrazoDe) params.append("prazo_de", filtroPrazoDe);
        if (filtroPrazoAte) params.append("prazo_ate", filtroPrazoAte);
        if (filtroReuniao) params.append("id_reuniao", filtroReuniao);
        const queryStr = params.toString() ? `?${params.toString()}` : "";

        const res = await fetch(`/api/pendencias${queryStr}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (res.ok) {
          const totalHeader = res.headers.get("X-Total-Count");
          setTotal(totalHeader ? parseInt(totalHeader, 10) : 0);
          setPendencias(await res.json());
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    },
    [filtroResponsavel, filtroFacilitadores, filtroPrazoDe, filtroPrazoAte, filtroReuniao, token, userRole]
  );

  // Refetch when filters change
  useEffect(() => {
    if (token) fetchPendencias();
  }, [filtroResponsavel, filtroFacilitadores, filtroPrazoDe, filtroPrazoAte, filtroReuniao, token, fetchPendencias]);

  // Mapear click da notificação (highlight). Se a pendência não veio no board
  // (truncado, filtrado ou vazio), busca direto no backend; 404 vira toast em
  // vez de no-op silencioso (issue #270).
  const highlightId = searchParams.get("highlight");
  const highlightTratado = useRef<string | null>(null);
  useEffect(() => {
    if (!highlightId || loading || !token || selectedPendencia) return;
    if (highlightTratado.current === highlightId) return;
    highlightTratado.current = highlightId;

    resolverHighlight(highlightId, pendencias, async (id_acao) => {
      const res = await fetch(`/api/pendencias/${id_acao}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.ok ? await res.json() : null;
    })
      .then((resultado) => {
        if (resultado.acao === "abrir") {
          setSelectedPendencia(resultado.pendencia);
        } else {
          toast("Pendência não encontrada. Ela pode ter sido excluída, ou você não tem acesso a ela.", "warning");
        }
      })
      .catch(() => {
        toast("Não foi possível abrir a pendência. Verifique sua conexão e tente de novo.", "error");
      })
      .finally(() => {
        // Limpar o highlight da URL para não reabrir o modal em loop
        const newParams = new URLSearchParams(searchParams.toString());
        newParams.delete("highlight");
        const qs = newParams.toString();
        router.replace(qs ? `/pendencias/kanban?${qs}` : `/pendencias/kanban`, { scroll: false });
      });
  }, [highlightId, loading, token, pendencias, selectedPendencia, searchParams, router, toast]);

  // Filtragem extra no frontend para Setor
  const pendenciasFiltradas = pendencias.filter(p => {
    if (filtroSetor.length === 0) return true;
    const part = participantes.find(pt => pt.id === p.responsavel_id);
    return part?.setor !== undefined && filtroSetor.includes(part.setor);
  });

  // Group by status
  const columns: Record<SituacaoPendencia, Pendencia[]> = {
    PENDENTE: [],
    EM_PROGRESSO: [],
    ATRASADO: [],
    CONCLUIDO: [],
    CANCELADO: [],
    REPACTUADA: [],
  };

  pendenciasFiltradas.forEach((p) => {
    const coluna = p.situacao ?? p.status;
    if (columns[coluna]) columns[coluna].push(p);
  });

  // Arrastar não muda nada sozinho: toda ação pede anotação (issue #1862).
  // Soltar o card abre o detalhe com a ação da coluna de destino já escolhida.
  function handleDrop(id_acao: string, destino: SituacaoPendencia) {
    const card = pendencias.find((p) => p.id_acao === id_acao);
    if (!card || (card.situacao ?? card.status) === destino) return;
    const fechada = card.status === "CONCLUIDO" || card.status === "CANCELADO";
    const acao: Record<SituacaoPendencia, ComandoPendencia | null> = {
      PENDENTE: fechada ? "reabrir" : null,
      EM_PROGRESSO: card.status === "PENDENTE" ? "iniciar" : null,
      ATRASADO: null,
      CONCLUIDO: "concluir",
      CANCELADO: "cancelar",
      REPACTUADA: "repactuar",
    };
    setAcaoInicial(acao[destino]);
    setSelectedPendencia(card);
  }

  function handleOpenDetail(p: Pendencia) {
    setAcaoInicial(null);
    setSelectedPendencia(p);
  }

  function handlePendenciaUpdated(updatedObj: Pendencia) {
    setPendencias((prev) =>
      prev.map((p) => (p.id_acao === updatedObj.id_acao ? updatedObj : p))
    );
    if (selectedPendencia?.id_acao === updatedObj.id_acao) {
      setSelectedPendencia(updatedObj);
    }
  }

  // Global drag listeners for styling
  useEffect(() => {
    function onDragStart(e: DragEvent) {
      const id = (e.target as HTMLElement)
        ?.closest("[draggable]")
        ?.querySelector(".font-mono")?.textContent;
      if (id) setDraggingId(id);
    }
    function onDragEnd() {
      setDraggingId(null);
    }
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("dragend", onDragEnd);
    return () => {
      document.removeEventListener("dragstart", onDragStart);
      document.removeEventListener("dragend", onDragEnd);
    };
  }, []);

  return (
    <div className="space-y-5 animate-fade-in-up pb-10">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kanban</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Arraste os cards para alterar o status das pendências
          </p>
        </div>

        {/* View Toggle */}
        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
          <Link
            href={comFiltros("/pendencias", searchParams, {
              reuniao: filtroReuniao,
              responsavel: filtroResponsavel,
              setor: filtroSetor,
              facilitador: filtroFacilitadores,
              prazo_de: filtroPrazoDe,
              prazo_ate: filtroPrazoAte,
            })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-500 hover:bg-slate-50 transition-colors"
          >
            <List className="w-4 h-4" />
            Lista
          </Link>
          <button
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-primary/10 text-primary"
            disabled
          >
            <LayoutGrid className="w-4 h-4" />
            Kanban
          </button>
        </div>
      </div>

      {filtroReuniao && (
        <div className="flex flex-wrap items-center gap-2">
          <EtiquetaDaReuniao
            idReuniao={filtroReuniao}
            onTirar={() => {
              setFiltroReuniao("");
              router.replace(comFiltros("/pendencias/kanban", searchParams, { reuniao: "" }), { scroll: false });
            }}
          />
        </div>
      )}

      {/* Aviso de truncamento — total > limite carregado */}
      {total > FETCH_LIMIT && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            Mostrando {pendencias.length} de <strong>{total}</strong> pendências. Use os filtros (responsável, facilitador, prazo) para refinar a busca e garantir que pendências críticas não fiquem fora.
          </span>
        </div>
      )}

      <FiltrosNoCelular>
      {/* Barra de Filtros Avançados */}
      <div className="bg-white p-4 rounded-xl border border-border shadow-premium flex flex-col gap-4">
        <div className="flex items-center gap-2 text-slate-700 font-semibold text-sm mb-1">
          <Filter className="w-4 h-4" />
          <span>Filtros Dinâmicos</span>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
          {canSuperAdmin && (
            <div className="flex flex-col gap-1.5">
              <MultiSelect
                label="Setor"
                options={Array.from(new Set(participantes.map(p => p.setor).filter(Boolean))).sort().map(s => ({ value: s as string, label: s as string }))}
                selected={filtroSetor}
                onChange={(v) => {
                  setFiltroSetor(v);
                  setFiltroResponsavel([]);
                }}
                placeholder="Todos os Setores"
                allLabel="Todos os Setores"
              />
            </div>
          )}

          {canSuperAdmin && (
            <div className="flex flex-col gap-1.5">
              <MultiSelect
                label="Responsável"
                options={participantes
                  .filter(p => filtroSetor.length === 0 || (p.setor && filtroSetor.includes(p.setor)))
                  .map(p => ({ value: p.id, label: p.nome_completo || "Sem nome" }))}
                selected={filtroResponsavel}
                onChange={setFiltroResponsavel}
                placeholder={filtroSetor.length > 0 ? "Todos (dos Setores)" : "Equipe Inteira"}
                allLabel={filtroSetor.length > 0 ? "Todos (dos Setores)" : "Equipe Inteira"}
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <MultiSelect
              label="Facilitador"
              options={facilitadores.map(f => ({ value: f.id, label: f.nome_completo }))}
              selected={filtroFacilitadores}
              onChange={setFiltroFacilitadores}
              placeholder="Todos os Facilitadores"
              allLabel="Todos os Facilitadores"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-slate-500 uppercase">A partir de</label>
            <input 
              title="Prazo inicio"
              type="date"
              className="text-sm border border-slate-200 rounded-lg p-2 outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              value={filtroPrazoDe}
              onChange={(e) => setFiltroPrazoDe(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-slate-500 uppercase">Até</label>
            <input 
              title="Prazo limite"
              type="date"
              className="text-sm border border-slate-200 rounded-lg p-2 outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              value={filtroPrazoAte}
              onChange={(e) => setFiltroPrazoAte(e.target.value)}
            />
          </div>

          <div className="flex flex-col justify-end">
             <button
                onClick={() => {
                  setFiltroSetor([]);
                  setFiltroResponsavel([]);
                  setFiltroFacilitadores([]);
                  setFiltroPrazoDe("");
                  setFiltroPrazoAte("");
                  setFiltroReuniao("");
                  router.replace("/pendencias/kanban");
                }}
                className="text-sm font-medium text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 transition-colors py-2 px-3 rounded-lg w-full text-center"
             >
                Limpar Filtros
             </button>
          </div>
        </div>
      </div>
      </FiltrosNoCelular>

      {/* Board */}
      {loading ? (
        <div className="flex items-center justify-center h-64 gap-2 text-slate-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-primary/40" />
          Carregando board...
        </div>
      ) : visualNovo && telaEstreita ? (
        // Abaixo de 768 px o quadro vira lista, um grupo por coluna (issue #2406).
        <ListaDasPendencias
          rotulo="Kanban"
          pendencias={pendenciasFiltradas}
          agruparPor="coluna"
          setorDe={(p) => participantes.find((pt) => pt.id === p.responsavel_id)?.setor || undefined}
          aoAbrir={handleOpenDetail}
        />
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {COLUMN_ORDER.map((status) => (
            <KanbanColumn
              key={status}
              status={status}
              pendencias={columns[status]}
              onDrop={handleDrop}
              onOpenDetail={handleOpenDetail}
              draggingId={draggingId}
              visualNovo={visualNovo}
            />
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selectedPendencia && (
        <PendenciaDetailModal
          pendencia={selectedPendencia}
          token={token}
          userRole={userRole}
          currentUser={currentUser}
          acaoInicial={acaoInicial}
          onClose={() => setSelectedPendencia(null)}
          onPendenciaUpdated={handlePendenciaUpdated}
        />
      )}
    </div>
  );
}
