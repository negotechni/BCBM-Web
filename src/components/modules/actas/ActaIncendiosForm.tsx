'use client';

import { useState } from 'react';
import type { ActaIncendiosDatos, AreaIncendioActa } from '@/lib/domain/actas-oficiales';

export function ActaIncendiosForm({
  datos,
  onChange,
}: {
  datos: ActaIncendiosDatos;
  onChange: (next: ActaIncendiosDatos) => void;
}) {
  const [areaTab, setAreaTab] = useState<0 | 1 | 2>(0);

  function setField<K extends keyof ActaIncendiosDatos>(key: K, value: ActaIncendiosDatos[K]) {
    onChange({ ...datos, [key]: value });
  }

  function updateArea(idx: 0 | 1 | 2, patch: Partial<AreaIncendioActa>) {
    const next: [AreaIncendioActa, AreaIncendioActa, AreaIncendioActa] = [
      datos.areas[0],
      datos.areas[1],
      datos.areas[2],
    ];
    next[idx] = { ...next[idx], ...patch };
    setField('areas', next);
  }

  const areaActual = datos.areas[areaTab];

  return (
    <div className="space-y-4">
      {/* Subtipos estructurales */}
      <div className="rounded-lg border border-[#dfe5ea] bg-[#fafbfc] p-3.5">
        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
          Tipo de Incendio Estructural
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#20282f]">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.subtipo_vivienda}
              onChange={(e) => setField('subtipo_vivienda', e.target.checked)}
            />
            <span>Vivienda</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.subtipo_bodega}
              onChange={(e) => setField('subtipo_bodega', e.target.checked)}
            />
            <span>Bodega</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.subtipo_industria_comercio}
              onChange={(e) => setField('subtipo_industria_comercio', e.target.checked)}
            />
            <span>Industria / Comercio</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.subtipo_refineria}
              onChange={(e) => setField('subtipo_refineria', e.target.checked)}
            />
            <span>Refinería</span>
          </label>
        </div>
      </div>

      {/* Áreas afectadas #1, #2, #3 */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
            1. Áreas / Inmuebles afectados (Áreas #1, #2 y #3)
          </div>
          <div className="flex gap-1.5">
            {([0, 1, 2] as const).map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setAreaTab(idx)}
                className={`rounded-md px-3 py-1 text-xs font-bold ${
                  areaTab === idx
                    ? 'bg-[#651a21] text-white'
                    : 'border border-[#d8dfe5] bg-white text-[#42505b] hover:bg-[#f3f5f7]'
                }`}
              >
                {idx === 0 ? 'Área #1 (Principal)' : `Área #${idx + 1}`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="bcbm-label">Nombres y Apellidos (Propietario / Afectado)</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.nombre}
              onChange={(e) => updateArea(areaTab, { nombre: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Cédula</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.cedula}
              onChange={(e) => updateArea(areaTab, { cedula: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="bcbm-label">Edad</label>
              <input
                className="bcbm-input text-xs"
                value={areaActual.edad}
                onChange={(e) => updateArea(areaTab, { edad: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Sexo</label>
              <select
                className="bcbm-input text-xs"
                value={areaActual.sexo}
                onChange={(e) => updateArea(areaTab, { sexo: e.target.value as '' | 'M' | 'F' })}
              >
                <option value="">—</option>
                <option value="M">M</option>
                <option value="F">F</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div>
            <label className="bcbm-label">Área Total (m²)</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.area_total_m2}
              onChange={(e) => updateArea(areaTab, { area_total_m2: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Área Combustionada (m²)</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.area_combustionada_m2}
              onChange={(e) => updateArea(areaTab, { area_combustionada_m2: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Paredes</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Concreto, madera…"
              value={areaActual.paredes}
              onChange={(e) => updateArea(areaTab, { paredes: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Techo</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Zinc, teja…"
              value={areaActual.techo}
              onChange={(e) => updateArea(areaTab, { techo: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Piso</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Cerámica, tierra…"
              value={areaActual.piso}
              onChange={(e) => updateArea(areaTab, { piso: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="bcbm-label">Pérdidas Materiales</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Electrodomésticos, muebles, mercadería…"
              value={areaActual.perdidas_materiales}
              onChange={(e) => updateArea(areaTab, { perdidas_materiales: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Pérdida Económica (C$)</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Córdobas"
              value={areaActual.perdida_cordobas}
              onChange={(e) => updateArea(areaTab, { perdida_cordobas: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Pérdida Económica ($)</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Dólares"
              value={areaActual.perdida_dolares}
              onChange={(e) => updateArea(areaTab, { perdida_dolares: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
          <div>
            <label className="bcbm-label">Adultos</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.adultos_total}
              onChange={(e) => updateArea(areaTab, { adultos_total: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Ad. Hombres</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.adultos_hombres}
              onChange={(e) => updateArea(areaTab, { adultos_hombres: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Ad. Mujeres</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.adultos_mujeres}
              onChange={(e) => updateArea(areaTab, { adultos_mujeres: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Niños</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.ninos_total}
              onChange={(e) => updateArea(areaTab, { ninos_total: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Niñ. Hombres</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.ninos_hombres}
              onChange={(e) => updateArea(areaTab, { ninos_hombres: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Niñ. Mujeres</label>
            <input
              className="bcbm-input text-xs"
              value={areaActual.ninos_mujeres}
              onChange={(e) => updateArea(areaTab, { ninos_mujeres: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="bcbm-label">Observaciones</label>
          <textarea
            rows={2}
            className="bcbm-input text-xs"
            placeholder="Nota: puede adjuntar el croquis de la vivienda en el panel de Evidencias."
            value={areaActual.observaciones}
            onChange={(e) => updateArea(areaTab, { observaciones: e.target.value })}
          />
        </div>
      </div>

      {/* 2. Incendio en Vehículo */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#b8242c]"
            checked={datos.vehiculo.aplica}
            onChange={(e) => setField('vehiculo', { ...datos.vehiculo, aplica: e.target.checked })}
          />
          <span>2. Incendio en Vehículo</span>
        </label>
        {datos.vehiculo.aplica && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
            <div>
              <label className="bcbm-label">Tipo</label>
              <input
                className="bcbm-input text-xs"
                value={datos.vehiculo.tipo}
                onChange={(e) => setField('vehiculo', { ...datos.vehiculo, tipo: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Marca</label>
              <input
                className="bcbm-input text-xs"
                value={datos.vehiculo.marca}
                onChange={(e) => setField('vehiculo', { ...datos.vehiculo, marca: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Placa</label>
              <input
                className="bcbm-input text-xs"
                value={datos.vehiculo.placa}
                onChange={(e) => setField('vehiculo', { ...datos.vehiculo, placa: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Color</label>
              <input
                className="bcbm-input text-xs"
                value={datos.vehiculo.color}
                onChange={(e) => setField('vehiculo', { ...datos.vehiculo, color: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="bcbm-label">Localización</label>
              <input
                className="bcbm-input text-xs"
                value={datos.vehiculo.localizacion}
                onChange={(e) =>
                  setField('vehiculo', { ...datos.vehiculo, localizacion: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="bcbm-label">Daños materiales</label>
              <input
                className="bcbm-input text-xs"
                value={datos.vehiculo.danos_materiales}
                onChange={(e) =>
                  setField('vehiculo', { ...datos.vehiculo, danos_materiales: e.target.value })
                }
              />
            </div>
            <div>
              <label className="bcbm-label">Económica C$</label>
              <input
                className="bcbm-input text-xs"
                value={datos.vehiculo.perdida_cordobas}
                onChange={(e) =>
                  setField('vehiculo', { ...datos.vehiculo, perdida_cordobas: e.target.value })
                }
              />
            </div>
            <div>
              <label className="bcbm-label">Económica $</label>
              <input
                className="bcbm-input text-xs"
                value={datos.vehiculo.perdida_dolares}
                onChange={(e) =>
                  setField('vehiculo', { ...datos.vehiculo, perdida_dolares: e.target.value })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Incendio Forestal / Maleza / Vertedero / Agropecuario */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          3. Incendio Forestal / Maleza / Vertedero / Agropecuario
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#20282f]">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.forestal.forestal}
              onChange={(e) =>
                setField('forestal', { ...datos.forestal, forestal: e.target.checked })
              }
            />
            <span>Forestal</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.forestal.maleza}
              onChange={(e) => setField('forestal', { ...datos.forestal, maleza: e.target.checked })}
            />
            <span>Maleza</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.forestal.vertedero}
              onChange={(e) =>
                setField('forestal', { ...datos.forestal, vertedero: e.target.checked })
              }
            />
            <span>Vertedero / Basurero</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.forestal.agropecuario}
              onChange={(e) =>
                setField('forestal', { ...datos.forestal, agropecuario: e.target.checked })
              }
            />
            <span>Agropecuario</span>
          </label>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="sm:col-span-4">
            <label className="bcbm-label">Localización</label>
            <input
              className="bcbm-input text-xs"
              value={datos.forestal.localizacion}
              onChange={(e) =>
                setField('forestal', { ...datos.forestal, localizacion: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Área Combustionada (m²)</label>
            <input
              className="bcbm-input text-xs"
              value={datos.forestal.area_m2}
              onChange={(e) => setField('forestal', { ...datos.forestal, area_m2: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Manzana</label>
            <input
              className="bcbm-input text-xs"
              value={datos.forestal.manzana}
              onChange={(e) => setField('forestal', { ...datos.forestal, manzana: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Hectárea</label>
            <input
              className="bcbm-input text-xs"
              value={datos.forestal.hectarea}
              onChange={(e) => setField('forestal', { ...datos.forestal, hectarea: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* 4. Investigación */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          4. Investigación (Incendios / Vehículo / Forestal / Maleza / Vertederos / Agropecuario)
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="bcbm-label">Origen</label>
            <input
              className="bcbm-input text-xs"
              value={datos.investigacion.origen}
              onChange={(e) =>
                setField('investigacion', { ...datos.investigacion, origen: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Causa</label>
            <input
              className="bcbm-input text-xs"
              value={datos.investigacion.causa}
              onChange={(e) =>
                setField('investigacion', { ...datos.investigacion, causa: e.target.value })
              }
            />
          </div>
        </div>
      </div>

      {/* 5. Colaboradores y Personal Actuante */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          5. Colaboradores y Personal Actuante
        </div>
        <div className="overflow-x-auto rounded-md border border-[#e7ebee]">
          <table className="bcbm-table text-xs">
            <thead>
              <tr>
                <th>Colaborador</th>
                <th>Detalle / Unidad</th>
                <th className="w-28">Medios</th>
                <th className="w-28">Fuerzas</th>
              </tr>
            </thead>
            <tbody>
              {datos.colaboradores.map((c, idx) => (
                <tr key={c.nombre}>
                  <td className="font-semibold whitespace-nowrap">{c.nombre}</td>
                  <td>
                    <input
                      className="bcbm-input py-1 text-xs"
                      value={c.detalle}
                      onChange={(e) => {
                        const next = [...datos.colaboradores];
                        next[idx] = { ...c, detalle: e.target.value };
                        setField('colaboradores', next);
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className="bcbm-input py-1 text-xs"
                      value={c.medios}
                      onChange={(e) => {
                        const next = [...datos.colaboradores];
                        next[idx] = { ...c, medios: e.target.value };
                        setField('colaboradores', next);
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className="bcbm-input py-1 text-xs"
                      value={c.fuerzas}
                      onChange={(e) => {
                        const next = [...datos.colaboradores];
                        next[idx] = { ...c, fuerzas: e.target.value };
                        setField('colaboradores', next);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <label className="bcbm-label">Personal Actuante (Nombres)</label>
          <textarea
            rows={2}
            className="bcbm-input text-xs"
            value={datos.personal_actuante}
            onChange={(e) => setField('personal_actuante', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
