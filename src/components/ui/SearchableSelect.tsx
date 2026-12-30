'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { coincideTokensBusqueda } from '@/lib/domain/constants';

export interface SearchableOption {
  value: string;
  label: string;
  /** Insignia compacta a la izquierda, ej. "#1040" o "M-19" */
  badge?: string;
  /** Línea secundaria descriptiva, ej. "Bombero · Quinta Compañía" */
  sublabel?: string;
  /** Etiqueta a la derecha, ej. "En guardia", "Apoyo", "Operativo" */
  tag?: { text: string; tone?: 'ok' | 'warning' | 'neutral' };
  /** Grupo opcional para filtrado rápido (ej. compañía) */
  group?: string | null;
  /** Texto adicional para coincidir en la búsqueda */
  searchText?: string;
}

interface SearchableSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  enableGroupFilter?: boolean;
  groupAllLabel?: string;
  className?: string;
  ariaLabel?: string;
}

export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder = 'Seleccionar…',
  searchPlaceholder = 'Buscar por nombre, carnet, rango o código…',
  emptyText = 'Sin coincidencias.',
  disabled = false,
  required = false,
  clearable = true,
  enableGroupFilter = false,
  groupAllLabel = 'Todas las compañías',
  className = '',
  ariaLabel,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);

  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const groups = useMemo(() => {
    if (!enableGroupFilter) return [];
    const set = new Set<string>();
    for (const o of options) {
      if (o.group) set.add(o.group);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [enableGroupFilter, options]);

  const filtered = useMemo(() => {
    return options.filter((o) => {
      if (groupFilter && o.group !== groupFilter) return false;
      if (!query.trim()) return true;
      const hay = `${o.badge ?? ''} ${o.label} ${o.sublabel ?? ''} ${o.group ?? ''} ${o.tag?.text ?? ''} ${o.searchText ?? ''}`;
      return coincideTokensBusqueda(hay, query);
    });
  }, [groupFilter, options, query]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, groupFilter, open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => searchInputRef.current?.focus(), 10);
    function onDocMouseDown(ev: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocMouseDown);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', onDocMouseDown);
    };
  }, [open]);

  function seleccionar(val: string) {
    onChange(val);
    setOpen(false);
    setQuery('');
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!disabled) setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[highlightIdx];
      if (target) seleccionar(target.value);
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {/* Input oculto para mantener validación HTML5 required en formularios */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          disabled={disabled}
          value={value}
          onChange={() => {}}
          className="pointer-events-none absolute bottom-0 left-1/2 h-0 w-0 opacity-0"
        />
      )}

      <div
        role="combobox"
        id={id}
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`bcbm-input flex min-h-[38px] items-center justify-between gap-2 text-left transition-colors ${
          disabled
            ? 'cursor-not-allowed bg-[#f3f5f7] text-[#8b96a0]'
            : 'cursor-pointer bg-white hover:border-[#b9c5cf]'
        } ${open ? 'border-[#b8242c] ring-2 ring-[#b8242c]/15' : ''}`}
      >
        <div className="min-w-0 flex-1 truncate">
          {selected ? (
            <div className="flex items-center gap-1.5 truncate">
              {selected.badge && (
                <span className="shrink-0 rounded bg-[#f8e7e8] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#751b24]">
                  {selected.badge}
                </span>
              )}
              <span className="truncate font-semibold text-[#20282f]">{selected.label}</span>
              {selected.sublabel && (
                <span className="hidden truncate text-[11px] text-[#697580] sm:inline">
                  · {selected.sublabel}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[#7c8a96]">{placeholder}</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {clearable && !disabled && value && (
            <button
              type="button"
              title="Limpiar selección"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setQuery('');
              }}
              className="rounded p-0.5 text-[#7c8a96] hover:bg-[#edf1f4] hover:text-[#20282f]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[#697580] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </div>

      {open && !disabled && (
        <div className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-lg border border-[#cfd8e0] bg-white shadow-xl">
          {/* Barra de búsqueda + filtro de grupo */}
          <div className="border-b border-[#e7ecef] bg-[#f8fafc] p-2 space-y-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#7c8a96]" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full rounded-md border border-[#d6dfe7] bg-white py-1.5 pl-8 pr-7 text-xs text-[#20282f] outline-none focus:border-[#b8242c]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-1.5 top-1.5 rounded p-0.5 text-[#7c8a96] hover:bg-[#edf1f4]"
                  title="Limpiar búsqueda"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {groups.length > 1 && (
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="w-full rounded-md border border-[#d6dfe7] bg-white px-2 py-1 text-[11px] font-medium text-[#34414c] outline-none focus:border-[#b8242c]"
              >
                <option value="">{groupAllLabel}</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Lista de opciones */}
          <ul id={listboxId} role="listbox" className="max-h-60 overflow-y-auto divide-y divide-[#f1f4f7] p-1">
            {clearable && !required && value && (
              <li>
                <button
                  type="button"
                  onClick={() => seleccionar('')}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[#697580] hover:bg-[#f5f7fa]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{placeholder}</span>
                </button>
              </li>
            )}

            {filtered.length === 0 ? (
              <li className="px-3 py-5 text-center text-xs text-[#697580]">{emptyText}</li>
            ) : (
              filtered.map((o, idx) => {
                const isSelected = o.value === value;
                const isHighlighted = idx === highlightIdx;
                return (
                  <li key={o.value} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onClick={() => seleccionar(o.value)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-[#fdf2f3] text-[#751b24]'
                          : isHighlighted
                            ? 'bg-[#f3f6f9] text-[#20282f]'
                            : 'text-[#20282f] hover:bg-[#f3f6f9]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {o.badge && (
                            <span className="shrink-0 rounded bg-[#f8e7e8] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#751b24]">
                              {o.badge}
                            </span>
                          )}
                          <span className="font-semibold truncate">{o.label}</span>
                        </div>
                        {o.sublabel && (
                          <div className="mt-0.5 truncate text-[11px] text-[#697580]">
                            {o.sublabel}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {o.tag && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              o.tag.tone === 'ok'
                                ? 'bg-[#eaf7ef] text-[#1f6b40]'
                                : o.tag.tone === 'warning'
                                  ? 'bg-[#fff3d5] text-[#8a5d10]'
                                  : 'bg-[#edf1f4] text-[#546470]'
                            }`}
                          >
                            {o.tag.text}
                          </span>
                        )}
                        {isSelected && <Check className="h-3.5 w-3.5 text-[#b8242c]" />}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {options.length > 8 && (
            <div className="border-t border-[#eef2f5] bg-[#fafbfc] px-2.5 py-1 text-[10px] font-medium text-[#697580]">
              Mostrando {filtered.length} de {options.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
