"use client";

// O modal de agendar Reunião (issue #2413): saiu de dentro do Calendário para
// as duas telas que agendam, o Calendário e a lista de Reuniões. O desenho é o
// de sempre; só mudou de casa.

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CalendarDays, Clock, Plus, Search, Users, X } from "lucide-react";

import { ModalPortal } from "@/components/ui/ModalPortal";
import { Select } from "@/components/ui/Select";
import { CampoLocal } from "@/components/reunioes/CampoLocal";
import { localEscolhido } from "@/lib/reunioes/local";
import { createClient } from "@/lib/supabase/client";

interface Participante {
  id: string;
  nome_completo: string;
  cargo: string;
  email: string;
  setor: string | null;
}

const TIPOS = [
  "Diretoria",
  "Gerencial",
  "Coordenação",
  "Mensal",
  "Extraordinária",
];

// Slots de horário do time-picker (07:00 → 19:30 a cada 30min)
const TIME_SLOTS: string[] = [];
for (let h = 7; h <= 19; h++) {
  TIME_SLOTS.push(`${String(h).padStart(2, "0")}:00`);
  if (h < 19) TIME_SLOTS.push(`${String(h).padStart(2, "0")}:30`);
}

function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// ──────────────────────────────────────────
// Time Picker Component
// ──────────────────────────────────────────
function TimePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="mt-2">
      {value && (
        <p className="text-xs text-indigo-600 mb-2 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          Selecionado: {value}
        </p>
      )}
      <div className="grid grid-cols-6 gap-1 max-h-36 overflow-y-auto pr-1">
        {TIME_SLOTS.map((slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => onChange(slot === value ? "" : slot)}
            className={`py-1 px-1 rounded-lg text-[11px] transition-all cursor-pointer border ${
              value === slot
                ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300"
            }`}
          >
            {slot}
          </button>
        ))}
      </div>
      {/* hidden input for form compatibility */}
      <input type="hidden" name="hora_inicio" value={value} />
    </div>
  );
}

