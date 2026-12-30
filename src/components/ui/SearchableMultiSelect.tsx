'use client';

import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { coincideTokensBusqueda } from '@/lib/domain/constants';

export interface SearchableMultiOption {
  id: number;
  label: string;
  badge?: string;
  sublabel?: string;
  group?: string | null;
  searchText?: string;
  tag?: { text: string; tone?: 'ok' | 'neutral' };
}

interface SearchableMultiSelectProps {
  values: number[];
  onChange: (next: number[]) => void;
  options: SearchableMultiOption[];
  searchPlaceholder?: string;
  emptyText?: string;
  groupAllLabel?: string;
  maxHeightClass?: string;
  disabled?: boolean;
}

export function SearchableMultiSelect({
  values,
  onChange,
  options,
  searchPlaceholder = 'Buscar por carnet, nombre, apellido, rango o compañía…',
  emptyText = 'No hay coincidencias con la búsqueda actual.',
  groupAllLabel = 'Todas las compañías',
  maxHeightClass = 'max-h-48',
  disabled = false,
}: SearchableMultiSelectProps) {
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('');

  const selectedSet = useMemo(() => new Set(values), [values]);

  const selectedItems = useMemo(() => {
    const byId = new Map(options.map((o) => [o.id, o]));
    return values.map((id) => byId.get(id)).filter((x): x is SearchableMultiOption => Boolean(x));
  }, [options, values]);

  const groups = useMemo(() => {
    const set = new Set<string>();
    for (const o of options) {
      if (o.group) set.add(o.group);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [options]);

  const filtered = useMemo(() => {
    return options.filter((o) => {
      if (groupFilter && o.group !== groupFilter) return false;
      if (!query.trim()) return true;
      const hay = `${o.badge ?? ''} ${o.label} ${o.sublabel ?? ''} ${o.group ?? ''} ${o.tag?.text ?? ''} ${o.searchText ?? ''}`;
      return coincideTokensBusqueda(hay, query);
    });
  }, [groupFilter, options, query]);

  function toggle(id: number) {
    if (disabled) return;
    if (selectedSet.has(id)) {
      onChange(values.filter((v) => v !== id));
    } else {
      onChange([...values, id]);
    }
  }

  return (
    <div className="rounded-lg border border-[#d8dfe5] bg-white overflow-hidden">
      {/* Chips de seleccionados siempre visibles */}
      {selectedItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#e7ecef] bg-[#fdf7f7] px-2.5 py-2">
          {selectedItems.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1 rounded-full border border-[#edc7ca] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#651a21]"
            >
              {item.badge && <span className="font-mono font-bold">{item.badge}</span>}
              <span>{item.label}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => toggle(item.id)}
                  className="rounded-full p-0.5 text-[#a31d25] hover:bg-[#fce5e7]"
                  title={`Quitar a ${item.label}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
          {!disabled && selectedItems.length > 1 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="ml-auto text-[11px] font-semibold text-[#a31d25] hover:underline"
            >
              Limpiar ({selectedItems.length})
            </button>
          )}
        </div>
      )}

      {/* Barra de búsqueda y filtro por compañía */}
      <div className="flex flex-col gap-1.5 border-b border-[#e7ecef] bg-[#f8fafc] p-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#7c8a96]" />
          <input
            type="text"
            disabled={disabled}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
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
            disabled={disabled}
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="Filtrar lista por compañía"
            className="rounded-md border border-[#d6dfe7] bg-white px-2 py-1.5 text-xs font-medium text-[#34414c] outline-none focus:border-[#b8242c] sm:w-44"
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

      {/* Lista desplazable con checkboxes */}
      <div className={`${maxHeightClass} divide-y divide-[#f1f4f7] overflow-y-auto p-1`}>
        {filtered.length === 0 ? (
          <div className="px-3 py-5 text-center text-xs text-[#697580]">{emptyText}</div>
        ) : (
          filtered.map((item) => {
            const checked = selectedSet.has(item.id);
            return (
              <label
                key={item.id}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                  checked ? 'bg-[#fdf2f3]' : 'hover:bg-[#f5f7fa]'
                }`}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={checked}
                    onChange={() => toggle(item.id)}
                    className="h-3.5 w-3.5 shrink-0 accent-[#b8242c]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {item.badge && (
                        <span className="shrink-0 rounded bg-[#f8e7e8] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#751b24]">
                          {item.badge}
                        </span>
                      )}
                      <span className="font-semibold text-[#20282f] truncate">{item.label}</span>
                    </span>
                    {item.sublabel && (
                      <span className="block truncate text-[11px] text-[#697580]">
                        {item.sublabel}
                      </span>
                    )}
                  </span>
                </span>
                {item.tag && (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      item.tag.tone === 'ok'
                        ? 'bg-[#eaf7ef] text-[#1f6b40]'
                        : 'bg-[#f1f4f7] text-[#697580]'
                    }`}
                  >
                    {item.tag.text}
                  </span>
                )}
              </label>
            );
          })
        )}
      </div>

      {/* Pie de conteo */}
      <div className="flex items-center justify-between border-t border-[#eef2f5] bg-[#fafbfc] px-2.5 py-1 text-[10px] font-medium text-[#697580]">
        <span>
          {values.length === 1 ? '1 seleccionado' : `${values.length} seleccionados`}
        </span>
        <span>
          Mostrando {filtered.length} de {options.length} disponibles
        </span>
      </div>
    </div>
  );
}
