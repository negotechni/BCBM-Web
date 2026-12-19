'use client';

import type { ActaOtrasEmergenciasDatos } from '@/lib/domain/actas-oficiales';

export function ActaOtrasForm({
  datos,
  onChange,
}: {
  datos: ActaOtrasEmergenciasDatos;
  onChange: (next: ActaOtrasEmergenciasDatos) => void;
}) {
  function setField<K extends keyof ActaOtrasEmergenciasDatos>(
    key: K,
    value: ActaOtrasEmergenciasDatos[K],
  ) {
    onChange({ ...datos, [key]: value });
  }

  return (
    <div className="space-y-4">
      {/* Afectado */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          Persona Afectada / Propietario
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="bcbm-label">Nombres y Apellidos</label>
            <input
              className="bcbm-input text-xs"
              value={datos.afectado.nombre}
              onChange={(e) => setField('afectado', { ...datos.afectado, nombre: e.target.value })}
            />
          </div>
          <div>
            <label className="bcbm-label">Cédula</label>
            <input
              className="bcbm-input text-xs"
              value={datos.afectado.cedula}
              onChange={(e) => setField('afectado', { ...datos.afectado, cedula: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="bcbm-label">Edad</label>
              <input
                className="bcbm-input text-xs"
                value={datos.afectado.edad}
                onChange={(e) => setField('afectado', { ...datos.afectado, edad: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Sexo</label>
              <select
                className="bcbm-input text-xs"
                value={datos.afectado.sexo}
                onChange={(e) =>
                  setField('afectado', { ...datos.afectado, sexo: e.target.value as '' | 'M' | 'F' })
                }
              >
                <option value="">—</option>
                <option value="M">M</option>
                <option value="F">F</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* 1. Circuito */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#b8242c]"
            checked={datos.circuito.aplica}
            onChange={(e) => setField('circuito', { ...datos.circuito, aplica: e.target.checked })}
          />
          <span>Circuito (Cortocircuito / Tendido Eléctrico)</span>
        </label>
        {datos.circuito.aplica && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="bcbm-label">Localización</label>
              <input
                className="bcbm-input text-xs"
                value={datos.circuito.localizacion}
                onChange={(e) =>
                  setField('circuito', { ...datos.circuito, localizacion: e.target.value })
                }
              />
            </div>
            <div>
              <label className="bcbm-label">Voltaje</label>
              <input
                className="bcbm-input text-xs"
                value={datos.circuito.voltaje}
                onChange={(e) => setField('circuito', { ...datos.circuito, voltaje: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">No. Cable</label>
              <input
                className="bcbm-input text-xs"
                value={datos.circuito.no_cable}
                onChange={(e) => setField('circuito', { ...datos.circuito, no_cable: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Tipo de Línea</label>
              <input
                className="bcbm-input text-xs"
                value={datos.circuito.tipo_linea}
                onChange={(e) =>
                  setField('circuito', { ...datos.circuito, tipo_linea: e.target.value })
                }
              />
            </div>
            <div>
              <label className="bcbm-label">No. Transformador</label>
              <input
                className="bcbm-input text-xs"
                value={datos.circuito.no_transformador}
                onChange={(e) =>
                  setField('circuito', { ...datos.circuito, no_transformador: e.target.value })
                }
              />
            </div>
            <div>
              <label className="bcbm-label">Código Cuadrilla</label>
              <input
                className="bcbm-input text-xs"
                value={datos.circuito.codigo_cuadrilla}
                onChange={(e) =>
                  setField('circuito', { ...datos.circuito, codigo_cuadrilla: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="bcbm-label">Notificación</label>
              <input
                className="bcbm-input text-xs"
                value={datos.circuito.notificacion}
                onChange={(e) =>
                  setField('circuito', { ...datos.circuito, notificacion: e.target.value })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* 2. Material Peligroso - Fuga de Gas */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#b8242c]"
            checked={datos.fuga_gas.aplica}
            onChange={(e) => setField('fuga_gas', { ...datos.fuga_gas, aplica: e.target.checked })}
          />
          <span>Material Peligroso — Fuga de Gas</span>
        </label>
        {datos.fuga_gas.aplica && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
            <div>
              <label className="bcbm-label">Marca Cilindro</label>
              <input
                className="bcbm-input text-xs"
                value={datos.fuga_gas.marca_cilindro}
                onChange={(e) =>
                  setField('fuga_gas', { ...datos.fuga_gas, marca_cilindro: e.target.value })
                }
              />
            </div>
            <div>
              <label className="bcbm-label">No. de Serie</label>
              <input
                className="bcbm-input text-xs"
                value={datos.fuga_gas.no_serie}
                onChange={(e) => setField('fuga_gas', { ...datos.fuga_gas, no_serie: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Color</label>
              <input
                className="bcbm-input text-xs"
                value={datos.fuga_gas.color}
                onChange={(e) => setField('fuga_gas', { ...datos.fuga_gas, color: e.target.value })}
              />
            </div>
            <div>
              <label className="bcbm-label">Capacidad</label>
              <select
                className="bcbm-input text-xs"
                value={datos.fuga_gas.capacidad}
                onChange={(e) =>
                  setField('fuga_gas', {
                    ...datos.fuga_gas,
                    capacidad: e.target.value as '' | '10 lbs.' | '25 lbs.' | '100 lbs.',
                  })
                }
              >
                <option value="">Seleccionar…</option>
                <option value="10 lbs.">10 lbs.</option>
                <option value="25 lbs.">25 lbs.</option>
                <option value="100 lbs.">100 lbs.</option>
              </select>
            </div>
            <div className="sm:col-span-4">
              <label className="bcbm-label">Localización</label>
              <input
                className="bcbm-input text-xs"
                value={datos.fuga_gas.localizacion}
                onChange={(e) =>
                  setField('fuga_gas', { ...datos.fuga_gas, localizacion: e.target.value })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Material Peligroso (Otros) */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#b8242c]"
            checked={datos.matpel_otros.aplica}
            onChange={(e) =>
              setField('matpel_otros', { ...datos.matpel_otros, aplica: e.target.checked })
            }
          />
          <span>Material Peligroso (Otros · ONU / Diamante NFPA / Placa / Panel de Seguridad)</span>
        </label>
        {datos.matpel_otros.aplica && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label className="bcbm-label">Localización</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.localizacion}
                  onChange={(e) =>
                    setField('matpel_otros', { ...datos.matpel_otros, localizacion: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Capacidad Contenedor</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.capacidad_contenedor}
                  onChange={(e) =>
                    setField('matpel_otros', {
                      ...datos.matpel_otros,
                      capacidad_contenedor: e.target.value,
                    })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Riesgos</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.riesgos}
                  onChange={(e) =>
                    setField('matpel_otros', { ...datos.matpel_otros, riesgos: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Tipo de Material</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.tipo_material}
                  onChange={(e) =>
                    setField('matpel_otros', { ...datos.matpel_otros, tipo_material: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">No. ONU</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.no_onu}
                  onChange={(e) =>
                    setField('matpel_otros', { ...datos.matpel_otros, no_onu: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Nombre Sustancia</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.nombre_sustancia}
                  onChange={(e) =>
                    setField('matpel_otros', {
                      ...datos.matpel_otros,
                      nombre_sustancia: e.target.value,
                    })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Forma del Contenedor</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.forma_contenedor}
                  onChange={(e) =>
                    setField('matpel_otros', {
                      ...datos.matpel_otros,
                      forma_contenedor: e.target.value,
                    })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">ZAI (Zona Aislamiento Inicial)</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.zai}
                  onChange={(e) =>
                    setField('matpel_otros', { ...datos.matpel_otros, zai: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">ZAP (Zona Acción Protectora)</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.matpel_otros.zap}
                  onChange={(e) =>
                    setField('matpel_otros', { ...datos.matpel_otros, zap: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-md border border-[#e7ebee] bg-[#fafbfc] p-3">
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-bold text-[#20282f]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#b8242c]"
                    checked={datos.matpel_otros.diamante_aplica}
                    onChange={(e) =>
                      setField('matpel_otros', {
                        ...datos.matpel_otros,
                        diamante_aplica: e.target.checked,
                      })
                    }
                  />
                  <span>Diamante NFPA</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    className="bcbm-input py-1 text-xs"
                    placeholder="Azul (Salud)"
                    value={datos.matpel_otros.diamante_azul}
                    onChange={(e) =>
                      setField('matpel_otros', {
                        ...datos.matpel_otros,
                        diamante_azul: e.target.value,
                      })
                    }
                  />
                  <input
                    className="bcbm-input py-1 text-xs"
                    placeholder="Rojo (Inflam.)"
                    value={datos.matpel_otros.diamante_rojo}
                    onChange={(e) =>
                      setField('matpel_otros', {
                        ...datos.matpel_otros,
                        diamante_rojo: e.target.value,
                      })
                    }
                  />
                  <input
                    className="bcbm-input py-1 text-xs"
                    placeholder="Amarillo (Inest.)"
                    value={datos.matpel_otros.diamante_amarillo}
                    onChange={(e) =>
                      setField('matpel_otros', {
                        ...datos.matpel_otros,
                        diamante_amarillo: e.target.value,
                      })
                    }
                  />
                  <input
                    className="bcbm-input py-1 text-xs"
                    placeholder="Blanco (Esp.)"
                    value={datos.matpel_otros.diamante_blanco}
                    onChange={(e) =>
                      setField('matpel_otros', {
                        ...datos.matpel_otros,
                        diamante_blanco: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-bold text-[#20282f]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#b8242c]"
                    checked={datos.matpel_otros.placa_aplica}
                    onChange={(e) =>
                      setField('matpel_otros', {
                        ...datos.matpel_otros,
                        placa_aplica: e.target.checked,
                      })
                    }
                  />
                  <span>Placa / Etiqueta</span>
                </label>
                <input
                  className="bcbm-input py-1 text-xs"
                  placeholder="Color"
                  value={datos.matpel_otros.placa_color}
                  onChange={(e) =>
                    setField('matpel_otros', { ...datos.matpel_otros, placa_color: e.target.value })
                  }
                />
                <input
                  className="bcbm-input py-1 text-xs"
                  placeholder="Clase de Riesgo"
                  value={datos.matpel_otros.placa_clase_riesgo}
                  onChange={(e) =>
                    setField('matpel_otros', {
                      ...datos.matpel_otros,
                      placa_clase_riesgo: e.target.value,
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-bold text-[#20282f]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#b8242c]"
                    checked={datos.matpel_otros.panel_aplica}
                    onChange={(e) =>
                      setField('matpel_otros', {
                        ...datos.matpel_otros,
                        panel_aplica: e.target.checked,
                      })
                    }
                  />
                  <span>Panel de Seguridad</span>
                </label>
                <input
                  className="bcbm-input py-1 text-xs"
                  placeholder="Código de Riesgo"
                  value={datos.matpel_otros.panel_codigo_riesgo}
                  onChange={(e) =>
                    setField('matpel_otros', {
                      ...datos.matpel_otros,
                      panel_codigo_riesgo: e.target.value,
                    })
                  }
                />
                <input
                  className="bcbm-input py-1 text-xs"
                  placeholder="Número ONU"
                  value={datos.matpel_otros.panel_numero_onu}
                  onChange={(e) =>
                    setField('matpel_otros', {
                      ...datos.matpel_otros,
                      panel_numero_onu: e.target.value,
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. Control y Exterminio de Abejas */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#b8242c]"
            checked={datos.abejas.aplica}
            onChange={(e) => setField('abejas', { ...datos.abejas, aplica: e.target.checked })}
          />
          <span>Control y Exterminio de Abejas</span>
        </label>
        {datos.abejas.aplica && (
          <div className="space-y-2.5">
            <div>
              <label className="bcbm-label">Localización</label>
              <input
                className="bcbm-input text-xs"
                value={datos.abejas.localizacion}
                onChange={(e) => setField('abejas', { ...datos.abejas, localizacion: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              <div>
                <label className="bcbm-label">Adultos</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.abejas.adultos_total}
                  onChange={(e) =>
                    setField('abejas', { ...datos.abejas, adultos_total: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Ad. Hombres</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.abejas.adultos_hombres}
                  onChange={(e) =>
                    setField('abejas', { ...datos.abejas, adultos_hombres: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Ad. Mujeres</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.abejas.adultos_mujeres}
                  onChange={(e) =>
                    setField('abejas', { ...datos.abejas, adultos_mujeres: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Niños</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.abejas.ninos_total}
                  onChange={(e) =>
                    setField('abejas', { ...datos.abejas, ninos_total: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Niñ. Hombres</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.abejas.ninos_hombres}
                  onChange={(e) =>
                    setField('abejas', { ...datos.abejas, ninos_hombres: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Niñ. Mujeres</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.abejas.ninos_mujeres}
                  onChange={(e) =>
                    setField('abejas', { ...datos.abejas, ninos_mujeres: e.target.value })
                  }
                />
              </div>
            </div>
            <div>
              <label className="bcbm-label">Observaciones</label>
              <textarea
                rows={2}
                className="bcbm-input text-xs"
                value={datos.abejas.observaciones}
                onChange={(e) =>
                  setField('abejas', { ...datos.abejas, observaciones: e.target.value })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* 5. Derrumbe */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#b8242c]"
            checked={datos.derrumbe.aplica}
            onChange={(e) => setField('derrumbe', { ...datos.derrumbe, aplica: e.target.checked })}
          />
          <span>Derrumbe</span>
        </label>
        {datos.derrumbe.aplica && (
          <div className="space-y-2.5">
            <div>
              <label className="bcbm-label">Localización</label>
              <input
                className="bcbm-input text-xs"
                value={datos.derrumbe.localizacion}
                onChange={(e) =>
                  setField('derrumbe', { ...datos.derrumbe, localizacion: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              <div>
                <label className="bcbm-label">Adultos</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.adultos_total}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, adultos_total: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Ad. Hombres</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.adultos_hombres}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, adultos_hombres: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Ad. Mujeres</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.adultos_mujeres}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, adultos_mujeres: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Niños</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.ninos_total}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, ninos_total: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Niñ. Hombres</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.ninos_hombres}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, ninos_hombres: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Niñ. Mujeres</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.ninos_mujeres}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, ninos_mujeres: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#34414c]">
              <span>Evento relacionado:</span>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#b8242c]"
                  checked={datos.derrumbe.evento_transito}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, evento_transito: e.target.checked })
                  }
                />
                <span>Accidente de tránsito</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#b8242c]"
                  checked={datos.derrumbe.evento_prehospitalaria}
                  onChange={(e) =>
                    setField('derrumbe', {
                      ...datos.derrumbe,
                      evento_prehospitalaria: e.target.checked,
                    })
                  }
                />
                <span>Atención prehospitalaria</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#b8242c]"
                  checked={datos.derrumbe.evento_na}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, evento_na: e.target.checked })
                  }
                />
                <span>N/A</span>
              </label>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <label className="bcbm-label">Rescate: Persona</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.rescate_persona}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, rescate_persona: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Rescate: Animal</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.rescate_animal}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, rescate_animal: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Rescate: Cadáver</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.derrumbe.rescate_cadaver}
                  onChange={(e) =>
                    setField('derrumbe', { ...datos.derrumbe, rescate_cadaver: e.target.value })
                  }
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 6. Animal / Reptil y 7. Recuperación de Cadáver */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.animal_reptil.aplica}
              onChange={(e) =>
                setField('animal_reptil', { ...datos.animal_reptil, aplica: e.target.checked })
              }
            />
            <span>Animal / Reptil</span>
          </label>
          {datos.animal_reptil.aplica && (
            <div className="space-y-2">
              <div>
                <label className="bcbm-label">Tipo de Animal / Reptil</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.animal_reptil.tipo}
                  onChange={(e) =>
                    setField('animal_reptil', { ...datos.animal_reptil, tipo: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Localización</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.animal_reptil.localizacion}
                  onChange={(e) =>
                    setField('animal_reptil', {
                      ...datos.animal_reptil,
                      localizacion: e.target.value,
                    })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Observaciones</label>
                <textarea
                  rows={2}
                  className="bcbm-input text-xs"
                  value={datos.animal_reptil.observaciones}
                  onChange={(e) =>
                    setField('animal_reptil', {
                      ...datos.animal_reptil,
                      observaciones: e.target.value,
                    })
                  }
                />
              </div>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#651a21]">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#b8242c]"
              checked={datos.cadaver.aplica}
              onChange={(e) => setField('cadaver', { ...datos.cadaver, aplica: e.target.checked })}
            />
            <span>Recuperación de Cadáver</span>
          </label>
          {datos.cadaver.aplica && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="bcbm-label">Localización</label>
                  <input
                    className="bcbm-input text-xs"
                    value={datos.cadaver.localizacion}
                    onChange={(e) =>
                      setField('cadaver', { ...datos.cadaver, localizacion: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="bcbm-label">Posición</label>
                  <input
                    className="bcbm-input text-xs"
                    value={datos.cadaver.posicion}
                    onChange={(e) =>
                      setField('cadaver', { ...datos.cadaver, posicion: e.target.value })
                    }
                  />
                </div>
              </div>
              <div>
                <label className="bcbm-label">Sexo</label>
                <select
                  className="bcbm-input text-xs"
                  value={datos.cadaver.sexo}
                  onChange={(e) =>
                    setField('cadaver', {
                      ...datos.cadaver,
                      sexo: e.target.value as '' | 'Masculino' | 'Femenino',
                    })
                  }
                >
                  <option value="">—</option>
                  <option value="Masculino">Masculino</option>
                  <option value="Femenino">Femenino</option>
                </select>
              </div>
              <div>
                <label className="bcbm-label">Vestimenta</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.cadaver.vestimenta}
                  onChange={(e) =>
                    setField('cadaver', { ...datos.cadaver, vestimenta: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="bcbm-label">Señas particulares</label>
                <input
                  className="bcbm-input text-xs"
                  value={datos.cadaver.senas_particulares}
                  onChange={(e) =>
                    setField('cadaver', { ...datos.cadaver, senas_particulares: e.target.value })
                  }
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Otro tipo de emergencia */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5">
        <label className="bcbm-label">Mencione otro tipo de emergencia (si aplica)</label>
        <input
          className="bcbm-input text-xs"
          value={datos.otro_tipo_emergencia}
          onChange={(e) => setField('otro_tipo_emergencia', e.target.value)}
        />
      </div>

      {/* Colaboradores y Refuerzo / Personal Actuante */}
      <div className="rounded-lg border border-[#e0e5e9] p-3.5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[#651a21]">
          Colaboradores y Refuerzo (Personal Actuante)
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
          <label className="bcbm-label">Refuerzo · Personal Actuante (Nombres)</label>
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
