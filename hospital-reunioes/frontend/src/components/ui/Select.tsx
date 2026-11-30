"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  /** Nome acessível quando não há `label` (nem `<label htmlFor>` apontando para o `id`). */
  "aria-label"?: string;
  /**
   * `sm` é o tamanho das tabelas e linhas compactas (letra `text-xs`); `lg`, o das
   * telas feitas para o celular (alvo de toque de 44 px, letra `text-base`).
   */
  size?: "sm" | "md" | "lg";
  /** Borda e texto em âmbar: o campo pede atenção (ex.: valor obrigatório ainda vazio). */
  warning?: boolean;
  /** Como o `required` do nativo: o formulário não envia com o valor vazio. */
  required?: boolean;
  /** Como o `name` do nativo: o valor entra no `FormData` do formulário. */
  name?: string;
}

const TAMANHO_DA_LETRA = { sm: "text-xs", md: "text-sm", lg: "text-base" } as const;

const TAMANHO_DO_CAMPO = {
  sm: "min-h-[30px] px-2 py-1 text-xs rounded-lg",
  md: "min-h-[38px] px-3 py-1.5 text-sm rounded-lg",
  lg: "min-h-[44px] px-3 py-2.5 text-base rounded-xl",
} as const;

export function Select({
  options,
  value,
  onChange,
  placeholder = "Selecione...",
  label,
  disabled = false,
  id,
  className = "",
  "aria-label": ariaLabel,
  size = "md",
  warning = false,
  required = false,
  name,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const marcoRef = useRef<HTMLSpanElement>(null);
  const typeAhead = useRef({ buffer: "", timer: 0 });

  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const listboxId = `${triggerId}-listbox`;
  const optionId = (index: number) => `${triggerId}-option-${index}`;

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  // Mantém a opção ativa visível conforme a navegação por teclado.
  useEffect(() => {
    if (!open || activeIndex < 0 || !listRef.current) return;
    const node = listRef.current.querySelector<HTMLElement>(
      `#${CSS.escape(optionId(activeIndex))}`
    );
    // O jsdom dos testes não tem `scrollIntoView`; no navegador ele sempre existe.
    if (typeof node?.scrollIntoView === "function") node.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeIndex]);

  // A lista aberta é fixa na tela, como a do seletor nativo: uma tabela com
  // rolagem (overflow) não a corta. Fica logo abaixo do campo, ou acima quando
  // não cabe embaixo, e acompanha a rolagem e o tamanho da janela.
  useLayoutEffect(() => {
    if (!open) return;
    function posicionar() {
      const gatilho = triggerRef.current;
      const lista = listRef.current;
      const marco = marcoRef.current;
      if (!gatilho || !lista || !marco) return;
      const campo = gatilho.getBoundingClientRect();
      const altura = lista.offsetHeight;
      const espacoAbaixo = window.innerHeight - campo.bottom;
      const acima = espacoAbaixo < altura + 8 && campo.top > espacoAbaixo;
      const alvo = { top: acima ? campo.top - 4 - altura : campo.bottom + 4, left: campo.left };
      // Um ancestral com `transform` (a animação de um modal) desloca o `fixed`.
      // O deslocamento vem do marco, fixo em (0, 0) e sem animação: a lista não
      // serve de régua, porque a entrada dela começa 12 px abaixo.
      const origem = marco.getBoundingClientRect();
      lista.style.width = `${campo.width}px`;
      lista.style.top = `${alvo.top - origem.top}px`;
      lista.style.left = `${alvo.left - origem.left}px`;
    }
    posicionar();
    window.addEventListener("scroll", posicionar, true);
    window.addEventListener("resize", posicionar);
    return () => {
      window.removeEventListener("scroll", posicionar, true);
      window.removeEventListener("resize", posicionar);
    };
  }, [open, options.length]);

  // Fecha ao clicar fora.
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const openList = useCallback(() => {
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }, [selectedIndex]);

  const closeList = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const commit = useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt) return;
      // Como o nativo: repetir a escolha não é mudança (evita gravar à toa).
      if (opt.value !== value) onChange(opt.value);
      closeList();
    },
    [options, value, onChange, closeList]
  );

  // Type-ahead: acumula caracteres digitados e salta para a opção correspondente.
  const runTypeAhead = useCallback(
    (char: string) => {
      window.clearTimeout(typeAhead.current.timer);
      typeAhead.current.buffer += char.toLowerCase();
      typeAhead.current.timer = window.setTimeout(() => {
        typeAhead.current.buffer = "";
      }, 500);

      const term = typeAhead.current.buffer;
      const from = activeIndex >= 0 ? activeIndex : 0;

      // Procura a partir da próxima opção e dá a volta na lista.
      for (let step = 0; step < options.length; step++) {
        const index = (from + step) % options.length;
        if (options[index].label.toLowerCase().startsWith(term)) {
          if (open) setActiveIndex(index);
          else commit(index);
          return;
        }
      }
    },
    [activeIndex, options, open, commit]
  );

  function handleKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) {
          openList();
        } else {
          setActiveIndex((i) => Math.min(i + 1, options.length - 1));
        }
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!open) {
          openList();
        } else {
          setActiveIndex((i) => Math.max(i - 1, 0));
        }
        break;
      case "Home":
        if (open) {
          e.preventDefault();
          setActiveIndex(0);
        }
        break;
      case "End":
        if (open) {
          e.preventDefault();
          setActiveIndex(options.length - 1);
        }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (open) commit(activeIndex);
        else openList();
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          closeList();
        }
        break;
      case "Tab":
        if (open) setOpen(false);
        break;
      default:
        if (e.key.length === 1 && !e.altKey && !e.ctrlKey && !e.metaKey) {
          runTypeAhead(e.key);
        }
    }
  }

  return (
    <div
      ref={containerRef}
      className={`flex flex-col gap-1.5 relative ${className}`}
    >
      {label && (
        <label
          htmlFor={triggerId}
          className="text-xs font-medium text-slate-500 uppercase"
        >
          {label}
        </label>
      )}

      {/* Trigger */}
      <button
        ref={triggerRef}
        type="button"
        id={triggerId}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-label={ariaLabel}
        aria-required={required || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open && activeIndex >= 0 ? optionId(activeIndex) : undefined
        }
        className={`
          relative flex items-center gap-1.5 w-full text-left normal-case
          ${TAMANHO_DO_CAMPO[size]}
          border cursor-pointer select-none
          transition-all duration-150
          ${open ? "border-primary ring-1 ring-primary" : warning ? "border-amber-300" : "border-slate-200 hover:border-slate-300"}
          ${disabled ? "opacity-50 cursor-not-allowed bg-slate-50" : "bg-white"}
        `}
      >
        <span
          className={`truncate ${
            warning ? "text-amber-800" : selectedOption ? "text-slate-700" : "text-slate-400"
          }`}
        >
          {selectedOption?.label ?? placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 ml-auto shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* O `required` e o `name` do nativo: um campo escondido carrega o valor
          para a validação e o FormData do formulário. O navegador foca o
          primeiro campo inválido; o foco aqui volta para o combobox. */}
      {(required || name) && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          required={required}
          disabled={disabled}
          value={value}
          onChange={() => {}}
          onFocus={() => triggerRef.current?.focus()}
          className="absolute bottom-0 left-1/2 w-px h-px p-0 opacity-0 pointer-events-none"
        />
      )}

      {/* Dropdown */}
      {open && (
        <span
          ref={marcoRef}
          aria-hidden="true"
          className="fixed top-0 left-0 w-0 h-0 pointer-events-none"
        />
      )}
      {open && (
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-labelledby={label ? triggerId : undefined}
          aria-label={label ? undefined : ariaLabel}
          className={`fixed z-50 min-w-[200px] max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg animate-fade-in-up ${TAMANHO_DA_LETRA[size]}`}
        >
          {options.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-4">
              Nenhuma opção disponível
            </p>
          ) : (
            options.map((opt, index) => {
              const isSelected = opt.value === value;
              const isActive = index === activeIndex;
              return (
                <div
                  key={opt.value}
                  id={optionId(index)}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={(e) => {
                    // Dentro de um <label>, o navegador repassaria o clique ao
                    // botão, que reabriria a lista: o cancelamento corta isso.
                    e.preventDefault();
                    commit(index);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2.5 cursor-pointer transition-colors ${
                    isActive ? "bg-slate-50" : ""
                  } ${
                    isSelected
                      ? "font-medium text-primary bg-primary/5"
                      : "text-slate-700"
                  }`}
                >
                  <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                    {isSelected && (
                      <Check className="w-4 h-4 text-primary" strokeWidth={3} />
                    )}
                  </span>
                  {opt.label}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
