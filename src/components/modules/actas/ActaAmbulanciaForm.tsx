'use client';

import {
  calcularGlasgow,
  type ActaAmbulanciaDatos,
} from '@/lib/domain/actas-oficiales';
import { HOSPITALES_MANAGUA } from '@/lib/domain/hospitales-managua';
import { FirmaTactilPad } from '@/components/ui/FirmaTactilPad';
import { SiluetaLesionesPad } from '@/components/ui/SiluetaLesionesPad';

export function ActaAmbulanciaForm({
  formato,
  datos,
  onChange,
}: {
  formato: 'AMBULANCIA_M20' | 'AMBULANCIA_M19';
  datos: ActaAmbulanciaDatos;
  onChange: (next: ActaAmbulanciaDatos) => void;
}) {
  const esM20 = formato === 'AMBULANCIA_M20';
  const glasgow = calcularGlasgow(datos.glasgow);

  function setField<K extends keyof ActaAmbulanciaDatos>(key: K, value: ActaAmbulanciaDatos[K]) {
    onChange({ ...datos, [key]: value });
  }

  return (
    <div className="space-y-4">
      {/* Encabezado específico del acta física */}
      <div className="rounded-lg border border-[#dfe5ea] bg-[#fafbfc] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {esM20 && (
              <span
                title="Colaboración del Pueblo Japonés"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-bold text-[#20282f]"
              >
                <span className="inline-flex h-3.5 w-5 items-center justify-center rounded-[2px] border border-[#d8dfe5] bg-white">
                  <span className="h-2 w-2 rounded-full bg-[#bc002d]" />
                </span>
                <span>Colaboración del Pueblo Japonés</span>
              </span>
            )}
            <span className="rounded bg-[#651a21] px-2 py-0.5 text-[11px] font-bold text-white">
              {esM20 ? 'UNIDAD M-20' : 'UNIDAD M-19'}
            </span>
          </div>
          <div className="w-full sm:w-44">
            <label htmlFor="amb-corr" className="bcbm-label">
              N° Correlativo físico
            </label>
            <input
              id="amb-corr"
              className="bcbm-input font-mono text-xs"
              placeholder={esM20 ? 'Ej. 0000402' : 'Ej. 00125'}
              value={datos.correlativo}
              onChange={(e) => setField('correlativo', e.target.value)}
            />
          </div>
        </div>

        {/* 3 casillas superiores del acta */}
        <div className="flex flex-wrap gap-3 border-t border-[#e7ebee] pt-2.5 text-xs font-semibold text-[#20282f]">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.categoria_transito}
              onChange={(e) => setField('categoria_transito', e.target.checked)}
            />
            <span>ACCIDENTE DE TRÁNSITO</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.categoria_medica}
              onChange={(e) => setField('categoria_medica', e.target.checked)}
            />
            <span>EMERGENCIAS MÉDICAS</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.categoria_prehospitalaria}
              onChange={(e) => setField('categoria_prehospitalaria', e.target.checked)}
            />
            <span>ATENCIÓN PREHOSPITALARIA</span>
          </label>
        </div>
      </div>

      {/* 1. Solicitante (cédula), Paciente (PX) y Acompañante */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          1. Paciente (PX) y Acompañante
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="bcbm-label">Nombres y Apellidos (PX)</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Nombre completo del paciente"
              value={datos.paciente.nombre}
              onChange={(e) => setField('paciente', { ...datos.paciente, nombre: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">N° Cédula (PX)</label>
            <input
              className="bcbm-input text-xs"
              placeholder="001-000000-0000A"
              value={datos.paciente.cedula}
              onChange={(e) => setField('paciente', { ...datos.paciente, cedula: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="bcbm-label">Sexo</label>
              <select
                className="bcbm-input text-xs"
                value={datos.paciente.sexo}
                onChange={(e) =>
                  setField('paciente', { ...datos.paciente, sexo: e.target.value as '' | 'M' | 'F' })
                }
              >
                <option value="">—</option>
                <option value="M">M</option>
                <option value="F">F</option>
              </select>
            </div>
            <div>
              <label className="bcbm-label">Edad</label>
              <input
                className="bcbm-input text-xs"
                placeholder="Años"
                value={datos.paciente.edad}
                onChange={(e) => setField('paciente', { ...datos.paciente, edad: e.target.value })}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="bcbm-label">Nombre Acompañante</label>
            <input
              className="bcbm-input text-xs"
              value={datos.acompanante.nombre}
              onChange={(e) =>
                setField('acompanante', { ...datos.acompanante, nombre: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">N° Cédula Acompañante</label>
            <input
              className="bcbm-input text-xs"
              value={datos.acompanante.cedula}
              onChange={(e) =>
                setField('acompanante', { ...datos.acompanante, cedula: e.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="bcbm-label">Sexo</label>
              <select
                className="bcbm-input text-xs"
                value={datos.acompanante.sexo}
                onChange={(e) =>
                  setField('acompanante', {
                    ...datos.acompanante,
                    sexo: e.target.value as '' | 'M' | 'F',
                  })
                }
              >
                <option value="">—</option>
                <option value="M">M</option>
                <option value="F">F</option>
              </select>
            </div>
            <div>
              <label className="bcbm-label">Edad</label>
              <input
                className="bcbm-input text-xs"
                value={datos.acompanante.edad}
                onChange={(e) =>
                  setField('acompanante', { ...datos.acompanante, edad: e.target.value })
                }
              />
            </div>
          </div>
        </div>

        <div className="sm:w-64">
          <label className="bcbm-label">Cédula N° del Solicitante (opcional)</label>
          <input
            className="bcbm-input text-xs"
            value={datos.solicitante_cedula}
            onChange={(e) => setField('solicitante_cedula', e.target.value)}
          />
        </div>
      </div>

      {/* 2. RCP */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">2. RCP</div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div>
            <label className="bcbm-label">Inicio</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Ej. 14:15"
              value={datos.rcp.inicio}
              onChange={(e) => setField('rcp', { ...datos.rcp, inicio: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Finalizó</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Ej. 14:32"
              value={datos.rcp.finalizo}
              onChange={(e) => setField('rcp', { ...datos.rcp, finalizo: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">DAE</label>
            <select
              className="bcbm-input text-xs"
              value={datos.rcp.dae}
              onChange={(e) => setField('rcp', { ...datos.rcp, dae: e.target.value as '' | 'SI' | 'NO' })}
            >
              <option value="">—</option>
              <option value="SI">SÍ</option>
              <option value="NO">NO</option>
            </select>
          </div>
          <div>
            <label className="bcbm-label">Fármaco</label>
            <select
              className="bcbm-input text-xs"
              value={datos.rcp.farmaco}
              onChange={(e) =>
                setField('rcp', { ...datos.rcp, farmaco: e.target.value as '' | 'SI' | 'NO' })
              }
            >
              <option value="">—</option>
              <option value="SI">SÍ</option>
              <option value="NO">NO</option>
            </select>
          </div>
        </div>
        <div>
          <label className="bcbm-label">Especifique el Fármaco</label>
          <input
            className="bcbm-input text-xs"
            value={datos.rcp.especifique_farmaco}
            onChange={(e) => setField('rcp', { ...datos.rcp, especifique_farmaco: e.target.value })}
          />
        </div>
      </div>

      {/* 3. Vehículos involucrados (4 en M-20, 3 en M-19) */}
      <details className="rounded-lg border border-[#e0e5e9] p-3.5" open={datos.categoria_transito}>
        <summary className="cursor-pointer text-xs font-bold uppercase tracking-wider text-[#651a21]">
          3. Vehículos involucrados ({datos.vehiculos.length} disponibles en {esM20 ? 'M-20' : 'M-19'})
        </summary>
        <div className="mt-3 space-y-3">
          {datos.vehiculos.map((vh, idx) => (
            <div key={idx} className="rounded-md border border-[#e7ebee] bg-[#fafbfc] p-3 space-y-2">
              <div className="text-[11px] font-bold text-[#34414c]">Vehículo #{idx + 1}</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="bcbm-label">Nombre del Conductor</label>
                  <input
                    className="bcbm-input text-xs"
                    value={vh.conductor}
                    onChange={(e) => {
                      const next = [...datos.vehiculos];
                      next[idx] = { ...vh, conductor: e.target.value };
                      setField('vehiculos', next);
                    }}
                  />
                </div>
                <div>
                  <label className="bcbm-label">N° Cédula</label>
                  <input
                    className="bcbm-input text-xs"
                    value={vh.cedula}
                    onChange={(e) => {
                      const next = [...datos.vehiculos];
                      next[idx] = { ...vh, cedula: e.target.value };
                      setField('vehiculos', next);
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="bcbm-label">Edad</label>
                    <input
                      className="bcbm-input text-xs"
                      value={vh.edad}
                      onChange={(e) => {
                        const next = [...datos.vehiculos];
                        next[idx] = { ...vh, edad: e.target.value };
                        setField('vehiculos', next);
                      }}
                    />
                  </div>
                  <div>
                    <label className="bcbm-label">Sexo</label>
                    <select
                      className="bcbm-input text-xs"
                      value={vh.sexo}
                      onChange={(e) => {
                        const next = [...datos.vehiculos];
                        next[idx] = { ...vh, sexo: e.target.value as '' | 'M' | 'F' };
                        setField('vehiculos', next);
                      }}
                    >
                      <option value="">—</option>
                      <option value="M">M</option>
                      <option value="F">F</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div>
                  <label className="bcbm-label">Tipo de Vehículo</label>
                  <input
                    className="bcbm-input text-xs"
                    placeholder="Moto, Sedán, Camioneta…"
                    value={vh.tipo_vehiculo}
                    onChange={(e) => {
                      const next = [...datos.vehiculos];
                      next[idx] = { ...vh, tipo_vehiculo: e.target.value };
                      setField('vehiculos', next);
                    }}
                  />
                </div>
                <div>
                  <label className="bcbm-label">Marca</label>
                  <input
                    className="bcbm-input text-xs"
                    value={vh.marca}
                    onChange={(e) => {
                      const next = [...datos.vehiculos];
                      next[idx] = { ...vh, marca: e.target.value };
                      setField('vehiculos', next);
                    }}
                  />
                </div>
                <div>
                  <label className="bcbm-label">Placa</label>
                  <input
                    className="bcbm-input text-xs"
                    value={vh.placa}
                    onChange={(e) => {
                      const next = [...datos.vehiculos];
                      next[idx] = { ...vh, placa: e.target.value };
                      setField('vehiculos', next);
                    }}
                  />
                </div>
                <div>
                  <label className="bcbm-label">Color</label>
                  <input
                    className="bcbm-input text-xs"
                    value={vh.color}
                    onChange={(e) => {
                      const next = [...datos.vehiculos];
                      next[idx] = { ...vh, color: e.target.value };
                      setField('vehiculos', next);
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </details>

      {/* 4. Tipo de Lesión, Silueta Anatómica (Frente/Espalda/Perfil) y Estado */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          4. Tipo de Lesión, Silueta Anatómica y Estado del Paciente
        </div>
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-2">
            <label className="bcbm-label">TIPO DE LESIÓN (descripción clínica)</label>
            <textarea
              rows={8}
              className="bcbm-input text-xs leading-relaxed"
              placeholder="Ej. Trauma craneoencefálico moderado, herida abierta en antebrazo derecho, fractura expuesta en pierna izquierda, amputación traumática…"
              value={datos.tipo_lesion}
              onChange={(e) => setField('tipo_lesion', e.target.value)}
            />
            {datos.zonas_lesion.length > 0 && (
              <div className="rounded-lg border border-[#e2e8ee] bg-[#f8fafc] p-2.5 text-[11px] text-[#34414c]">
                <div className="font-bold text-[#651a21] mb-1">
                  Hallazgos marcados en silueta ({datos.zonas_lesion.length}):
                </div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {datos.zonas_lesion.map((z, i) => (
                    <li key={i}>{z}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <SiluetaLesionesPad
              marcas={datos.marcas_lesion ?? []}
              extremidadesPerdidas={datos.extremidades_perdidas ?? []}
              trazos={datos.trazos_lesion ?? []}
              onChange={(next) =>
                onChange({
                  ...datos,
                  marcas_lesion: next.marcas_lesion,
                  extremidades_perdidas: next.extremidades_perdidas,
                  trazos_lesion: next.trazos_lesion,
                  zonas_lesion: next.zonas_lesion,
                  diagrama_lesiones_png: next.diagrama_lesiones_png,
                })
              }
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-3 border-t border-[#edf0f3] pt-2.5 text-xs font-semibold text-[#34414c]">
          {!esM20 && (
            <>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#b8242c]"
                  checked={datos.estado_px.consciente}
                  onChange={(e) =>
                    setField('estado_px', { ...datos.estado_px, consciente: e.target.checked })
                  }
                />
                <span>Consciente</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#b8242c]"
                  checked={datos.estado_px.inconsciente}
                  onChange={(e) =>
                    setField('estado_px', { ...datos.estado_px, inconsciente: e.target.checked })
                  }
                />
                <span>Inconsciente</span>
              </label>
            </>
          )}
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.estado_px.encontrado_fallecido}
              onChange={(e) =>
                setField('estado_px', { ...datos.estado_px, encontrado_fallecido: e.target.checked })
              }
            />
            <span>Encontrado Fallecido</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.estado_px.fallecido_atencion}
              onChange={(e) =>
                setField('estado_px', { ...datos.estado_px, fallecido_atencion: e.target.checked })
              }
            />
            <span>Fallecido durante la Atención</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.estado_px.fallecido_traslado}
              onChange={(e) =>
                setField('estado_px', { ...datos.estado_px, fallecido_traslado: e.target.checked })
              }
            />
            <span>Fallecido durante Traslado</span>
          </label>
        </div>
      </div>

      {/* 5. SAMPLE y ALICIA */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">5. SAMPLE</div>
          <div>
            <label className="bcbm-label">Signos / Síntomas</label>
            <input
              className="bcbm-input text-xs"
              value={datos.sample.signos_sintomas}
              onChange={(e) => setField('sample', { ...datos.sample, signos_sintomas: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-[90px_1fr] gap-2">
            <div>
              <label className="bcbm-label">Alergia</label>
              <select
                className="bcbm-input text-xs"
                value={datos.sample.alergia}
                onChange={(e) =>
                  setField('sample', { ...datos.sample, alergia: e.target.value as '' | 'SI' | 'NO' })
                }
              >
                <option value="">—</option>
                <option value="SI">SÍ</option>
                <option value="NO">NO</option>
              </select>
            </div>
            <div>
              <label className="bcbm-label">Especifique alergia</label>
              <input
                className="bcbm-input text-xs"
                value={datos.sample.alergia_especifique}
                onChange={(e) =>
                  setField('sample', { ...datos.sample, alergia_especifique: e.target.value })
                }
              />
            </div>
          </div>
          <div className="grid grid-cols-[90px_1fr] gap-2">
            <div>
              <label className="bcbm-label">Medicamento</label>
              <select
                className="bcbm-input text-xs"
                value={datos.sample.medicamento}
                onChange={(e) =>
                  setField('sample', {
                    ...datos.sample,
                    medicamento: e.target.value as '' | 'SI' | 'NO',
                  })
                }
              >
                <option value="">—</option>
                <option value="SI">SÍ</option>
                <option value="NO">NO</option>
              </select>
            </div>
            <div>
              <label className="bcbm-label">Especifique medicamento</label>
              <input
                className="bcbm-input text-xs"
                value={datos.sample.medicamento_especifique}
                onChange={(e) =>
                  setField('sample', { ...datos.sample, medicamento_especifique: e.target.value })
                }
              />
            </div>
          </div>
          <div>
            <label className="bcbm-label">Lo último que ingirió</label>
            <input
              className="bcbm-input text-xs"
              value={datos.sample.ultimo_ingirio}
              onChange={(e) => setField('sample', { ...datos.sample, ultimo_ingirio: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Evento relacionado al Trauma</label>
            <input
              className="bcbm-input text-xs"
              value={datos.sample.evento_trauma}
              onChange={(e) => setField('sample', { ...datos.sample, evento_trauma: e.target.value })}
            />
          </div>
        </div>

        <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">6. ALICIA</div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="bcbm-label">Aparición</label>
              <input
                className="bcbm-input text-xs"
                value={datos.alicia.aparicion}
                onChange={(e) => setField('alicia', { ...datos.alicia, aparicion: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Localización</label>
              <input
                className="bcbm-input text-xs"
                value={datos.alicia.localizacion}
                onChange={(e) => setField('alicia', { ...datos.alicia, localizacion: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Intensidad</label>
              <input
                className="bcbm-input text-xs"
                value={datos.alicia.intensidad}
                onChange={(e) => setField('alicia', { ...datos.alicia, intensidad: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Cronología</label>
              <input
                className="bcbm-input text-xs"
                value={datos.alicia.cronologia}
                onChange={(e) => setField('alicia', { ...datos.alicia, cronologia: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Incrementa</label>
              <input
                className="bcbm-input text-xs"
                value={datos.alicia.incrementa}
                onChange={(e) => setField('alicia', { ...datos.alicia, incrementa: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Alivio</label>
              <input
                className="bcbm-input text-xs"
                value={datos.alicia.alivio}
                onChange={(e) => setField('alicia', { ...datos.alicia, alivio: e.target.value })}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 7. Signos Vitales y Escala de Glasgow */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          7. Signos Vitales y Escala de Glasgow
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div>
            <label className="bcbm-label">Pulso · Valor</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Ej. 82 lpm"
              value={datos.signos_vitales.pulso_valor}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, pulso_valor: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Pulso · Frecuencia</label>
            <input
              className="bcbm-input text-xs"
              value={datos.signos_vitales.pulso_frecuencia}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, pulso_frecuencia: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Pulso · Ritmo</label>
            <input
              className="bcbm-input text-xs"
              value={datos.signos_vitales.pulso_ritmo}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, pulso_ritmo: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Respiración · Valor</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Ej. 18 rpm"
              value={datos.signos_vitales.resp_valor}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, resp_valor: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Respiración · Frecuencia</label>
            <input
              className="bcbm-input text-xs"
              value={datos.signos_vitales.resp_frecuencia}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, resp_frecuencia: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Respiración · Ritmo</label>
            <input
              className="bcbm-input text-xs"
              value={datos.signos_vitales.resp_ritmo}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, resp_ritmo: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Temperatura · Valor</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Ej. 36.8 °C"
              value={datos.signos_vitales.temp_valor}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, temp_valor: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Temperatura · Color de piel</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Normal, pálida, cianótica…"
              value={datos.signos_vitales.temp_color}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, temp_color: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Presión Arterial (mm Hg)</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Ej. 120/80"
              value={datos.signos_vitales.presion_arterial}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, presion_arterial: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Oxigenación (SpO₂)</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Ej. 98%"
              value={datos.signos_vitales.oxigenacion}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, oxigenacion: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Glucosa</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Ej. 105 mg/dL"
              value={datos.signos_vitales.glucosa}
              onChange={(e) =>
                setField('signos_vitales', { ...datos.signos_vitales, glucosa: e.target.value })
              }
            />
          </div>
        </div>

        {/* Glasgow interactivo */}
        <div className="rounded-md border border-[#dfe5ea] bg-[#fafbfc] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#20282f]">Escala de Coma de Glasgow</span>
            {glasgow.clasificacion && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  glasgow.nivel === 'leve'
                    ? 'bg-[#eaf7ef] text-[#1c6b42]'
                    : glasgow.nivel === 'moderado'
                      ? 'bg-[#fff6df] text-[#9a630a]'
                      : 'bg-[#fff0f1] text-[#b8242c]'
                }`}
              >
                {glasgow.clasificacion}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="bcbm-label">Abertura Ocular</label>
              <select
                className="bcbm-input text-xs"
                value={datos.glasgow.ocular ?? ''}
                onChange={(e) =>
                  setField('glasgow', {
                    ...datos.glasgow,
                    ocular: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">Sin evaluar</option>
                <option value="4">4 — Espontánea</option>
                <option value="3">3 — Al estímulo Verbal</option>
                <option value="2">2 — Al estímulo doloroso</option>
                <option value="1">1 — Ninguna</option>
              </select>
            </div>
            <div>
              <label className="bcbm-label">Respuesta Verbal</label>
              <select
                className="bcbm-input text-xs"
                value={datos.glasgow.verbal ?? ''}
                onChange={(e) =>
                  setField('glasgow', {
                    ...datos.glasgow,
                    verbal: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">Sin evaluar</option>
                <option value="5">5 — Orientado</option>
                <option value="4">4 — Confuso</option>
                <option value="3">3 — Palabras inadecuadas</option>
                <option value="2">2 — Sonido incomprensible</option>
                <option value="1">1 — Ninguno</option>
              </select>
            </div>
            <div>
              <label className="bcbm-label">Respuesta Motora</label>
              <select
                className="bcbm-input text-xs"
                value={datos.glasgow.motora ?? ''}
                onChange={(e) =>
                  setField('glasgow', {
                    ...datos.glasgow,
                    motora: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">Sin evaluar</option>
                <option value="6">6 — Obedece Órdenes</option>
                <option value="5">5 — Localiza Dolor</option>
                <option value="4">4 — Movimiento de Retirada</option>
                <option value="3">3 — Flexión Hipertónica (Decorticación)</option>
                <option value="2">2 — Extensión Hipertónica (Descerebración)</option>
                <option value="1">1 — Ninguna</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* 8. Identidad desconocida, Objetos entregados y Acta de Rehúso */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          8. Identidad desconocida, Objetos entregados y Acta de Rehúso
        </div>
        <div>
          <label className="bcbm-label">Descripción cuando el (la) PX es de identidad desconocida</label>
          <input
            className="bcbm-input text-xs"
            value={datos.identidad_desconocida_desc}
            onChange={(e) => setField('identidad_desconocida_desc', e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div>
            <label className="bcbm-label">Objetos entregados a</label>
            <select
              className="bcbm-input text-xs"
              value={datos.objetos_entregados.destino}
              onChange={(e) =>
                setField('objetos_entregados', {
                  ...datos.objetos_entregados,
                  destino: e.target.value as '' | 'Hospital' | 'Familiar' | 'Policía' | 'Otros',
                })
              }
            >
              <option value="">No aplica</option>
              <option value="Hospital">Hospital</option>
              <option value="Familiar">Familiar</option>
              <option value="Policía">Policía</option>
              <option value="Otros">Otros</option>
            </select>
          </div>
          <div>
            <label className="bcbm-label">Mencione (si Otros) / Detalle</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Celular, cédula, cartera…"
              value={datos.objetos_entregados.detalle}
              onChange={(e) =>
                setField('objetos_entregados', { ...datos.objetos_entregados, detalle: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Recibe (Nombres y Apellidos)</label>
            <input
              className="bcbm-input text-xs"
              value={datos.objetos_entregados.nombres}
              onChange={(e) =>
                setField('objetos_entregados', { ...datos.objetos_entregados, nombres: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">N° Cédula de quien recibe</label>
            <input
              className="bcbm-input text-xs"
              value={datos.objetos_entregados.cedula}
              onChange={(e) =>
                setField('objetos_entregados', { ...datos.objetos_entregados, cedula: e.target.value })
              }
            />
          </div>
        </div>

        {/* Acta de Rehúso */}
        <div className="rounded-md border border-[#f0d8a1] bg-[#fffbf0] p-3 space-y-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#7a4f06]">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.rehuso.aplica}
              onChange={(e) => setField('rehuso', { ...datos.rehuso, aplica: e.target.checked })}
            />
            <span>ACTA DE REHÚSO ASISTENCIA / TRASLADO (el paciente rechaza traslado o atención)</span>
          </label>
          {datos.rehuso.aplica && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="bcbm-label">Fecha</label>
                <input
                  type="date"
                  className="bcbm-input text-xs"
                  value={datos.rehuso.fecha}
                  onChange={(e) => setField('rehuso', { ...datos.rehuso, fecha: e.target.value })}
                />
              </div>
              <div>
                <label className="bcbm-label">Hora</label>
                <input
                  type="time"
                  className="bcbm-input text-xs"
                  value={datos.rehuso.hora}
                  onChange={(e) => setField('rehuso', { ...datos.rehuso, hora: e.target.value })}
                />
              </div>
              <div>
                <label className="bcbm-label">Nombre paciente (YO)</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.rehuso.nombre_paciente}
                  onChange={(e) =>
                    setField('rehuso', { ...datos.rehuso, nombre_paciente: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">N° Cédula paciente</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.rehuso.cedula_paciente}
                  onChange={(e) =>
                    setField('rehuso', { ...datos.rehuso, cedula_paciente: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Testigo</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.rehuso.testigo}
                  onChange={(e) => setField('rehuso', { ...datos.rehuso, testigo: e.target.value })}
                />
              </div>
              <div>
                <label className="bcbm-label">N° Cédula testigo</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.rehuso.cedula_testigo}
                  onChange={(e) =>
                    setField('rehuso', { ...datos.rehuso, cedula_testigo: e.target.value })
                  }
                />
              </div>
              <div className="sm:col-span-3 pt-1">
                <FirmaTactilPad
                  label="Firma táctil del paciente (Rehúso de asistencia / traslado)"
                  hint="Se estampa automáticamente en el Acta Oficial PDF como respaldo legal."
                  value={datos.firmas?.paciente_rehuso ?? null}
                  onChange={(url) =>
                    setField('firmas', { ...(datos.firmas ?? {}), paciente_rehuso: url })
                  }
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 9. Centro Asistencial, Instituciones y Responsable */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          9. Centro Asistencial, Instituciones y Personal
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div>
            <label className="bcbm-label">Código Hospital (H-1 a H-20)</label>
            <select
              className="bcbm-input text-xs"
              value={datos.centro_asistencial.hospital_codigo}
              onChange={(e) =>
                setField('centro_asistencial', {
                  ...datos.centro_asistencial,
                  hospital_codigo: e.target.value,
                })
              }
            >
              <option value="">Sin traslado / Otro</option>
              {HOSPITALES_MANAGUA.map((h) => (
                <option key={h.codigo} value={h.codigo}>
                  {h.codigo} — {h.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="bcbm-label">Hospital / Clínica (detalle)</label>
            <input
              className="bcbm-input text-xs"
              placeholder="Si H-10/H-17 o nombre adicional"
              value={datos.centro_asistencial.hospital_nombre}
              onChange={(e) =>
                setField('centro_asistencial', {
                  ...datos.centro_asistencial,
                  hospital_nombre: e.target.value,
                })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Médico que recibe</label>
            <input
              className="bcbm-input text-xs"
              value={datos.centro_asistencial.medico}
              onChange={(e) =>
                setField('centro_asistencial', { ...datos.centro_asistencial, medico: e.target.value })
              }
            />
          </div>
          <div>
            <label className="bcbm-label">Código MINSA</label>
            <input
              className="bcbm-input text-xs"
              value={datos.centro_asistencial.codigo_minsa}
              onChange={(e) =>
                setField('centro_asistencial', {
                  ...datos.centro_asistencial,
                  codigo_minsa: e.target.value,
                })
              }
            />
          </div>
        </div>

        {/* Tabla instituciones específica de M-20 o M-19 */}
        <div className="overflow-x-auto rounded-md border border-[#e7ebee]">
          <table className="bcbm-table text-xs">
            <thead>
              <tr>
                <th>Institución ({esM20 ? 'Formato M-20' : 'Formato M-19'})</th>
                <th className="w-28">Participó</th>
                <th>Medios</th>
                <th>Fuerzas</th>
              </tr>
            </thead>
            <tbody>
              {datos.instituciones.map((inst, idx) => (
                <tr key={inst.nombre}>
                  <td className="font-semibold whitespace-nowrap">{inst.nombre}</td>
                  <td>
                    <select
                      className="bcbm-input py-1 text-xs"
                      value={inst.participo}
                      onChange={(e) => {
                        const next = [...datos.instituciones];
                        next[idx] = { ...inst, participo: e.target.value as '' | 'SI' | 'NO' };
                        setField('instituciones', next);
                      }}
                    >
                      <option value="">—</option>
                      <option value="SI">SÍ</option>
                      <option value="NO">NO</option>
                    </select>
                  </td>
                  <td>
                    <input
                      className="bcbm-input py-1 text-xs"
                      value={inst.medios}
                      onChange={(e) => {
                        const next = [...datos.instituciones];
                        next[idx] = { ...inst, medios: e.target.value };
                        setField('instituciones', next);
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className="bcbm-input py-1 text-xs"
                      value={inst.fuerzas}
                      onChange={(e) => {
                        const next = [...datos.instituciones];
                        next[idx] = { ...inst, fuerzas: e.target.value };
                        setField('instituciones', next);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="bcbm-label">Responsable de Unidad</label>
            <input
              className="bcbm-input text-xs"
              value={datos.responsable_unidad}
              onChange={(e) => setField('responsable_unidad', e.target.value)}
            />
          </div>
          <div>
            <label className="bcbm-label">Personal</label>
            <input
              className="bcbm-input text-xs"
              value={datos.personal}
              onChange={(e) => setField('personal', e.target.value)}
            />
          </div>
        </div>

        {/* Firmas digitales táctiles para entrega en hospital y responsable de unidad */}
        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
          <FirmaTactilPad
            label="Firma de médico / familiar receptor"
            hint="Recepción del paciente en hospital o entrega de pertenencias."
            value={datos.firmas?.receptor_hospital ?? null}
            onChange={(url) =>
              setField('firmas', { ...(datos.firmas ?? {}), receptor_hospital: url })
            }
          />
          <FirmaTactilPad
            label="Firma del responsable de unidad"
            hint="Se estampa en el recuadro oficial de Firma y Sello del PDF."
            value={datos.firmas?.responsable_unidad ?? null}
            onChange={(url) =>
              setField('firmas', { ...(datos.firmas ?? {}), responsable_unidad: url })
            }
          />
        </div>
      </div>
    </div>
  );
}