// ──────────────────────────────────────────
// Modal de Agendamento
// ──────────────────────────────────────────
export function AgendarReuniaoModal({
  defaultDate,
  defaultTime,
  onClose,
  onSuccess,
}: {
  defaultDate: Date | null;
  defaultTime?: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [participantesBusca, setParticipantesBusca] = useState<Participante[]>([]);
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState<Participante[]>([]);
  const [showDropdown, setShowDropdown] = useState(true);
  const [horaSelec, setHoraSelec] = useState(defaultTime ?? "");
  const [tipo, setTipo] = useState("");
  // Obrigatório ao agendar (issue #1861): a lista vem dos setores ativos.
  const [setor, setSetor] = useState("");
  const [setores, setSetores] = useState<string[]>([]);
  // Obrigatório ao agendar (issue #2458).
  const [localOpcao, setLocalOpcao] = useState("");
  const [localOutro, setLocalOutro] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  const defaultDateStr = defaultDate
    ? formatDateKey(defaultDate)
    : new Date().toISOString().split("T")[0];

  // Buscar participantes
  const fetchParticipantes = useCallback(async (query: string) => {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    const params = new URLSearchParams({ exclude_self: "true" });
    if (query) params.set("nome", query);
    const res = await fetch(`/api/participantes?${params}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (res.ok) {
      const data: Participante[] = await res.json();
      setParticipantesBusca(data);
    }
  }, []);

  useEffect(() => {
    fetchParticipantes("");
  }, [fetchParticipantes]);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch("/api/participantes/setores", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) setSetores(await res.json());
    })();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => fetchParticipantes(busca), 300);
    return () => clearTimeout(timer);
  }, [busca, fetchParticipantes]);

  function toggleParticipante(p: Participante) {
    setSelecionados((prev) =>
      prev.find((s) => s.id === p.id)
        ? prev.filter((s) => s.id !== p.id)
        : [...prev, p]
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!setor) {
      setError("Escolha o setor da reunião.");
      return;
    }
    const local = localEscolhido(localOpcao, localOutro);
    if (!local) {
      setError("Escolha o local da reunião.");
      return;
    }
    setLoading(true);
    setError(null);
    const form = e.currentTarget;
    const titulo = (form.elements.namedItem("titulo") as HTMLInputElement).value;
    const data = (form.elements.namedItem("data") as HTMLInputElement).value;
    const objetivo = (form.elements.namedItem("objetivo") as HTMLTextAreaElement).value;

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch("/api/reunioes/agendar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          titulo,
          data,
          hora_inicio: horaSelec || null,
          tipo: tipo || null,
          setor,
          local,
          objetivo: objetivo || null,
          participante_ids: selecionados.map((p) => p.id),
        }),
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.detail || "Erro ao agendar reunião");
      }
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setLoading(false);
    }
  }

  const disponiveis = participantesBusca.filter(
    (p) => !selecionados.find((s) => s.id === p.id)
  );

  return (
    <ModalPortal>
      <div className="modal-backdrop z-[100] flex items-start justify-center pt-16 px-4 pb-4">
      <div className="bg-white rounded-2xl shadow-premium-strong w-full max-w-2xl max-h-[88vh] overflow-y-auto animate-fade-in-up">
        {/* Header */}
        <div className="flex items-center justify-between px-7 py-5 border-b border-slate-100 sticky top-0 bg-white z-10 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 flex items-center justify-center">
              <CalendarDays className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-lg text-slate-900">Agendar Reunião</h2>
              <p className="text-xs text-slate-400">Preencha os dados abaixo</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-7 space-y-5">
          {/* Título */}
          <div>
            <label className="block text-sm text-slate-700 mb-1.5">Título</label>
            <input
              name="titulo"
              type="text"
              required
              placeholder="Ex: Reunião de Diretoria, Abril 2026"
              className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400 transition-all"
            />
          </div>

          {/* Data + Tipo em grid */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-slate-700 mb-1.5">Data</label>
              <input
                name="data"
                type="date"
                required
                defaultValue={defaultDateStr}
                className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400 transition-all"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-700 mb-1.5">Tipo</label>
              <Select
                value={tipo}
                onChange={setTipo}
                placeholder="Selecionar..."
                options={TIPOS.map((t) => ({ value: t, label: t }))}
              />
            </div>
          </div>

          {/* Setor */}
          <div>
            <label
              htmlFor="agendar-reuniao-setor"
              className="block text-sm text-slate-700 mb-1.5"
            >
              Setor
            </label>
            <Select
              id="agendar-reuniao-setor"
              value={setor}
              onChange={setSetor}
              placeholder="Selecione o setor"
              options={setores.map((s) => ({ value: s, label: s }))}
            />
          </div>

          {/* Local */}
          <div>
            <label
              htmlFor="agendar-reuniao-local"
              className="block text-sm text-slate-700 mb-1.5"
            >
              Local
            </label>
            <CampoLocal
              id="agendar-reuniao-local"
              opcao={localOpcao}
              outro={localOutro}
              onOpcao={setLocalOpcao}
              onOutro={setLocalOutro}
            />
          </div>

          {/* Horário */}
          <div>
            <label className="block text-sm text-slate-700 mb-1.5">
              <Clock className="inline w-3.5 h-3.5 mr-1 opacity-60" />
              Horário da Reunião
            </label>
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50">
              <p className="text-xs text-slate-500 mb-2">Selecione o horário de início:</p>
              <TimePicker value={horaSelec} onChange={setHoraSelec} />
            </div>
          </div>

          {/* Pauta */}
          <div>
            <label className="block text-sm text-slate-700 mb-1.5">Pauta (opcional)</label>
            <textarea
              name="objetivo"
              rows={3}
              placeholder="Descreva a pauta da reunião..."
              className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400 transition-all resize-none"
            />
          </div>

          {/* Participantes */}
          <div>
            <label className="block text-sm text-slate-700 mb-1.5">
              <Users className="inline w-3.5 h-3.5 mr-1 opacity-60" />
              Participantes
              {selecionados.length > 0 && (
                <span className="ml-2 px-2 py-0.5 rounded-(--raio-pequeno) bg-indigo-100 text-indigo-700 text-xs">
                  {selecionados.length} selecionado{selecionados.length > 1 ? "s" : ""}
                </span>
              )}
            </label>

            {/* Tags dos selecionados */}
            {selecionados.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3 p-3 bg-indigo-50/60 rounded-xl border border-indigo-100">
                {selecionados.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-(--raio-pequeno) bg-white border border-indigo-200 text-indigo-700 text-xs shadow-sm"
                  >
                    {p.nome_completo}
                    <button
                      type="button"
                      onClick={() => toggleParticipante(p)}
                      className="hover:opacity-70 cursor-pointer ml-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {selecionados.length > 0 && (
              <p className="text-xs text-slate-500 mb-2">
                Os participantes selecionados serão notificados por email assim que a reunião for salva.
              </p>
            )}

            {/* Campo de busca */}
            <div className="relative" ref={dropdownRef}>
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar participante..."
                value={busca}
                onFocus={() => setShowDropdown(true)}
                onChange={(e) => { setBusca(e.target.value); setShowDropdown(true); }}
                className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400 transition-all"
              />
            </div>

            {/* Lista de participantes — sempre visível */}
            {showDropdown && disponiveis.length > 0 && (
              <div className="mt-2 border border-slate-200 rounded-xl bg-white overflow-hidden shadow-sm">
                <div className="text-[10px] text-slate-400 px-4 py-2 bg-slate-50 border-b border-slate-100 uppercase tracking-wide">
                  {busca ? `Resultados para "${busca}"` : "Participantes disponíveis"}
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-slate-50">
                  {disponiveis.slice(0, 10).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { toggleParticipante(p); setBusca(""); }}
                      className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-indigo-50 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-(--raio-pequeno) bg-indigo-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-indigo-700 text-xs">
                            {p.nome_completo.charAt(0)}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm text-slate-800">{p.nome_completo}</p>
                          <p className="text-xs text-slate-500">{p.cargo}{p.setor ? ` · ${p.setor}` : ""}</p>
                        </div>
                      </div>
                      <div className="w-7 h-7 rounded-(--raio-pequeno) bg-indigo-100 group-hover:bg-indigo-200 flex items-center justify-center flex-shrink-0 transition-colors">
                        <Plus className="w-3.5 h-3.5 text-indigo-600" />
                      </div>
                    </button>
                  ))}
                </div>
                {disponiveis.length > 10 && (
                  <p className="text-xs text-slate-400 text-center py-2 border-t border-slate-50">
                    +{disponiveis.length - 10} mais. Refine a busca
                  </p>
                )}
              </div>
            )}

            {showDropdown && disponiveis.length === 0 && busca && (
              <p className="mt-2 text-sm text-slate-400 text-center py-4">
                Nenhum participante encontrado para &quot;{busca}&quot;
              </p>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl border border-slate-200 text-slate-700 text-sm hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 text-white text-sm hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? "Agendando..." : "Agendar Reunião"}
            </button>
          </div>
        </form>
      </div>
      </div>
    </ModalPortal>
  );
}
