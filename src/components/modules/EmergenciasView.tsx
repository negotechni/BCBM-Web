'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Compass,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileDown,
  Loader2,
  MapPin,
  MapPinCheck,
  Navigation,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Timer,
  Trash2,
  Truck,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  construirReferenciaNicaragua,
  formatearCronometro,
  segundosDesdeManagua,
  textoFichaWhatsapp,
  urlGoogleMaps,
  urlWaze,
  urlWhatsappCompartir,
} from '@/lib/domain/cabina-helpers';
import { guardarBorrador, leerBorrador, limpiarBorrador } from '@/lib/offline/draft-storage';
import {
  ESTADO_EMERGENCIA_LABELS,
  MESES_ES,
  PRIORIDAD_LABELS,
  RESULTADO_LABELS,
} from '@/lib/domain/constants';
import {
  ahoraManaguaIso,
  formatearFechaHora,
  mesAnioActualManagua,
} from '@/lib/domain/datetime';
import type {
  DespachoCatalogos,
  EmergenciaRow,
  EstadoEmergenciaDb,
  PrioridadEmergencia,
  ResultadoEmergencia,
  SalidaView,
  TipoEmergenciaRow,
} from '@/lib/domain/types';
import { useCabinaRealtime, useLiveTick } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { DateTimeInput } from '@/components/ui/DateTimeInput';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { Modal } from '@/components/ui/Modal';
import { EvidenciasPanel } from '@/components/ui/EvidenciasPanel';
import { ActaOficialPanel } from './ActaOficialPanel';
import { DespachoView } from './DespachoView';

function tonoEstadoEmergencia(e: EstadoEmergenciaDb): 'warning' | 'ok' | 'neutral' {
  if (e === 'REPORTADA') return 'warning';
  if (e === 'EN_CURSO') return 'ok';
  return 'neutral';
}

function refActa(e: { id: number; numero_acta: string | null }): string {
  return e.numero_acta?.trim() ? e.numero_acta : `#${e.id}`;
}

