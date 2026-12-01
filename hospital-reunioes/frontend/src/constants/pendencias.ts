import { SituacaoPendencia } from "@/types";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  XCircle,
  RotateCcw,
} from "lucide-react";

/**
 * Unified STATUS_CONFIG for pendencias.
 *
 * Merges properties used across:
 *   - pendencias/page.tsx        (label, color, bg, icon)
 *   - pendencias/kanban/page.tsx  (label, color, textColor, bg, bgLight, borderColor, headerGradient, icon)
 *   - PendenciaDetailModal.tsx   (label, color, bg, icon)
 *
 * `color` – in page.tsx / modal it was a Tailwind text-color class (e.g. "text-[#D99B4B]");
 *           in kanban it was a raw hex (e.g. "#FFC067").
 * To keep backward-compat with both usages we expose:
 *   - `color`       → Tailwind text-color class (page + modal usage)
 *   - `rawColor`    → cor crua por token (kanban header gradient / column accent)
 *   - `textColor`   → Tailwind text class for card body text (kanban cards)
 *   - `bg`          → badge background (page + modal: semi-transparent; kanban: solid)
 *   - `bgSolid`     → solid Tailwind bg class (kanban column header dot)
 *   - `bgLight`     → very light column background (kanban)
 *   - `borderColor` → border class (kanban column)
 *   - `headerGradient` → gradient classes for kanban column header
 *   - `icon`        → LucideIcon component
 */
export const PENDENCIA_STATUS_CONFIG: Record<
  SituacaoPendencia,
  {
    label: string;
    /** Tailwind text-color class for badges (e.g. "text-pendente-texto") */
    color: string;
    /** Cor crua para estilo inline (e.g. "var(--color-warning)"), sempre por token */
    rawColor: string;
    /** Tailwind text class for kanban card body text */
    textColor: string;
    /** Badge background — semi-transparent for badge usage */
    bg: string;
    /** Solid Tailwind bg class for kanban column header */
    bgSolid: string;
    /** Very light column background (kanban) */
    bgLight: string;
    /** Border class (kanban column) */
    borderColor: string;
    /** Gradient classes for kanban column header */
    headerGradient: string;
    /** Lucide icon component */
    icon: typeof Clock;
  }
> = {
  PENDENTE: {
    label: "PENDENTE",
    color: "text-pendente-texto",
    rawColor: "var(--color-warning)",
    textColor: "text-amber-900/80",
    bg: "bg-warning/20",
    bgSolid: "bg-warning",
    bgLight: "bg-amber-50/50",
    borderColor: "border-amber-100",
    headerGradient: "from-warning to-pendente-degrade",
    icon: Clock,
  },
  EM_PROGRESSO: {
    label: "EM PROGRESSO",
    color: "text-em-progresso-texto",
    rawColor: "var(--color-info)",
    textColor: "text-blue-900/80",
    bg: "bg-info/20",
    bgSolid: "bg-info",
    bgLight: "bg-blue-50/50",
    borderColor: "border-blue-100",
    headerGradient: "from-info to-em-progresso-degrade",
    icon: RotateCcw,
  },
  CONCLUIDO: {
    label: "CONCLUÍDO",
    color: "text-concluido-texto",
    rawColor: "var(--color-success)",
    textColor: "text-emerald-900/80",
    bg: "bg-success/20",
    bgSolid: "bg-success",
    bgLight: "bg-emerald-50/50",
    borderColor: "border-emerald-100",
    headerGradient: "from-success to-concluido-degrade",
    icon: CheckCircle2,
  },
  ATRASADO: {
    label: "ATRASADO",
    color: "text-atrasado-texto",
    rawColor: "var(--color-error)",
    textColor: "text-red-900/80",
    bg: "bg-error/20",
    bgSolid: "bg-error",
    bgLight: "bg-red-50/50",
    borderColor: "border-red-100",
    headerGradient: "from-error to-atrasado-degrade",
    icon: AlertCircle,
  },
  CANCELADO: {
    label: "CANCELADO",
    color: "text-slate-500",
    rawColor: "var(--color-neutro-traco)",
    textColor: "text-slate-500",
    bg: "bg-slate-100",
    bgSolid: "bg-slate-300",
    bgLight: "bg-slate-50",
    borderColor: "border-slate-200",
    headerGradient: "from-slate-300 to-slate-400",
    icon: XCircle,
  },
  REPACTUADA: {
    label: "REPACTUADA",
    color: "text-repactuada",
    rawColor: "var(--color-repactuada)",
    textColor: "text-purple-900/80",
    bg: "bg-repactuada/20",
    bgSolid: "bg-repactuada",
    bgLight: "bg-purple-50/50",
    borderColor: "border-purple-100",
    headerGradient: "from-repactuada to-repactuada-degrade",
    icon: RotateCcw,
  },
};

export const ALL_STATUSES = Object.keys(PENDENCIA_STATUS_CONFIG) as SituacaoPendencia[];