export function EmergenciasView() {
  const actual = useMemo(() => mesAnioActualManagua(), []);
  const [mes, setMes] = useState(actual.mes);
  const [anio, setAnio] = useState(actual.anio);
  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState('');
  const [numeroFiltro, setNumeroFiltro] = useState('');
  const [escuadraFiltro, setEscuadraFiltro] = useState('');

  const [emergencias, setEmergencias] = useState<EmergenciaRow[]>([]);
  const [tipos, setTipos] = useState<TipoEmergenciaRow[]>([]);
  const [escuadras, setEscuadras] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Modal crear/editar acta
  const [modalForm, setModalForm] = useState(false);
  const [editando, setEditando] = useState<EmergenciaRow | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [fActa, setFActa] = useState('');
  const [fFecha, setFFecha] = useState(ahoraManaguaIso());
  const [fTipoId, setFTipoId] = useState('');
  const [fPrioridad, setFPrioridad] = useState('');
  const [fDireccion, setFDireccion] = useState('');
  const [fSolicitante, setFSolicitante] = useState('');
  const [fTelefono, setFTelefono] = useState('');
  const [fEscuadra, setFEscuadra] = useState('');
  const [fDescripcion, setFDescripcion] = useState('');
  const [fLat, setFLat] = useState<number | null>(null);
  const [fLon, setFLon] = useState<number | null>(null);

  // Buscador de ubicación Nominatim + asistente de referencia nicaragüense
  const [mostrarUbicacion, setMostrarUbicacion] = useState(false);
  const [refQuery, setRefQuery] = useState('');
  const [buscandoRef, setBuscandoRef] = useState(false);
  const [lugares, setLugares] = useState<{ nombre: string; latitud: number; longitud: number }[]>([]);
  const [avisoRef, setAvisoRef] = useState<string | null>(null);
  const [nicPunto, setNicPunto] = useState('');
  const [nicCuadras, setNicCuadras] = useState('1 cuadra');
  const [nicRumbo, setNicRumbo] = useState('al lago');
  const [nicComp, setNicComp] = useState('');

  // Despacho inicial opcional (solo al crear)
  const [despacharAlGuardar, setDespacharAlGuardar] = useState(false);
  const [catDespacho, setCatDespacho] = useState<DespachoCatalogos | null>(null);
  const [dSoloGuardia, setDSoloGuardia] = useState(true);
  const [dUnidadId, setDUnidadId] = useState('');
  const [dOperadorId, setDOperadorId] = useState('');
  const [dJefeId, setDJefeId] = useState('');
  const [dParticipantes, setDParticipantes] = useState<number[]>([]);
  const [dSalida, setDSalida] = useState(ahoraManaguaIso());
  const [copiadoId, setCopiadoId] = useState<number | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);
  const [borradorRestaurado, setBorradorRestaurado] = useState(false);

  const DRAFT_EMERGENCIA_KEY = 'bcbm_draft_nueva_emergencia';

  // Modal detalle / salidas
  const [detalleActa, setDetalleActa] = useState<EmergenciaRow | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  // Modal movimiento rápido (cuando el acta tiene 1 o varias unidades pendientes)
  const [modalMov, setModalMov] = useState<{
    esLlegada: boolean;
    pendientes: SalidaView[];
    actaRef: string;
  } | null>(null);
  const [movSalidaId, setMovSalidaId] = useState('');
  const [movFecha, setMovFecha] = useState(ahoraManaguaIso());
  const [movError, setMovError] = useState<string | null>(null);
  const [movSubmitting, setMovSubmitting] = useState(false);

  // Modal cerrar acta
  const [modalCerrar, setModalCerrar] = useState<EmergenciaRow | null>(null);
  const [cDescFinal, setCDescFinal] = useState('');
  const [cResultado, setCResultado] = useState<ResultadoEmergencia | ''>('');
  const [cError, setCError] = useState<string | null>(null);
  const [cSubmitting, setCSubmitting] = useState(false);

  // Modal tipos de emergencia
  const [modalTipos, setModalTipos] = useState(false);
  const [tipoEdit, setTipoEdit] = useState<TipoEmergenciaRow | null>(null);
  const [tipoNombre, setTipoNombre] = useState('');
  const [tipoError, setTipoError] = useState<string | null>(null);
  const [tipoSaving, setTipoSaving] = useState(false);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        mes: String(mes),
        anio: String(anio),
      });
      if (estadoFiltro) qs.set('estado', estadoFiltro);
      if (tipoFiltro) qs.set('tipoId', tipoFiltro);
      if (numeroFiltro.trim()) qs.set('numero', numeroFiltro.trim());
      if (escuadraFiltro) qs.set('escuadra', escuadraFiltro);

      const data = await apiFetch<{
        emergencias: EmergenciaRow[];
        tipos: TipoEmergenciaRow[];
        escuadras: string[];
      }>(`/api/emergencias?${qs.toString()}`);

      setEmergencias(data.emergencias);
      setTipos(data.tipos);
      setEscuadras(data.escuadras);
      setSelectedId((prev) =>
        prev && data.emergencias.some((e) => e.id === prev)
          ? prev
          : (data.emergencias[0]?.id ?? null),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron consultar las emergencias.');
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, [anio, escuadraFiltro, estadoFiltro, mes, numeroFiltro, tipoFiltro]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useCabinaRealtime({
    tablas: ['emergencia', 'salida_unidad', 'unidad'],
    onChange: () => {
      void cargar(true);
    },
  });

  const tieneActivas = useMemo(
    () => emergencias.some((e) => (e.salidas ?? []).some((s) => !s.retorno)),
    [emergencias],
  );
  const ahoraMs = useLiveTick(tieneActivas, 1000);

  const seleccionada = useMemo(
    () => emergencias.find((e) => e.id === selectedId) ?? null,
    [emergencias, selectedId],
  );

  const salidasSel = useMemo(() => seleccionada?.salidas ?? [], [seleccionada]);
  const pendientesLlegada = useMemo(
    () => salidasSel.filter((s) => !s.llegada && !s.retorno),
    [salidasSel],
  );
  const pendientesRetorno = useMemo(
    () => salidasSel.filter((s) => Boolean(s.llegada) && !s.retorno),
    [salidasSel],
  );

  function limpiarFiltros() {
    setEstadoFiltro('');
    setTipoFiltro('');
    setNumeroFiltro('');
    setEscuadraFiltro('');
    setMes(actual.mes);
    setAnio(actual.anio);
  }

  async function abrirFormulario(em: EmergenciaRow | null) {
    setEditando(em);
    setFormError(null);
    const nowIso = ahoraManaguaIso();
    const borrador = !em
      ? leerBorrador<{
          fActa: string;
          fTipoId: string;
          fPrioridad: string;
          fDireccion: string;
          fSolicitante: string;
          fTelefono: string;
          fEscuadra: string;
          fDescripcion: string;
          fLat: number | null;
          fLon: number | null;
        }>(DRAFT_EMERGENCIA_KEY)
      : null;

    setBorradorRestaurado(Boolean(borrador));
    setFActa(em?.numero_acta ?? borrador?.fActa ?? '');
    setFFecha(em?.fecha_hora ?? nowIso);
    setFTipoId(em?.tipo_id ? String(em.tipo_id) : (borrador?.fTipoId ?? ''));
    setFPrioridad(em?.prioridad ?? borrador?.fPrioridad ?? '');
    setFDireccion(em?.direccion ?? borrador?.fDireccion ?? '');
    setFSolicitante(em?.solicitante ?? borrador?.fSolicitante ?? '');
    setFTelefono(em?.telefono ?? borrador?.fTelefono ?? '');
    setFEscuadra(em?.escuadra ?? borrador?.fEscuadra ?? '');
    setFDescripcion(em?.descripcion ?? borrador?.fDescripcion ?? '');
    setFLat(em?.latitud ?? borrador?.fLat ?? null);
    setFLon(em?.longitud ?? borrador?.fLon ?? null);
    setMostrarUbicacion(Boolean(em?.latitud ?? borrador?.fLat));
    setRefQuery('');
    setLugares([]);
    setAvisoRef(null);

    setDespacharAlGuardar(false);
    setDUnidadId('');
    setDOperadorId('');
    setDJefeId('');
    setDParticipantes([]);
    setDSalida(nowIso);
    setModalForm(true);

    if (!em) {
      try {
        const cat = await apiFetch<DespachoCatalogos>('/api/despacho/catalogos');
        setCatDespacho(cat);
        setDSoloGuardia(Boolean(cat.turnoActivo && cat.turnoActivo.presentesIds.length > 0));
      } catch {
        setCatDespacho(null);
      }
    }
  }

  const dPresentesSet = useMemo(
    () => new Set(catDespacho?.turnoActivo?.presentesIds ?? []),
    [catDespacho],
  );

  const dPersonalVisible = useMemo(() => {
    const lista = catDespacho?.personal ?? [];
    if (dSoloGuardia && catDespacho?.turnoActivo && dPresentesSet.size > 0) {
      return lista.filter((p) => dPresentesSet.has(p.id));
    }
    return lista;
  }, [catDespacho, dPresentesSet, dSoloGuardia]);

  const dUnidadesDisponibles = useMemo(
    () => (catDespacho?.unidades ?? []).filter((u) => u.estado === 'DISPONIBLE'),
    [catDespacho],
  );

  const dOperadoresAutorizados = useMemo(() => {
    if (!catDespacho || !dUnidadId) return [];
    const uid = Number(dUnidadId);
    const todas = new Set(catDespacho.operadorTodasIds);
    return dPersonalVisible.filter(
      (p) => todas.has(p.id) || (catDespacho.operadorUnidades[p.id] ?? []).includes(uid),
    );
  }, [catDespacho, dPersonalVisible, dUnidadId]);

  async function copiarFicha(em: EmergenciaRow) {
    const texto = textoFichaWhatsapp({
      acta: `Acta ${refActa(em)}`,
      tipo: em.tipo_nombre || 'Sin clasificar',
      prioridad: em.prioridad,
      direccion: em.direccion,
      escuadra: em.escuadra,
      unidades: (em.salidas ?? []).map((s) => s.unidad_codigo),
      latitud: em.latitud,
      longitud: em.longitud,
    });
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoId(em.id);
      setOkMsg(`Ficha de Acta ${refActa(em)} copiada lista para pegar en WhatsApp.`);
      window.setTimeout(() => setCopiadoId((prev) => (prev === em.id ? null : prev)), 2500);
    } catch {
      setError('No se pudo acceder al portapapeles del navegador.');
    }
  }

  async function registrarMovUnClic(salida: SalidaView, esLlegada: boolean) {
    if (quickBusy) return;
    setQuickBusy(true);
    setError(null);
    try {
      const endpoint = esLlegada
        ? `/api/despacho/${salida.id}/llegada`
        : `/api/despacho/${salida.id}/retorno`;
      const res = await apiFetch<{ mensaje: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ fecha: ahoraManaguaIso() }),
      });
      setOkMsg(`${salida.unidad_codigo}: ${res.mensaje}`);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setQuickBusy(false);
    }
  }

  useEffect(() => {
    if (!modalForm || editando) return;
    const tieneTexto = Boolean(
      fActa.trim() ||
        fDireccion.trim() ||
        fSolicitante.trim() ||
        fTelefono.trim() ||
        fDescripcion.trim() ||
        fTipoId ||
        fPrioridad,
    );
    if (!tieneTexto) return;
    guardarBorrador(DRAFT_EMERGENCIA_KEY, {
      fActa,
      fTipoId,
      fPrioridad,
      fDireccion,
      fSolicitante,
      fTelefono,
      fEscuadra,
      fDescripcion,
      fLat,
      fLon,
    });
  }, [
    editando,
    fActa,
    fDescripcion,
    fDireccion,
    fEscuadra,
    fLat,
    fLon,
    fPrioridad,
    fSolicitante,
    fTelefono,
    fTipoId,
    modalForm,
  ]);

  function descartarBorradorActa() {
    limpiarBorrador(DRAFT_EMERGENCIA_KEY);
    setBorradorRestaurado(false);
    setFActa('');
    setFTipoId('');
    setFPrioridad('');
    setFDireccion('');
    setFSolicitante('');
    setFTelefono('');
    setFEscuadra('');
    setFDescripcion('');
    setFLat(null);
    setFLon(null);
  }

  useEffect(() => {
    if (!dOperadoresAutorizados.some((p) => String(p.id) === dOperadorId)) {
      setDOperadorId('');
    }
  }, [dOperadoresAutorizados, dOperadorId]);

  async function buscarReferencia() {
    if (buscandoRef) return;
    setAvisoRef(null);
    setLugares([]);
    const q = refQuery.trim();
    if (q.length < 3 || q.length > 150) {
      setAvisoRef('Escribe una referencia de entre 3 y 150 caracteres.');
      return;
    }
    setBuscandoRef(true);
    try {
      const res = await apiFetch<{ lugares: { nombre: string; latitud: number; longitud: number }[] }>(
        `/api/ubicacion/buscar?q=${encodeURIComponent(q)}`,
      );
      setLugares(res.lugares);
      setAvisoRef(
        res.lugares.length === 0
          ? 'Sin coincidencias en Managua.'
          : 'Selecciona un resultado para fijar las coordenadas.',
      );
    } catch (err) {
      setAvisoRef(
        err instanceof Error
          ? err.message
          : 'Consulta no disponible. Puedes guardar la dirección manualmente.',
      );
    } finally {
      setBuscandoRef(false);
    }
  }

  async function guardarActa(e: React.FormEvent) {
    e.preventDefault();
    if (formSubmitting) return;
    setFormError(null);

    if (!editando && despacharAlGuardar && (!dUnidadId || !dOperadorId)) {
      setFormError('Selecciona la unidad disponible y un operador autorizado para el despacho inicial.');
      return;
    }

    setFormSubmitting(true);
    try {
      const res = await apiFetch<{ id: number; mensaje: string }>('/api/emergencias', {
        method: 'POST',
        body: JSON.stringify({
          id: editando?.id ?? null,
          version: editando?.version ?? 0,
          numero_acta: fActa,
          fecha_hora: fFecha,
          escuadra: fEscuadra,
          solicitante: fSolicitante,
          telefono: fTelefono,
          direccion: fDireccion,
          descripcion: fDescripcion,
          tipo_id: fTipoId ? Number(fTipoId) : null,
          prioridad: fPrioridad || null,
          latitud: fLat,
          longitud: fLon,
          despacho:
            !editando && despacharAlGuardar
              ? {
                  unidadId: Number(dUnidadId),
                  operadorId: Number(dOperadorId),
                  jefeId: dJefeId ? Number(dJefeId) : null,
                  participantes: dParticipantes,
                  salida: dSalida,
                }
              : null,
        }),
      });
      if (!editando) {
        limpiarBorrador(DRAFT_EMERGENCIA_KEY);
        setBorradorRestaurado(false);
      }
      setModalForm(false);
      setOkMsg(res.mensaje);
      if (!editando && fFecha.length >= 7) {
        setAnio(Number(fFecha.slice(0, 4)));
        setMes(Number(fFecha.slice(5, 7)));
        setEstadoFiltro('');
        setTipoFiltro('');
        setNumeroFiltro('');
        setEscuadraFiltro('');
      }
      setSelectedId(res.id);
      await cargar();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el acta.');
    } finally {
      setFormSubmitting(false);
    }
  }

  async function abrirDetalle(id: number) {
    setCargandoDetalle(true);
    setError(null);
    try {
      const res = await apiFetch<{ emergencia: EmergenciaRow }>(`/api/emergencias/${id}`);
      setDetalleActa(res.emergencia);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir el detalle del acta.');
    } finally {
      setCargandoDetalle(false);
    }
  }

  function abrirMovimientoRapido(esLlegada: boolean) {
    if (!seleccionada) return;
    const pendientes = esLlegada ? pendientesLlegada : pendientesRetorno;
    if (pendientes.length === 0) return;
    setMovError(null);
    setMovFecha(ahoraManaguaIso());
    setMovSalidaId(String(pendientes[0].id));
    setModalMov({ esLlegada, pendientes, actaRef: refActa(seleccionada) });
  }

  async function confirmarMovimientoRapido(e: React.FormEvent) {
    e.preventDefault();
    if (!modalMov || !movSalidaId || movSubmitting) return;
    setMovSubmitting(true);
    setMovError(null);
    try {
      const ep = modalMov.esLlegada
        ? `/api/despacho/${movSalidaId}/llegada`
        : `/api/despacho/${movSalidaId}/retorno`;
      const res = await apiFetch<{ mensaje: string }>(ep, {
        method: 'POST',
        body: JSON.stringify({ fecha: movFecha }),
      });
      setModalMov(null);
      setOkMsg(res.mensaje);
      await cargar();
    } catch (err) {
      setMovError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setMovSubmitting(false);
    }
  }

  function abrirCierre(em: EmergenciaRow) {
    const sinRetorno = (em.salidas ?? []).filter((s) => !s.retorno);
    if (sinRetorno.length > 0) {
      setError(
        `Unidades pendientes de retorno: ${sinRetorno.map((s) => s.unidad_codigo).join(', ')}. Registra sus retornos antes de cerrar.`,
      );
      return;
    }
    setCError(null);
    setCDescFinal(em.descripcion_final ?? em.descripcion ?? '');
    setCResultado(em.resultado ?? '');
    setModalCerrar(em);
  }

  async function confirmarCierre(e: React.FormEvent) {
    e.preventDefault();
    if (!modalCerrar || cSubmitting) return;
    setCSubmitting(true);
    setCError(null);
    try {
      const res = await apiFetch<{ mensaje: string }>(
        `/api/emergencias/${modalCerrar.id}/cerrar`,
        {
          method: 'POST',
          body: JSON.stringify({
            version: modalCerrar.version,
            descripcion_final: cDescFinal,
            resultado: cResultado || null,
          }),
        },
      );
      setModalCerrar(null);
      setDetalleActa(null);
      setOkMsg(res.mensaje);
      await cargar();
    } catch (err) {
      setCError(err instanceof Error ? err.message : 'No se pudo cerrar la emergencia.');
    } finally {
      setCSubmitting(false);
    }
  }

  async function eliminarSeleccionada() {
    if (!seleccionada || seleccionada.estado !== 'REPORTADA') return;
    if (!window.confirm(`¿Eliminar el acta ${refActa(seleccionada)}?`)) return;
    setError(null);
    try {
      const res = await apiFetch<{ mensaje: string }>(
        `/api/emergencias/${seleccionada.id}?version=${seleccionada.version}`,
        { method: 'DELETE' },
      );
      setOkMsg(res.mensaje);
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la emergencia.');
    }
  }

  async function guardarTipo(e: React.FormEvent) {
    e.preventDefault();
    if (tipoSaving) return;
    setTipoSaving(true);
    setTipoError(null);
    try {
      await apiFetch('/api/emergencias/tipos', {
        method: 'POST',
        body: JSON.stringify({
          id: tipoEdit?.id ?? null,
          version: tipoEdit?.version ?? 0,
          nombre: tipoNombre,
        }),
      });
      setTipoEdit(null);
      setTipoNombre('');
      await cargar();
    } catch (err) {
      setTipoError(err instanceof Error ? err.message : 'No se pudo guardar el tipo.');
    } finally {
      setTipoSaving(false);
    }
  }

  async function eliminarTipo(t: TipoEmergenciaRow) {
    if (!window.confirm(`¿Eliminar el tipo de emergencia "${t.nombre}"?`)) return;
    setTipoError(null);
    try {
      await apiFetch(`/api/emergencias/tipos?id=${t.id}&version=${t.version}`, {
        method: 'DELETE',
      });
      if (tipoEdit?.id === t.id) {
        setTipoEdit(null);
        setTipoNombre('');
      }
      await cargar();
    } catch (err) {
      setTipoError(err instanceof Error ? err.message : 'No se pudo eliminar el tipo.');
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">OPERACIONES</div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Emergencias del mes
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Abre actas durante la llamada, despacha unidades y da seguimiento a llegadas, retornos y
            cierre.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTipoEdit(null);
              setTipoNombre('');
              setTipoError(null);
              setModalTipos(true);
            }}
            className="bcbm-btn bcbm-btn-secondary"
          >
            <Settings2 className="h-4 w-4" />
            <span>Gestionar tipos</span>
          </button>
          <button
            type="button"
            onClick={() => abrirFormulario(null)}
            className="bcbm-btn bcbm-btn-primary"
          >
            <Plus className="h-4 w-4" />
            <span>Nueva emergencia</span>
          </button>
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Filtros */}
      <div className="bcbm-card p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          <div>
            <label htmlFor="em-estado" className="bcbm-label">
              Estado
            </label>
            <select
              id="em-estado"
              className="bcbm-input"
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="REPORTADA">Pendiente</option>
              <option value="EN_CURSO">En proceso</option>
              <option value="CERRADA">Cerrada</option>
            </select>
          </div>
          <div>
            <label htmlFor="em-tipo" className="bcbm-label">
              Tipo
            </label>
            <select
              id="em-tipo"
              className="bcbm-input"
              value={tipoFiltro}
              onChange={(e) => setTipoFiltro(e.target.value)}
            >
              <option value="">Todos</option>
              {tipos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="em-mes" className="bcbm-label">
              Mes
            </label>
            <select
              id="em-mes"
              className="bcbm-input"
              value={mes}
              onChange={(e) => setMes(Number(e.target.value))}
            >
              {MESES_ES.map((m) => (
                <option key={m.valor} value={m.valor}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="em-anio" className="bcbm-label">
              Año
            </label>
            <input
              id="em-anio"
              type="number"
              min={1900}
              max={9998}
              className="bcbm-input"
              value={anio}
              onChange={(e) => setAnio(Number(e.target.value))}
            />
          </div>
          <div>
            <label htmlFor="em-acta" className="bcbm-label">
              N.º de acta
            </label>
            <input
              id="em-acta"
              type="text"
              className="bcbm-input"
              placeholder="Ej. A-025"
              value={numeroFiltro}
              onChange={(e) => setNumeroFiltro(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="em-esc" className="bcbm-label">
              Escuadra
            </label>
            <select
              id="em-esc"
              className="bcbm-input"
              value={escuadraFiltro}
              onChange={(e) => setEscuadraFiltro(e.target.value)}
            >
              <option value="">Todas</option>
              {escuadras.map((esc) => (
                <option key={esc} value={esc}>
                  {esc}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-3 lg:col-span-1 flex items-end gap-2">
            <button
              type="button"
              onClick={() => void cargar()}
              disabled={loading}
              className="bcbm-btn bcbm-btn-primary flex-1"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Filtrar</span>
            </button>
            <button
              type="button"
              onClick={limpiarFiltros}
              className="bcbm-btn bcbm-btn-secondary px-2.5"
              title="Restablecer filtros"
            >
              Limpiar
            </button>
          </div>
        </div>
        <div className="mt-2.5 text-xs text-[#697580]">
          {emergencias.length === 1 ? '1 acta encontrada' : `${emergencias.length} actas encontradas`}
        </div>
      </div>

      {/* Barra de acciones contextual del acta seleccionada */}
      {seleccionada && (
        <div className="bcbm-card border-l-4 border-l-[#b8242c] p-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-base font-bold text-[#20282f]">
                  Acta {refActa(seleccionada)}
                </span>
                <Badge
                  label={ESTADO_EMERGENCIA_LABELS[seleccionada.estado]}
                  tone={tonoEstadoEmergencia(seleccionada.estado)}
                />
                {seleccionada.prioridad && (
                  <Badge label={PRIORIDAD_LABELS[seleccionada.prioridad]} />
                )}
                <span className="text-xs text-[#697580]">
                  {seleccionada.tipo_nombre || 'Sin clasificar'} · {seleccionada.direccion || 'Sin dirección'}
                </span>
              </div>
              {salidasSel.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {salidasSel.map((s) => {
                    const activa = !s.retorno;
                    const enLugar = Boolean(s.llegada) && !s.retorno;
                    const segs = activa ? segundosDesdeManagua(enLugar ? s.llegada : s.salida, ahoraMs) : 0;
                    return (
                      <span
                        key={s.id}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 ${
                          activa
                            ? 'border-[#e8cc84] bg-[#fffaf0] text-[#5c3e08]'
                            : 'border-[#e0e5e9] bg-[#f8f9fb] text-[#34414c]'
                        }`}
                      >
                        <strong>{s.unidad_codigo}</strong>:{' '}
                        {s.retorno ? 'Retornó' : enLugar ? 'En lugar' : 'En camino'}
                        {activa && (
                          <span className="inline-flex items-center gap-0.5 font-mono font-bold text-[#b8242c]">
                            <Timer className="h-3 w-3" />
                            {formatearCronometro(segs)}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => void copiarFicha(seleccionada)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
                >
                  {copiadoId === seleccionada.id ? (
                    <Check className="h-3 w-3 text-[#1f6b40]" />
                  ) : (
                    <Copy className="h-3 w-3 text-[#651a21]" />
                  )}
                  <span>{copiadoId === seleccionada.id ? 'Copiado' : 'Copiar ficha'}</span>
                </button>
                <a
                  href={urlWhatsappCompartir(
                    textoFichaWhatsapp({
                      acta: `Acta ${refActa(seleccionada)}`,
                      tipo: seleccionada.tipo_nombre || 'Sin clasificar',
                      prioridad: seleccionada.prioridad,
                      direccion: seleccionada.direccion,
                      escuadra: seleccionada.escuadra,
                      unidades: (seleccionada.salidas ?? []).map((s) => s.unidad_codigo),
                      latitud: seleccionada.latitud,
                      longitud: seleccionada.longitud,
                    }),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#bde0cb] bg-[#eaf7ef] px-2 py-1 text-[11px] font-bold text-[#1f6b40] hover:bg-[#dbf1e3]"
                >
                  <span>Enviar WhatsApp</span>
                </a>
                <a
                  href={`/api/emergencias/${seleccionada.id}/acta-pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#651a21] hover:bg-[#fdf2f3]"
                >
                  <FileDown className="h-3 w-3" />
                  <span>Acta Oficial PDF</span>
                </a>
                {seleccionada.latitud !== null && seleccionada.longitud !== null && (
                  <>
                    <a
                      href={urlGoogleMaps(seleccionada.latitud, seleccionada.longitud)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>Google Maps</span>
                    </a>
                    <a
                      href={urlWaze(seleccionada.latitud, seleccionada.longitud)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                    >
                      <Navigation className="h-3 w-3" />
                      <span>Waze</span>
                    </a>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={seleccionada.estado === 'CERRADA' || cargandoDetalle}
                onClick={() => abrirDetalle(seleccionada.id)}
                className="bcbm-btn bcbm-btn-primary text-xs"
              >
                <Truck className="h-3.5 w-3.5" />
                <span>Despachar / salidas</span>
              </button>
              {pendientesLlegada.length === 1 ? (
                <button
                  type="button"
                  disabled={quickBusy}
                  onClick={() => void registrarMovUnClic(pendientesLlegada[0], true)}
                  className="bcbm-btn bcbm-btn-primary text-xs"
                  title="Registra la llegada al lugar en 1 clic con hora actual de Managua"
                >
                  {quickBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                  <span>Llegó ahora ({pendientesLlegada[0].unidad_codigo})</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pendientesLlegada.length === 0}
                  onClick={() => abrirMovimientoRapido(true)}
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <MapPinCheck className="h-3.5 w-3.5" />
                  <span>Registrar llegada</span>
                </button>
              )}
              {pendientesRetorno.length === 1 ? (
                <button
                  type="button"
                  disabled={quickBusy}
                  onClick={() => void registrarMovUnClic(pendientesRetorno[0], false)}
                  className="bcbm-btn bcbm-btn-primary text-xs"
                  title="Registra el retorno a estación en 1 clic con hora actual de Managua"
                >
                  {quickBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                  <span>Retornó ahora ({pendientesRetorno[0].unidad_codigo})</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pendientesRetorno.length === 0}
                  onClick={() => abrirMovimientoRapido(false)}
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Registrar retorno</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => abrirDetalle(seleccionada.id)}
                disabled={cargandoDetalle}
                className="bcbm-btn bcbm-btn-secondary text-xs"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Detalle</span>
              </button>
              <button
                type="button"
                disabled={seleccionada.estado === 'CERRADA'}
                onClick={() => abrirFormulario(seleccionada)}
                className="bcbm-btn bcbm-btn-secondary text-xs"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Editar</span>
              </button>
              <button
                type="button"
                disabled={seleccionada.estado === 'CERRADA'}
                onClick={() => abrirCierre(seleccionada)}
                className="bcbm-btn bcbm-btn-secondary text-xs"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>Cerrar acta</span>
              </button>
              <button
                type="button"
                disabled={seleccionada.estado !== 'REPORTADA'}
                onClick={eliminarSeleccionada}
                className="bcbm-btn bcbm-btn-danger text-xs"
                title={
                  seleccionada.estado !== 'REPORTADA'
                    ? 'Solo se pueden eliminar actas en estado Pendiente sin salidas'
                    : 'Eliminar acta pendiente'
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Eliminar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tabla principal */}
      <div className="bcbm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="bcbm-table">
            <thead>
              <tr>
                <th>N.º de acta</th>
                <th>Estado</th>
                <th>Tipo</th>
                <th>Unidad(es)</th>
                <th>Sale</th>
                <th>Llega</th>
                <th>Retorna</th>
                <th>Dirección</th>
                <th>Prioridad</th>
                <th>Fecha del reporte</th>
                <th>Escuadra</th>
                <th>Registrada por</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-[#697580]">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                    <div className="mt-2 text-xs">Consultando emergencias…</div>
                  </td>
                </tr>
              ) : emergencias.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-sm text-[#697580]">
                    No hay emergencias para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                emergencias.map((e) => {
                  const movs = e.salidas ?? [];
                  const unidadesTxt =
                    movs.length === 0 ? '—' : movs.map((s) => s.unidad_codigo).join(' | ');
                  const saleTxt =
                    movs.length === 0
                      ? '—'
                      : movs.map((s) => `${s.unidad_codigo} ${formatearFechaHora(s.salida, '—', false)}`).join(' | ');
                  const llegaTxt =
                    movs.length === 0
                      ? '—'
                      : movs.map((s) => `${s.unidad_codigo} ${formatearFechaHora(s.llegada, 'Pend.', false)}`).join(' | ');
                  const retornaTxt =
                    movs.length === 0
                      ? '—'
                      : movs.map((s) => `${s.unidad_codigo} ${formatearFechaHora(s.retorno, 'Pend.', false)}`).join(' | ');
                  return (
                    <tr
                      key={e.id}
                      onClick={() => setSelectedId(e.id)}
                      onDoubleClick={() => abrirDetalle(e.id)}
                      className={`cursor-pointer ${e.id === selectedId ? 'bcbm-row-selected' : ''}`}
                    >
                      <td className="font-bold whitespace-nowrap">{refActa(e)}</td>
                      <td>
                        <Badge
                          label={ESTADO_EMERGENCIA_LABELS[e.estado]}
                          tone={tonoEstadoEmergencia(e.estado)}
                        />
                      </td>
                      <td className="whitespace-nowrap">{e.tipo_nombre || 'Sin clasificar'}</td>
                      <td className="font-semibold whitespace-nowrap">{unidadesTxt}</td>
                      <td className="max-w-[180px] truncate" title={saleTxt}>
                        {saleTxt}
                      </td>
                      <td className="max-w-[180px] truncate" title={llegaTxt}>
                        {llegaTxt}
                      </td>
                      <td className="max-w-[180px] truncate" title={retornaTxt}>
                        {retornaTxt}
                      </td>
                      <td className="max-w-[220px] truncate" title={e.direccion ?? ''}>
                        {e.direccion || 'Sin dirección'}
                      </td>
                      <td>
                        {e.prioridad ? <Badge label={PRIORIDAD_LABELS[e.prioridad]} /> : '—'}
                      </td>
                      <td className="whitespace-nowrap">{formatearFechaHora(e.fecha_hora)}</td>
                      <td>{e.escuadra || '—'}</td>
                      <td>{e.registrado_por_username || `#${e.registrado_por}`}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Nueva emergencia / Editar acta */}
      <Modal
        open={modalForm}
        onClose={() => !formSubmitting && setModalForm(false)}
        title={editando ? `Editar acta ${refActa(editando)}` : 'Nueva emergencia'}
        subtitle="Prioriza los datos de la llamada y opcionalmente despacha la primera unidad al guardar."
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              className="bcbm-btn bcbm-btn-secondary"
              disabled={formSubmitting}
              onClick={() => setModalForm(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-emergencia"
              className="bcbm-btn bcbm-btn-primary"
              disabled={formSubmitting}
            >
              {formSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{editando ? 'Guardar cambios' : 'Guardar emergencia'}</span>
            </button>
          </>
        }
      >
        <form id="form-emergencia" onSubmit={guardarActa} className="space-y-4">
          <FeedbackBanner tipo="error" mensaje={formError} />
          {borradorRestaurado && !editando && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#e9d59e] bg-[#fff9e8] px-3 py-2 text-xs text-[#7a5410]">
              <span>Se restauró automáticamente un borrador guardado localmente durante tu llamada.</span>
              <button
                type="button"
                onClick={descartarBorradorActa}
                className="font-bold text-[#a31d25] underline"
              >
                Descartar borrador
              </button>
            </div>
          )}

          {/* Datos inmediatos de llamada */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="f-acta" className="bcbm-label">
                N.º de acta {!editando || editando.numero_acta ? '*' : ''}
              </label>
              <input
                id="f-acta"
                type="text"
                className="bcbm-input"
                placeholder="Ej. A-2026-001"
                value={fActa}
                onChange={(e) => setFActa(e.target.value)}
                required={!editando}
              />
            </div>
            <div>
              <label htmlFor="f-tipo" className="bcbm-label">
                Tipo de emergencia
              </label>
              <select
                id="f-tipo"
                className="bcbm-input"
                value={fTipoId}
                onChange={(e) => setFTipoId(e.target.value)}
              >
                <option value="">Sin clasificar</option>
                {tipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DateTimeInput
            id="f-fecha"
            label="Fecha y hora del reporte (Managua)"
            value={fFecha}
            onChange={setFFecha}
            required
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="f-dir" className="bcbm-label">
                Dirección / lugar del incidente
              </label>
              <input
                id="f-dir"
                type="text"
                maxLength={200}
                className="bcbm-input"
                placeholder="Dirección o referencia en Managua"
                value={fDireccion}
                onChange={(e) => setFDireccion(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="f-prio" className="bcbm-label">
                Prioridad
              </label>
              <select
                id="f-prio"
                className="bcbm-input"
                value={fPrioridad}
                onChange={(e) => setFPrioridad(e.target.value)}
              >
                <option value="">Sin prioridad</option>
                {(['CRITICA', 'ALTA', 'MEDIA', 'BAJA'] as PrioridadEmergencia[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORIDAD_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="f-sol" className="bcbm-label">
                Solicitante
              </label>
              <input
                id="f-sol"
                type="text"
                maxLength={120}
                className="bcbm-input"
                placeholder="Nombre de quien reporta"
                value={fSolicitante}
                onChange={(e) => setFSolicitante(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="f-tel" className="bcbm-label">
                Teléfono
              </label>
              <input
                id="f-tel"
                type="tel"
                maxLength={30}
                className="bcbm-input"
                placeholder="Ej. +505 8888-0000"
                value={fTelefono}
                onChange={(e) => setFTelefono(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="f-esc" className="bcbm-label">
                Escuadra / Compañía
              </label>
              <input
                id="f-esc"
                type="text"
                list="escuadras-sugeridas"
                maxLength={100}
                className="bcbm-input"
                placeholder="Ej. Escuadra A"
                value={fEscuadra}
                onChange={(e) => setFEscuadra(e.target.value)}
              />
              <datalist id="escuadras-sugeridas">
                {escuadras.map((esc) => (
                  <option key={esc} value={esc} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label htmlFor="f-desc" className="bcbm-label">
              Descripción inicial
            </label>
            <textarea
              id="f-desc"
              rows={3}
              maxLength={1000}
              className="bcbm-input"
              placeholder="Detalles recibidos en la llamada…"
              value={fDescripcion}
              onChange={(e) => setFDescripcion(e.target.value)}
            />
          </div>

          {/* Despacho inicial opcional (solo en creación) */}
          {!editando && (
            <div className="rounded-lg border border-[#e0e5e9] bg-[#fafbfc] p-3.5">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-[#20282f]">
                <input
                  type="checkbox"
                  checked={despacharAlGuardar}
                  onChange={(e) => setDespacharAlGuardar(e.target.checked)}
                  className="h-4 w-4 accent-[#b8242c]"
                />
                <span>Despachar una unidad al guardar</span>
              </label>

              {despacharAlGuardar && (
                <div className="mt-3 space-y-3 border-t border-[#e7ebee] pt-3">
                  {catDespacho?.turnoActivo && (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#bde0cb] bg-[#eaf7ef] px-2.5 py-1 text-[11px] font-semibold text-[#1f6b40]">
                      <input
                        type="checkbox"
                        checked={dSoloGuardia}
                        onChange={(e) => setDSoloGuardia(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#1f6b40]"
                      />
                      <span>
                        Solo presentes en guardia (Escuadra {catDespacho.turnoActivo.escuadra} ·{' '}
                        {catDespacho.turnoActivo.presentesIds.length})
                      </span>
                    </label>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="d-unidad" className="bcbm-label">
                        Unidad disponible *
                      </label>
                      <select
                        id="d-unidad"
                        className="bcbm-input"
                        value={dUnidadId}
                        onChange={(e) => setDUnidadId(e.target.value)}
                        required={despacharAlGuardar}
                      >
                        <option value="">
                          {dUnidadesDisponibles.length === 0
                            ? 'Sin unidades disponibles'
                            : 'Seleccionar unidad…'}
                        </option>
                        {dUnidadesDisponibles.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.codigo} · {u.tipo}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="d-op" className="bcbm-label">
                        Operador autorizado *
                      </label>
                      <select
                        id="d-op"
                        className="bcbm-input"
                        value={dOperadorId}
                        disabled={!dUnidadId}
                        onChange={(e) => setDOperadorId(e.target.value)}
                        required={despacharAlGuardar}
                      >
                        <option value="">
                          {!dUnidadId
                            ? 'Selecciona una unidad'
                            : dOperadoresAutorizados.length === 0
                              ? 'Sin operadores autorizados disponibles'
                              : 'Seleccionar operador…'}
                        </option>
                        {dOperadoresAutorizados.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="d-jefe" className="bcbm-label">
                      Jefe de unidad (opcional)
                    </label>
                    <select
                      id="d-jefe"
                      className="bcbm-input"
                      value={dJefeId}
                      onChange={(e) => setDJefeId(e.target.value)}
                    >
                      <option value="">Sin jefe asignado</option>
                      {dPersonalVisible.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="bcbm-label">Otros integrantes ({dParticipantes.length})</div>
                    <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border border-[#d8dfe5] bg-white p-2">
                      {dPersonalVisible.map((p) => (
                        <label
                          key={p.id}
                          className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 text-xs hover:bg-[#f5f7fa]"
                        >
                          <input
                            type="checkbox"
                            checked={dParticipantes.includes(p.id)}
                            className="h-3.5 w-3.5 accent-[#b8242c]"
                            onChange={(e) =>
                              setDParticipantes((prev) =>
                                e.target.checked
                                  ? [...prev, p.id]
                                  : prev.filter((x) => x !== p.id),
                              )
                            }
                          />
                          <span>{p.nombre}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <DateTimeInput
                    id="d-salida"
                    label="Fecha y hora exacta de salida"
                    value={dSalida}
                    onChange={setDSalida}
                    required={despacharAlGuardar}
                  />
                </div>
              )}
            </div>
          )}

          {/* Buscador de ubicación pública (Nominatim) */}
          <div className="rounded-lg border border-[#e0e5e9] bg-[#fafbfc] p-3.5">
            <button
              type="button"
              onClick={() => setMostrarUbicacion((v) => !v)}
              className="flex w-full items-center justify-between text-left text-xs font-bold text-[#34414c]"
            >
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#b8242c]" />
                Buscar referencia pública · Nominatim (opcional)
              </span>
              <span className="text-[#697580]">
                {fLat !== null && fLon !== null ? `${fLat.toFixed(5)}, ${fLon.toFixed(5)}` : 'Sin coordenadas'}
              </span>
            </button>
            {mostrarUbicacion && (
              <div className="mt-3 space-y-3 border-t border-[#e7ebee] pt-3">
                {/* Asistente rápido de direcciones nicaragüenses */}
                <div className="rounded-md border border-[#e2e7eb] bg-white p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#651a21]">
                    <Compass className="h-3.5 w-3.5" />
                    <span>Asistente de referencia nicaragüense</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      className="bcbm-input text-xs"
                      placeholder="Ej. De los semáforos del Iván"
                      value={nicPunto}
                      onChange={(e) => setNicPunto(e.target.value)}
                    />
                    <input
                      type="text"
                      className="bcbm-input text-xs"
                      placeholder="Ej. 2 cuadras"
                      value={nicCuadras}
                      onChange={(e) => setNicCuadras(e.target.value)}
                    />
                    <select
                      className="bcbm-input text-xs"
                      value={nicRumbo}
                      onChange={(e) => setNicRumbo(e.target.value)}
                    >
                      <option value="al lago">al lago (Norte)</option>
                      <option value="al sur">al sur</option>
                      <option value="arriba">arriba (Este)</option>
                      <option value="abajo">abajo (Oeste)</option>
                      <option value="al lago, 1/2 cuadra arriba">al lago, 1/2 c. arriba</option>
                      <option value="al lago, 1/2 cuadra abajo">al lago, 1/2 c. abajo</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="bcbm-input flex-1 text-xs"
                      placeholder="Seña adicional opcional (ej. portón rojo, casa esquinera)"
                      value={nicComp}
                      onChange={(e) => setNicComp(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = construirReferenciaNicaragua({
                          puntoReferencia: nicPunto,
                          cuadras: nicCuadras,
                          rumbo: nicRumbo,
                          complemento: nicComp,
                        });
                        if (txt) {
                          setFDireccion(txt.slice(0, 200));
                        }
                      }}
                      className="bcbm-btn bcbm-btn-secondary text-xs"
                    >
                      Usar en dirección
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    className="bcbm-input flex-1"
                    placeholder="Lugar público de Managua, p. ej. Parque Central"
                    value={refQuery}
                    onChange={(e) => setRefQuery(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={buscarReferencia}
                    disabled={buscandoRef}
                    className="bcbm-btn bcbm-btn-secondary"
                  >
                    {buscandoRef ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    <span>Buscar</span>
                  </button>
                </div>
                {avisoRef && <p className="text-xs text-[#546470]">{avisoRef}</p>}
                {lugares.length > 0 && (
                  <div className="space-y-1">
                    {lugares.map((l, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setFLat(l.latitud);
                          setFLon(l.longitud);
                          if (!fDireccion.trim()) setFDireccion(l.nombre.slice(0, 200));
                        }}
                        className="block w-full rounded border border-[#e0e5e9] bg-white px-3 py-2 text-left text-xs hover:border-[#b8242c] hover:bg-[#fdf6f6]"
                      >
                        <div className="font-semibold text-[#20282f]">{l.nombre}</div>
                        <div className="text-[11px] text-[#697580]">
                          Lat: {l.latitud}, Lon: {l.longitud}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {fLat !== null && fLon !== null && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#286846] font-medium">
                      Coordenadas fijadas: {fLat}, {fLon}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFLat(null);
                        setFLon(null);
                      }}
                      className="bcbm-btn-ghost text-xs"
                    >
                      Quitar ubicación
                    </button>
                  </div>
                )}
                <p className="text-[10px] text-[#73808a]">
                  © OpenStreetMap contributors · openstreetmap.org/copyright
                </p>
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Modal: Detalle completo + movimientos integrados del acta */}
      <Modal
        open={Boolean(detalleActa)}
        onClose={() => setDetalleActa(null)}
        title={detalleActa ? `Acta ${refActa(detalleActa)}` : 'Detalle de emergencia'}
        subtitle={
          detalleActa
            ? `Reportada el ${formatearFechaHora(detalleActa.fecha_hora)} por ${detalleActa.registrado_por_username ?? `#${detalleActa.registrado_por}`}`
            : undefined
        }
        maxWidthClass="max-w-5xl"
        footer={
          detalleActa && (
            <>
              {detalleActa.estado !== 'CERRADA' && (
                <>
                  <button
                    type="button"
                    className="bcbm-btn bcbm-btn-secondary"
                    onClick={() => {
                      const target = detalleActa;
                      setDetalleActa(null);
                      void abrirFormulario(target);
                    }}
                  >
                    <Edit3 className="h-4 w-4" />
                    <span>Editar acta</span>
                  </button>
                  <button
                    type="button"
                    className="bcbm-btn bcbm-btn-primary"
                    onClick={() => abrirCierre(detalleActa)}
                  >
                    <CheckSquare className="h-4 w-4" />
                    <span>Cerrar acta</span>
                  </button>
                </>
              )}
              <button
                type="button"
                className="bcbm-btn bcbm-btn-secondary"
                onClick={() => setDetalleActa(null)}
              >
                Cerrar ventana
              </button>
            </>
          )
        }
      >
        {detalleActa && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#e0e5e9] bg-[#f8f9fb] p-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <span className="font-semibold text-[#697580]">Estado:</span>{' '}
                <Badge
                  label={ESTADO_EMERGENCIA_LABELS[detalleActa.estado]}
                  tone={tonoEstadoEmergencia(detalleActa.estado)}
                />
              </div>
              <div>
                <span className="font-semibold text-[#697580]">Tipo:</span>{' '}
                <strong className="text-[#20282f]">{detalleActa.tipo_nombre || 'Sin clasificar'}</strong>
              </div>
              <div>
                <span className="font-semibold text-[#697580]">Prioridad:</span>{' '}
                <strong className="text-[#20282f]">
                  {detalleActa.prioridad ? PRIORIDAD_LABELS[detalleActa.prioridad] : 'Sin prioridad'}
                </strong>
              </div>
              <div>
                <span className="font-semibold text-[#697580]">Escuadra:</span>{' '}
                {detalleActa.escuadra || '—'}
              </div>
              <div>
                <span className="font-semibold text-[#697580]">Solicitante:</span>{' '}
                {detalleActa.solicitante || '—'}
              </div>
              <div>
                <span className="font-semibold text-[#697580]">Teléfono:</span>{' '}
                {detalleActa.telefono || '—'}
              </div>
              <div className="sm:col-span-2">
                <span className="font-semibold text-[#697580]">Dirección:</span>{' '}
                {detalleActa.direccion || 'Sin dirección'}
              </div>
              <div>
                <span className="font-semibold text-[#697580]">Coordenadas:</span>{' '}
                {detalleActa.latitud !== null && detalleActa.longitud !== null
                  ? `${detalleActa.latitud}, ${detalleActa.longitud}`
                  : '—'}
              </div>
              <div>
                <span className="font-semibold text-[#697580]">Resultado:</span>{' '}
                {detalleActa.resultado ? RESULTADO_LABELS[detalleActa.resultado] : 'Pendiente'}
              </div>
              <div>
                <span className="font-semibold text-[#697580]">Fecha de cierre:</span>{' '}
                {detalleActa.fecha_cierre ? formatearFechaHora(detalleActa.fecha_cierre) : '—'}
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <span className="font-semibold text-[#697580]">Descripción inicial:</span>{' '}
                {detalleActa.descripcion || '—'}
              </div>
              {detalleActa.descripcion_final && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <span className="font-semibold text-[#697580]">Descripción final:</span>{' '}
                  {detalleActa.descripcion_final}
                </div>
              )}
            </div>

            {/* Asignaciones legadas sin horarios */}
            {(detalleActa.asignaciones_legadas ?? []).length > 0 && (
              <div className="rounded-lg border border-[#f0db9d] bg-[#fffbeb] p-3.5 text-xs text-[#88661a]">
                <div className="font-bold">Asignaciones anteriores sin horarios (registro histórico)</div>
                <p className="mt-1">
                  Esta emergencia contiene asignaciones del esquema anterior; revisa sus retornos
                  antes de cerrarla o migrarla al nuevo despacho.
                </p>
                <ul className="mt-2 list-disc pl-5">
                  {detalleActa.asignaciones_legadas?.map((a) => (
                    <li key={a.id}>
                      {a.unidad_codigo} · {a.bombero_nombre} {a.bombero_apellido} (
                      {formatearFechaHora(a.fecha_asignacion)})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 4 Actas Oficiales BCBM (M-20, M-19, Incendios, Otras Emergencias) + PDF Oficial */}
            <ActaOficialPanel
              key={`acta-${detalleActa.id}-${detalleActa.version}-${detalleActa.acta_formato ?? ''}`}
              acta={detalleActa}
              onSaved={() => {
                void cargar(true);
                void abrirDetalle(detalleActa.id);
              }}
            />

            {/* Evidencias fotográficas y documentos adjuntos */}
            <EvidenciasPanel entidad="EMERGENCIA" entidadId={detalleActa.id} puedeSubir />

            {/* Despachos / salidas integrados para esta acta */}
            <DespachoView
              actaFija={detalleActa.id}
              onMutated={() => {
                void cargar();
                void abrirDetalle(detalleActa.id);
              }}
            />
          </div>
        )}
      </Modal>

      {/* Modal: Movimiento rápido (elige unidad si hay varias) */}
      <Modal
        open={Boolean(modalMov)}
        onClose={() => !movSubmitting && setModalMov(null)}
        title={
          modalMov?.esLlegada
            ? `Registrar llegada · Acta ${modalMov.actaRef}`
            : `Registrar retorno · Acta ${modalMov?.actaRef ?? ''}`
        }
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              className="bcbm-btn bcbm-btn-secondary"
              disabled={movSubmitting}
              onClick={() => setModalMov(null)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-mov-rapido"
              className="bcbm-btn bcbm-btn-primary"
              disabled={movSubmitting || !movSalidaId}
            >
              {movSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Confirmar</span>
            </button>
          </>
        }
      >
        <form id="form-mov-rapido" onSubmit={confirmarMovimientoRapido} className="space-y-4">
          <FeedbackBanner tipo="error" mensaje={movError} />
          <div>
            <label htmlFor="mov-unidad" className="bcbm-label">
              Unidad despachada *
            </label>
            <select
              id="mov-unidad"
              className="bcbm-input"
              value={movSalidaId}
              onChange={(e) => setMovSalidaId(e.target.value)}
              required
            >
              {(modalMov?.pendientes ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.unidad_codigo} · salida {formatearFechaHora(s.salida)}
                </option>
              ))}
            </select>
          </div>
          <DateTimeInput
            id="mov-rap-fecha"
            label={modalMov?.esLlegada ? 'Fecha y hora de llegada' : 'Fecha y hora de retorno'}
            value={movFecha}
            onChange={setMovFecha}
            required
          />
        </form>
      </Modal>

      {/* Modal: Cerrar acta */}
      <Modal
        open={Boolean(modalCerrar)}
        onClose={() => !cSubmitting && setModalCerrar(null)}
        title={modalCerrar ? `Cerrar acta ${refActa(modalCerrar)}` : 'Cerrar acta'}
        subtitle="Se conservará la descripción inicial y se registrará el resultado y descripción final."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              className="bcbm-btn bcbm-btn-secondary"
              disabled={cSubmitting}
              onClick={() => setModalCerrar(null)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-cerrar-acta"
              className="bcbm-btn bcbm-btn-primary"
              disabled={cSubmitting}
            >
              {cSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Cerrar emergencia</span>
            </button>
          </>
        }
      >
        <form id="form-cerrar-acta" onSubmit={confirmarCierre} className="space-y-4">
          <FeedbackBanner tipo="error" mensaje={cError} />
          <div>
            <label htmlFor="c-res" className="bcbm-label">
              Resultado *
            </label>
            <select
              id="c-res"
              className="bcbm-input"
              value={cResultado}
              onChange={(e) => setCResultado(e.target.value as ResultadoEmergencia)}
              required
            >
              <option value="">Seleccionar resultado…</option>
              <option value="ATENDIDA">Atendida</option>
              <option value="FALSA_ALARMA">Falsa alarma</option>
              <option value="NO_ATENDIDA">No atendida</option>
            </select>
          </div>
          <div>
            <label htmlFor="c-desc" className="bcbm-label">
              Descripción final *
            </label>
            <textarea
              id="c-desc"
              rows={4}
              maxLength={1000}
              className="bcbm-input"
              value={cDescFinal}
              onChange={(e) => setCDescFinal(e.target.value)}
              required
            />
          </div>
        </form>
      </Modal>

      {/* Modal: Gestionar tipos de emergencia */}
      <Modal
        open={modalTipos}
        onClose={() => setModalTipos(false)}
        title="Tipos de emergencia"
        subtitle="Administra el catálogo utilizado al registrar y filtrar actas."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <FeedbackBanner tipo="error" mensaje={tipoError} />
          <form onSubmit={guardarTipo} className="flex flex-wrap gap-2">
            <input
              type="text"
              maxLength={60}
              className="bcbm-input flex-1"
              placeholder="Nombre del tipo (ej. Incendio estructural)"
              value={tipoNombre}
              onChange={(e) => setTipoNombre(e.target.value)}
              required
            />
            <button type="submit" disabled={tipoSaving} className="bcbm-btn bcbm-btn-primary">
              {tipoEdit ? 'Actualizar' : 'Agregar'}
            </button>
            {tipoEdit && (
              <button
                type="button"
                className="bcbm-btn bcbm-btn-secondary"
                onClick={() => {
                  setTipoEdit(null);
                  setTipoNombre('');
                }}
              >
                Cancelar
              </button>
            )}
          </form>

          <div className="divide-y divide-[#edf0f3] rounded-lg border border-[#e0e5e9]">
            {tipos.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#697580]">
                No hay tipos de emergencia registrados.
              </div>
            ) : (
              tipos.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                  <span className="font-medium text-[#20282f]">{t.nombre}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTipoEdit(t);
                        setTipoNombre(t.nombre);
                        setTipoError(null);
                      }}
                      className="bcbm-btn bcbm-btn-secondary px-2.5 py-1 text-xs"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => eliminarTipo(t)}
                      className="bcbm-btn bcbm-btn-danger px-2.5 py-1 text-xs"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
