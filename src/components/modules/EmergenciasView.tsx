'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Compass,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileDown,
  FileText,
  Flame,
  Link2,
  Loader2,
  MapPin,
  MapPinCheck,
  Navigation,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Timer,
  Trash2,
  Truck,
  User,
  X,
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
import { parsearCoordenadasTexto } from '@/lib/domain/ubicacion-parser';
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
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { SearchableMultiSelect } from '@/components/ui/SearchableMultiSelect';
import { ActaOficialPanel } from './ActaOficialPanel';
import { DespachoView } from './DespachoView';
import { EstadoOperativoBadge, EstadoOperativoSelector } from './EstadoOperativoSelector';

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

  // Pegado rápido de ubicación desde WhatsApp / Google Maps / Waze (modal formulario)
  const [fLinkUbicacion, setFLinkUbicacion] = useState('');
  const [resolviendoLink, setResolviendoLink] = useState(false);
  const [linkAviso, setLinkAviso] = useState<{
    tipo: 'ok' | 'warn' | 'error';
    texto: string;
    direccionSugerida?: string | null;
  } | null>(null);

  // Pegado rápido de ubicación WhatsApp directo en la Ficha de Mando (acta ya creada)
  const [quickLinkOpen, setQuickLinkOpen] = useState(false);
  const [quickLinkTexto, setQuickLinkTexto] = useState('');
  const [quickLinkBusy, setQuickLinkBusy] = useState(false);
  const [quickLinkError, setQuickLinkError] = useState<string | null>(null);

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

  const resumenMes = useMemo(() => {
    let reportadas = 0;
    let enCurso = 0;
    let cerradas = 0;
    let unidadesFuera = 0;
    for (const e of emergencias) {
      if (e.estado === 'REPORTADA') reportadas++;
      else if (e.estado === 'EN_CURSO') enCurso++;
      else if (e.estado === 'CERRADA') cerradas++;
      for (const s of e.salidas ?? []) {
        if (!s.retorno) unidadesFuera++;
      }
    }
    return {
      total: emergencias.length,
      reportadas,
      enCurso,
      cerradas,
      unidadesFuera,
    };
  }, [emergencias]);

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
    setFLinkUbicacion('');
    setLinkAviso(null);
    setMostrarUbicacion(false);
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
    setFLinkUbicacion('');
    setLinkAviso(null);
  }

  useEffect(() => {
    setQuickLinkOpen(false);
    setQuickLinkTexto('');
    setQuickLinkError(null);
  }, [selectedId]);

  async function resolverEnlaceUbicacion(textoOverride?: string) {
    const raw = (textoOverride ?? fLinkUbicacion).trim();
    if (!raw) {
      setLinkAviso({
        tipo: 'error',
        texto: 'Pega un enlace de WhatsApp, Google Maps, Waze o coordenadas (ej. 12.1363, -86.2513).',
      });
      return;
    }

    // Resolución local inmediata si el texto ya contiene coordenadas directas
    const local = parsearCoordenadasTexto(raw);
    if (local) {
      setFLat(local.latitud);
      setFLon(local.longitud);
      setLinkAviso({
        tipo: local.enNicaragua ? 'ok' : 'warn',
        texto: local.enNicaragua
          ? `${local.fuente}: GPS fijado (${local.latitud}, ${local.longitud}).`
          : `${local.fuente}: coordenadas fuera de Nicaragua (${local.latitud}, ${local.longitud}). Verifica el enlace.`,
      });
    }

    setResolviendoLink(true);
    try {
      const res = await apiFetch<{
        latitud: number;
        longitud: number;
        fuente: string;
        enNicaragua: boolean;
        direccionSugerida: string | null;
      }>('/api/ubicacion/resolver', {
        method: 'POST',
        body: JSON.stringify({ texto: raw }),
      });

      setFLat(res.latitud);
      setFLon(res.longitud);
      if (res.direccionSugerida && !fDireccion.trim()) {
        setFDireccion(res.direccionSugerida.slice(0, 200));
      }
      setLinkAviso({
        tipo: res.enNicaragua ? 'ok' : 'warn',
        texto: res.enNicaragua
          ? `${res.fuente}: GPS fijado (${res.latitud}, ${res.longitud}). Al guardar aparecerá en el Mapa Operativo y Waze/Maps.`
          : `${res.fuente}: coordenadas fuera de Nicaragua (${res.latitud}, ${res.longitud}). Revisa que el enlace sea correcto.`,
        direccionSugerida: res.direccionSugerida,
      });
    } catch (err) {
      if (!local) {
        setLinkAviso({
          tipo: 'error',
          texto:
            err instanceof Error
              ? err.message
              : 'No se pudo extraer la ubicación del enlace pegado.',
        });
      }
    } finally {
      setResolviendoLink(false);
    }
  }

  async function guardarUbicacionRapidaEnSeleccionada(textoOverride?: string) {
    if (!seleccionada || seleccionada.estado === 'CERRADA' || quickLinkBusy) return;
    const raw = (textoOverride ?? quickLinkTexto).trim();
    if (!raw) {
      setQuickLinkError('Pega el enlace enviado por WhatsApp o las coordenadas GPS.');
      return;
    }

    setQuickLinkBusy(true);
    setQuickLinkError(null);
    setError(null);
    try {
      const res = await apiFetch<{
        latitud: number;
        longitud: number;
        fuente: string;
        enNicaragua: boolean;
        direccionSugerida: string | null;
      }>('/api/ubicacion/resolver', {
        method: 'POST',
        body: JSON.stringify({ texto: raw }),
      });

      const direccionFinal = seleccionada.direccion?.trim()
        ? seleccionada.direccion
        : (res.direccionSugerida?.slice(0, 200) ?? '');

      await apiFetch<{ id: number; mensaje: string }>('/api/emergencias', {
        method: 'POST',
        body: JSON.stringify({
          id: seleccionada.id,
          version: seleccionada.version,
          numero_acta: seleccionada.numero_acta ?? '',
          fecha_hora: seleccionada.fecha_hora,
          escuadra: seleccionada.escuadra ?? '',
          solicitante: seleccionada.solicitante ?? '',
          telefono: seleccionada.telefono ?? '',
          direccion: direccionFinal,
          descripcion: seleccionada.descripcion ?? '',
          tipo_id: seleccionada.tipo_id,
          prioridad: seleccionada.prioridad,
          latitud: res.latitud,
          longitud: res.longitud,
          despacho: null,
        }),
      });

      setQuickLinkOpen(false);
      setQuickLinkTexto('');
      setOkMsg(
        `Acta ${refActa(seleccionada)}: ubicación GPS fijada (${res.latitud}, ${res.longitud}). Ya está visible en el Mapa Operativo y lista en Waze/Maps para las unidades.${
          !res.enNicaragua ? ' (Aviso: coordenadas fuera de Nicaragua).' : ''
        }`,
      );
      await cargar(true);
    } catch (err) {
      setQuickLinkError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la ubicación en el acta.',
      );
    } finally {
      setQuickLinkBusy(false);
    }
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
      {/* Encabezado ejecutivo con KPIs del mes y acción principal */}
      <div className="rounded-2xl border border-[#e0e6ec] bg-white p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#651a21] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#f8d778]">
                Cabina de Operaciones
              </span>
              <span className="text-xs font-semibold text-[#697580]">
                {MESES_ES.find((m) => m.valor === mes)?.nombre ?? mes} {anio}
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
              Emergencias del mes
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#697580]">
              Gestiona actas durante la llamada, actualiza la situación por radio en 1 clic y controla
              salidas, llegadas y retornos.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void cargar()}
              disabled={loading}
              className="bcbm-btn bcbm-btn-secondary px-2.5"
              title="Actualizar listado"
              aria-label="Actualizar emergencias"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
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
              <span>Tipos</span>
            </button>
            <button
              type="button"
              onClick={() => abrirFormulario(null)}
              className="bcbm-btn bcbm-btn-primary shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Nueva emergencia</span>
            </button>
          </div>
        </div>

        {/* Tarjetas KPI clickeables para filtrar rápidamente */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setEstadoFiltro('')}
            className={`rounded-xl border p-3 text-left transition-all ${
              estadoFiltro === ''
                ? 'border-[#651a21] bg-[#fdf5f6] ring-1 ring-[#651a21]/20'
                : 'border-[#e5eaee] bg-[#f8fafc] hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#697580]">
              <span>Actas del mes</span>
              <FileText className="h-3.5 w-3.5 text-[#651a21]" />
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold text-[#20282f]">
              {resumenMes.total}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setEstadoFiltro(estadoFiltro === 'REPORTADA' ? '' : 'REPORTADA')}
            className={`rounded-xl border p-3 text-left transition-all ${
              estadoFiltro === 'REPORTADA'
                ? 'border-[#d97706] bg-[#fffbeb] ring-1 ring-[#d97706]/30'
                : 'border-[#e5eaee] bg-[#f8fafc] hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#8a5d10]">
              <span>Pendientes</span>
              <AlertCircle className="h-3.5 w-3.5 text-[#d97706]" />
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold text-[#9a630a]">
              {resumenMes.reportadas}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setEstadoFiltro(estadoFiltro === 'EN_CURSO' ? '' : 'EN_CURSO')}
            className={`rounded-xl border p-3 text-left transition-all ${
              estadoFiltro === 'EN_CURSO'
                ? 'border-[#b8242c] bg-[#fef2f2] ring-1 ring-[#b8242c]/30'
                : 'border-[#e5eaee] bg-[#f8fafc] hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#9b1c24]">
              <span>En proceso</span>
              <Flame className="h-3.5 w-3.5 text-[#b8242c]" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-extrabold text-[#b8242c]">
                {resumenMes.enCurso}
              </span>
              {resumenMes.unidadesFuera > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#fce5e7] px-2 py-0.5 text-[10px] font-bold text-[#a31d25]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#b8242c] animate-pulse" />
                  {resumenMes.unidadesFuera} en calle
                </span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setEstadoFiltro(estadoFiltro === 'CERRADA' ? '' : 'CERRADA')}
            className={`rounded-xl border p-3 text-left transition-all ${
              estadoFiltro === 'CERRADA'
                ? 'border-[#1f6b40] bg-[#effaf3] ring-1 ring-[#1f6b40]/30'
                : 'border-[#e5eaee] bg-[#f8fafc] hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#1f6b40]">
              <span>Cerradas</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-[#1f6b40]" />
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold text-[#1f6b40]">
              {resumenMes.cerradas}
            </div>
          </button>
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Barra de filtros compacta */}
      <div className="bcbm-card p-3.5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-12 items-end">
          <div className="lg:col-span-2">
            <label htmlFor="em-mes" className="bcbm-label">
              Mes
            </label>
            <select
              id="em-mes"
              className="bcbm-input text-xs"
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
          <div className="lg:col-span-1">
            <label htmlFor="em-anio" className="bcbm-label">
              Año
            </label>
            <input
              id="em-anio"
              type="number"
              min={1900}
              max={9998}
              className="bcbm-input text-xs"
              value={anio}
              onChange={(e) => setAnio(Number(e.target.value))}
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="em-estado" className="bcbm-label">
              Estado
            </label>
            <select
              id="em-estado"
              className="bcbm-input text-xs"
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="REPORTADA">Pendiente</option>
              <option value="EN_CURSO">En proceso</option>
              <option value="CERRADA">Cerrada</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="em-tipo" className="bcbm-label">
              Tipo
            </label>
            <select
              id="em-tipo"
              className="bcbm-input text-xs"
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
          <div className="lg:col-span-2">
            <label htmlFor="em-acta" className="bcbm-label">
              N.º de acta
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#89949e]" />
              <input
                id="em-acta"
                type="text"
                className="bcbm-input pl-8 text-xs"
                placeholder="Ej. A-025"
                value={numeroFiltro}
                onChange={(e) => setNumeroFiltro(e.target.value)}
              />
            </div>
          </div>
          <div className="lg:col-span-1">
            <label htmlFor="em-esc" className="bcbm-label">
              Escuadra
            </label>
            <select
              id="em-esc"
              className="bcbm-input text-xs"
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
          <div className="col-span-2 sm:col-span-3 lg:col-span-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void cargar()}
              disabled={loading}
              className="bcbm-btn bcbm-btn-primary flex-1 text-xs py-2"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Filtrar</span>
            </button>
            <button
              type="button"
              onClick={limpiarFiltros}
              className="bcbm-btn bcbm-btn-secondary px-2.5 text-xs py-2"
              title="Restablecer filtros"
            >
              Limpiar
            </button>
          </div>
        </div>
      </div>

      {/* Espacio maestro-detalle: Listado limpio (izq) + Ficha de mando y radio (der) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
        {/* Columna izquierda: Listado de actas */}
        <div className="xl:col-span-7 bcbm-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#e5eaee] bg-[#fafbfc] px-4 py-2.5">
            <span className="font-display text-sm font-bold text-[#20282f]">
              Listado de actas ({emergencias.length})
            </span>
            <span className="text-[11px] text-[#697580]">
              Clic para operar · Doble clic para abrir acta completa
            </span>
          </div>

          {loading ? (
            <div className="py-14 text-center text-[#697580]">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#b8242c]" />
              <div className="mt-2 text-xs font-medium">Consultando emergencias…</div>
            </div>
          ) : emergencias.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f4f6f8] text-[#89949e]">
                <Flame className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#20282f]">
                No hay emergencias para los filtros seleccionados
              </p>
              <p className="mt-1 text-xs text-[#697580]">
                Cambia el mes/filtros o registra una nueva emergencia con el botón superior.
              </p>
            </div>
          ) : (
            <>
              {/* Vista tarjetas en pantallas pequeñas (< md) */}
              <div className="divide-y divide-[#edf0f3] md:hidden">
                {emergencias.map((e) => {
                  const movs = e.salidas ?? [];
                  const selected = e.id === selectedId;
                  return (
                    <div
                      key={e.id}
                      onClick={() => setSelectedId(e.id)}
                      className={`p-3.5 space-y-2 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#fdf4f5] border-l-4 border-l-[#b8242c]'
                          : 'hover:bg-[#f8fafc]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-display text-sm font-extrabold text-[#20282f]">
                              Acta {refActa(e)}
                            </span>
                            <Badge
                              label={ESTADO_EMERGENCIA_LABELS[e.estado]}
                              tone={tonoEstadoEmergencia(e.estado)}
                            />
                            {e.prioridad && <Badge label={PRIORIDAD_LABELS[e.prioridad]} />}
                          </div>
                          {e.estado_operativo && (
                            <div className="mt-1">
                              <EstadoOperativoBadge
                                estado={e.estado_operativo}
                                nota={e.estado_operativo_nota}
                              />
                            </div>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-[#697580]">
                          {formatearFechaHora(e.fecha_hora, '—', false)}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#20282f]">
                        {e.tipo_nombre || 'Sin clasificar'}
                      </div>
                      <div className="text-xs text-[#546470] line-clamp-2">
                        {e.direccion || 'Sin dirección'}
                      </div>
                      {movs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {movs.map((s) => (
                            <span
                              key={s.id}
                              className="inline-flex items-center gap-1 rounded-md border border-[#dde3e9] bg-white px-2 py-0.5 text-[11px]"
                            >
                              <strong className="text-[#20282f]">{s.unidad_codigo}</strong>
                              <span className="text-[#697580]">
                                {s.retorno
                                  ? `Ret. ${formatearFechaHora(s.retorno, '', false)}`
                                  : s.llegada
                                    ? `Lleg. ${formatearFechaHora(s.llegada, '', false)}`
                                    : `Sal. ${formatearFechaHora(s.salida, '', false)}`}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Vista tabla limpia y sin desbordamiento en tablet/desktop (md+) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="bcbm-table">
                  <thead>
                    <tr>
                      <th>Acta / Reporte</th>
                      <th>Estado y Situación</th>
                      <th>Emergencia y Dirección</th>
                      <th>Unidades y Horarios</th>
                    </tr>
                  </thead>
                  <tbody>
                    {emergencias.map((e) => {
                      const movs = e.salidas ?? [];
                      const selected = e.id === selectedId;
                      return (
                        <tr
                          key={e.id}
                          onClick={() => setSelectedId(e.id)}
                          onDoubleClick={() => void abrirDetalle(e.id)}
                          className={`cursor-pointer transition-colors ${
                            selected ? 'bcbm-row-selected' : ''
                          }`}
                        >
                          <td className="whitespace-nowrap align-top">
                            <div className="font-display text-sm font-extrabold text-[#20282f]">
                              {refActa(e)}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-[#697580]">
                              {formatearFechaHora(e.fecha_hora, '—', false)}
                            </div>
                            {e.escuadra && (
                              <div className="mt-0.5 text-[10px] font-semibold text-[#546470]">
                                Esc. {e.escuadra}
                              </div>
                            )}
                          </td>

                          <td className="align-top whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <div className="flex items-center gap-1">
                                <Badge
                                  label={ESTADO_EMERGENCIA_LABELS[e.estado]}
                                  tone={tonoEstadoEmergencia(e.estado)}
                                />
                                {e.prioridad && <Badge label={PRIORIDAD_LABELS[e.prioridad]} />}
                              </div>
                              {e.estado_operativo && (
                                <EstadoOperativoBadge
                                  estado={e.estado_operativo}
                                  nota={e.estado_operativo_nota}
                                />
                              )}
                              {e.estado_operativo_nota && (
                                <span
                                  className="max-w-[180px] truncate text-[10px] font-medium text-[#465560]"
                                  title={e.estado_operativo_nota}
                                >
                                  {e.estado_operativo_nota}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="align-top max-w-[260px]">
                            <div className="font-bold text-[#20282f] text-xs">
                              {e.tipo_nombre || 'Sin clasificar'}
                            </div>
                            <div
                              className="mt-0.5 text-xs text-[#546470] line-clamp-2"
                              title={e.direccion ?? ''}
                            >
                              {e.direccion || 'Sin dirección'}
                            </div>
                            {e.solicitante && (
                              <div className="mt-0.5 text-[10px] text-[#7a8793] truncate">
                                Rep.: {e.solicitante}
                              </div>
                            )}
                          </td>

                          <td className="align-top">
                            {movs.length === 0 ? (
                              <span className="text-[11px] italic text-[#89949e]">
                                Sin despacho
                              </span>
                            ) : (
                              <div className="space-y-1">
                                {movs.map((s) => {
                                  const activa = !s.retorno;
                                  const enLugar = Boolean(s.llegada) && !s.retorno;
                                  return (
                                    <div
                                      key={s.id}
                                      className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border px-2 py-1 text-[11px] ${
                                        activa
                                          ? 'border-[#e8cc84] bg-[#fffaf0]'
                                          : 'border-[#e4e9ee] bg-[#f8fafc]'
                                      }`}
                                    >
                                      <strong className="text-[#20282f]">{s.unidad_codigo}</strong>
                                      <span className="font-mono text-[10px] text-[#546470]">
                                        S:{formatearFechaHora(s.salida, '—', false)}
                                      </span>
                                      <span className="font-mono text-[10px] text-[#546470]">
                                        L:{formatearFechaHora(s.llegada, 'Pend.', false)}
                                      </span>
                                      <span className="font-mono text-[10px] text-[#546470]">
                                        R:{formatearFechaHora(s.retorno, 'Pend.', false)}
                                      </span>
                                      {activa && (
                                        <span
                                          className={`ml-auto font-bold text-[10px] ${
                                            enLugar ? 'text-[#8a5d10]' : 'text-[#b8242c]'
                                          }`}
                                        >
                                          {enLugar ? 'En lugar' : 'En camino'}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Columna derecha: Ficha de Mando del Acta Seleccionada (sticky en escritorio) */}
        <div className="xl:col-span-5 xl:sticky xl:top-20">
          {!seleccionada ? (
            <div className="bcbm-card flex flex-col items-center justify-center p-10 text-center">
              <FileText className="h-8 w-8 text-[#a3afb9]" />
              <p className="mt-2.5 text-sm font-bold text-[#34414c]">
                Selecciona un acta del listado
              </p>
              <p className="mt-1 text-xs text-[#697580]">
                Aquí verás la situación por radio, unidades en calle y acciones rápidas de cabina.
              </p>
            </div>
          ) : (
            <div className="bcbm-card overflow-hidden border-t-4 border-t-[#b8242c]">
              {/* Cabecera del acta seleccionada */}
              <div className="border-b border-[#e7ebee] bg-[#fafbfc] p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="font-display text-lg font-extrabold text-[#20282f]">
                        Acta {refActa(seleccionada)}
                      </h2>
                      <Badge
                        label={ESTADO_EMERGENCIA_LABELS[seleccionada.estado]}
                        tone={tonoEstadoEmergencia(seleccionada.estado)}
                      />
                      {seleccionada.prioridad && (
                        <Badge label={PRIORIDAD_LABELS[seleccionada.prioridad]} />
                      )}
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#651a21]">
                      {seleccionada.tipo_nombre || 'Sin clasificar'}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void abrirDetalle(seleccionada.id)}
                    disabled={cargandoDetalle}
                    className="bcbm-btn bcbm-btn-primary text-xs py-1.5"
                  >
                    {cargandoDetalle ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    <span>Abrir acta completa</span>
                  </button>
                </div>

                {/* Dirección y datos clave de llamada */}
                <div className="space-y-1 text-xs text-[#42505b]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b8242c]" />
                      <span className="font-medium">
                        {seleccionada.direccion || 'Sin dirección registrada'}
                      </span>
                    </div>
                    {seleccionada.latitud !== null && seleccionada.longitud !== null ? (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-[#bde0cb] bg-[#eaf7ef] px-2 py-0.5 text-[10px] font-bold text-[#1f6b40]">
                        <MapPinCheck className="h-3 w-3" />
                        <span>GPS activo</span>
                      </span>
                    ) : (
                      seleccionada.estado !== 'CERRADA' && (
                        <span className="shrink-0 rounded-full border border-[#f2d08b] bg-[#fff8e6] px-2 py-0.5 text-[10px] font-bold text-[#8a5d10]">
                          Sin GPS
                        </span>
                      )
                    )}
                  </div>

                  {/* Pegado rápido de ubicación WhatsApp directo desde la Ficha de Mando */}
                  {seleccionada.estado !== 'CERRADA' && (
                    <div className="pt-1">
                      {!quickLinkOpen ? (
                        <button
                          type="button"
                          onClick={() => {
                            setQuickLinkError(null);
                            setQuickLinkOpen(true);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            seleccionada.latitud === null
                              ? 'border-[#1f6b40] bg-[#eaf7ef] text-[#14532d] hover:bg-[#daf2e3]'
                              : 'border-[#d8dfe5] bg-white text-[#34414c] hover:bg-[#edf1f4]'
                          }`}
                        >
                          <Link2 className="h-3.5 w-3.5 text-[#1f6b40]" />
                          <span>
                            {seleccionada.latitud === null
                              ? 'Pegar ubicación de WhatsApp (para Mapa y Waze)'
                              : 'Actualizar ubicación GPS desde WhatsApp'}
                          </span>
                        </button>
                      ) : (
                        <div className="rounded-xl border border-[#bde0cb] bg-[#f4fbf7] p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#14532d]">
                              <Link2 className="h-3.5 w-3.5" />
                              <span>Pegar enlace de WhatsApp / Google Maps / Waze</span>
                            </span>
                            <button
                              type="button"
                              disabled={quickLinkBusy}
                              onClick={() => {
                                setQuickLinkOpen(false);
                                setQuickLinkError(null);
                              }}
                              className="rounded p-0.5 text-[#546470] hover:bg-white"
                              title="Cancelar"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="flex flex-col gap-1.5 sm:flex-row">
                            <input
                              type="text"
                              autoFocus
                              disabled={quickLinkBusy}
                              value={quickLinkTexto}
                              onChange={(e) => setQuickLinkTexto(e.target.value)}
                              onPaste={(e) => {
                                const pegado = e.clipboardData.getData('text');
                                if (pegado && pegado.trim()) {
                                  e.preventDefault();
                                  setQuickLinkTexto(pegado.trim());
                                  void guardarUbicacionRapidaEnSeleccionada(pegado.trim());
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void guardarUbicacionRapidaEnSeleccionada();
                                }
                              }}
                              placeholder="Pega aquí el link de WhatsApp (ej. https://maps.app.goo.gl/...) o 12.136, -86.251"
                              className="bcbm-input flex-1 bg-white text-xs"
                            />
                            <button
                              type="button"
                              disabled={quickLinkBusy || !quickLinkTexto.trim()}
                              onClick={() => void guardarUbicacionRapidaEnSeleccionada()}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1f6b40] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#175532] disabled:opacity-60"
                            >
                              {quickLinkBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <MapPinCheck className="h-3.5 w-3.5" />
                              )}
                              <span>Fijar GPS</span>
                            </button>
                          </div>
                          <p className="text-[10px] text-[#35634a]">
                            Al pegarlo se extrae automáticamente el pin, aparece en el{' '}
                            <strong>Mapa Operativo</strong> y activa <strong>Ir con Waze / Google Maps</strong> en{' '}
                            <strong>Mi salida activa</strong>.
                          </p>
                          {quickLinkError && (
                            <p className="rounded-md border border-[#f5c2c7] bg-[#fff5f5] px-2 py-1 text-[11px] font-medium text-[#9b1c24]">
                              {quickLinkError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#697580]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatearFechaHora(seleccionada.fecha_hora)}
                    </span>
                    {seleccionada.solicitante && (
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3 w-3" />
                        {seleccionada.solicitante}
                      </span>
                    )}
                    {seleccionada.telefono && (
                      <a
                        href={`tel:${seleccionada.telefono}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#1f4d7a] hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        {seleccionada.telefono}
                      </a>
                    )}
                  </div>
                  {seleccionada.descripcion && (
                    <p className="rounded-lg border border-[#e7ebee] bg-white px-2.5 py-2 text-[11px] text-[#42505b]">
                      {seleccionada.descripcion}
                    </p>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-4">
                {/* Selector rápido de situación por radio (Incendio controlado, En escena, Traslado hospital...) */}
                <EstadoOperativoSelector
                  emergenciaId={seleccionada.id}
                  estadoActa={seleccionada.estado}
                  estadoActual={seleccionada.estado_operativo}
                  notaActual={seleccionada.estado_operativo_nota}
                  actualizadoEn={seleccionada.estado_operativo_actualizado_en}
                  tipoNombre={seleccionada.tipo_nombre}
                  actaFormato={seleccionada.acta_formato}
                  unidades={salidasSel.map((s) => s.unidad_codigo)}
                  onUpdated={(msg) => {
                    setOkMsg(`Acta ${refActa(seleccionada)}: ${msg}`);
                    void cargar(true);
                  }}
                  onError={(msg) => setError(msg)}
                />

                {/* Unidades despachadas con acciones directas por unidad */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#34414c]">
                      <Truck className="h-3.5 w-3.5 text-[#651a21]" />
                      <span>Unidades despachadas ({salidasSel.length})</span>
                    </span>
                    {seleccionada.estado !== 'CERRADA' && (
                      <button
                        type="button"
                        disabled={cargandoDetalle}
                        onClick={() => void abrirDetalle(seleccionada.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#f2c6c9] bg-[#fdf2f3] px-2 py-0.5 text-[11px] font-bold text-[#9b1c24] hover:bg-[#fbe3e5]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Despachar / refuerzo</span>
                      </button>
                    )}
                  </div>

                  {salidasSel.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#d8dfe5] bg-[#f8fafc] p-3 text-center text-xs text-[#697580]">
                      Ninguna unidad despachada aún para esta acta.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {salidasSel.map((s) => {
                        const activa = !s.retorno;
                        const enLugar = Boolean(s.llegada) && !s.retorno;
                        const segs = activa
                          ? segundosDesdeManagua(enLugar ? s.llegada : s.salida, ahoraMs)
                          : 0;
                        return (
                          <div
                            key={s.id}
                            className={`rounded-xl border p-3 text-xs ${
                              activa
                                ? 'border-[#e8cc84] bg-[#fffcf4]'
                                : 'border-[#e2e8ee] bg-[#f8fafc]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-display text-sm font-extrabold text-[#20282f]">
                                  {s.unidad_codigo}
                                </span>
                                <Badge
                                  label={s.retorno ? 'Retornó' : enLugar ? 'En lugar' : 'En camino'}
                                  tone={s.retorno ? 'ok' : enLugar ? 'warning' : 'danger'}
                                />
                                {activa && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fce5e7] px-2 py-0.5 font-mono text-[11px] font-bold text-[#a31d25]">
                                    <Timer className="h-3 w-3" />
                                    {formatearCronometro(segs)}
                                  </span>
                                )}
                              </div>

                              {!s.llegada && !s.retorno && (
                                <button
                                  type="button"
                                  disabled={quickBusy}
                                  onClick={() => void registrarMovUnClic(s, true)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#b8242c] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#991b22] disabled:opacity-60"
                                >
                                  {quickBusy ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Zap className="h-3 w-3" />
                                  )}
                                  <span>Llegó ahora</span>
                                </button>
                              )}
                              {Boolean(s.llegada) && !s.retorno && (
                                <button
                                  type="button"
                                  disabled={quickBusy}
                                  onClick={() => void registrarMovUnClic(s, false)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#1f6b40] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#175532] disabled:opacity-60"
                                >
                                  {quickBusy ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Zap className="h-3 w-3" />
                                  )}
                                  <span>Retornó ahora</span>
                                </button>
                              )}
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#546470]">
                              <span>
                                Sale: <strong className="font-mono text-[#20282f]">{formatearFechaHora(s.salida, '—', false)}</strong>
                              </span>
                              <span>
                                Llega: <strong className="font-mono text-[#20282f]">{formatearFechaHora(s.llegada, 'Pend.', false)}</strong>
                              </span>
                              <span>
                                Retorna: <strong className="font-mono text-[#20282f]">{formatearFechaHora(s.retorno, 'Pend.', false)}</strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(pendientesLlegada.length > 0 || pendientesRetorno.length > 0) && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {pendientesLlegada.length > 0 && (
                        <button
                          type="button"
                          onClick={() => abrirMovimientoRapido(true)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
                        >
                          <MapPinCheck className="h-3 w-3" />
                          <span>Llegada otra hora…</span>
                        </button>
                      )}
                      {pendientesRetorno.length > 0 && (
                        <button
                          type="button"
                          onClick={() => abrirMovimientoRapido(false)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Retorno otra hora…</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Acciones de gestión del acta y compartir */}
                <div className="space-y-2.5 border-t border-[#edf0f3] pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={seleccionada.estado === 'CERRADA'}
                      onClick={() => void abrirFormulario(seleccionada)}
                      className="bcbm-btn bcbm-btn-secondary text-xs py-1.5"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      disabled={seleccionada.estado === 'CERRADA'}
                      onClick={() => abrirCierre(seleccionada)}
                      className="bcbm-btn bcbm-btn-secondary border-[#bde0cb] bg-[#f4fbf7] text-[#1f6b40] hover:bg-[#e5f6ec] text-xs py-1.5"
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                      <span>Cerrar acta</span>
                    </button>
                    <a
                      href={`/api/emergencias/${seleccionada.id}/acta-pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bcbm-btn bcbm-btn-secondary text-xs py-1.5 text-[#651a21]"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>PDF Oficial</span>
                    </a>
                    {seleccionada.estado === 'REPORTADA' && (
                      <button
                        type="button"
                        onClick={eliminarSeleccionada}
                        className="bcbm-btn bcbm-btn-danger text-xs py-1.5 ml-auto"
                        title="Eliminar acta pendiente sin salidas"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Eliminar</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copiarFicha(seleccionada)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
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
                      className="inline-flex items-center gap-1 rounded-md border border-[#bde0cb] bg-[#eaf7ef] px-2.5 py-1 text-[11px] font-bold text-[#1f6b40] hover:bg-[#dbf1e3]"
                    >
                      <span>WhatsApp</span>
                    </a>
                    {seleccionada.latitud !== null && seleccionada.longitud !== null && (
                      <>
                        <a
                          href={urlGoogleMaps(seleccionada.latitud, seleccionada.longitud)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Maps</span>
                        </a>
                        <a
                          href={urlWaze(seleccionada.latitud, seleccionada.longitud)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                        >
                          <Navigation className="h-3 w-3" />
                          <span>Waze</span>
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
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
              <SearchableSelect
                id="f-tipo"
                value={fTipoId}
                onChange={setFTipoId}
                placeholder="Sin clasificar"
                searchPlaceholder="Buscar tipo de emergencia…"
                options={tipos.map((t) => ({
                  value: String(t.id),
                  label: t.nombre,
                }))}
              />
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

          {/* Pegado rápido de ubicación desde WhatsApp / Google Maps / Waze (siempre visible) */}
          <div className="rounded-xl border border-[#bde0cb] bg-[#f4fbf7] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="f-link-ubicacion"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#14532d]"
              >
                <Link2 className="h-4 w-4 text-[#1f6b40]" />
                <span>Ubicación desde WhatsApp / Google Maps / Waze</span>
              </label>
              {fLat !== null && fLon !== null ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#1f6b40] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                  <MapPinCheck className="h-3 w-3" />
                  <span>
                    {fLat.toFixed(5)}, {fLon.toFixed(5)}
                  </span>
                </span>
              ) : (
                <span className="text-[11px] font-medium text-[#4a6b59]">
                  Opcional · Sincroniza con Mapa Operativo y Waze
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="f-link-ubicacion"
                type="text"
                className="bcbm-input flex-1 bg-white text-xs"
                placeholder="Pega el enlace enviado por WhatsApp (maps.google.com, maps.app.goo.gl, waze.com) o coordenadas"
                value={fLinkUbicacion}
                onChange={(e) => setFLinkUbicacion(e.target.value)}
                onPaste={(e) => {
                  const pegado = e.clipboardData.getData('text');
                  if (pegado && pegado.trim()) {
                    const limpio = pegado.trim();
                    if (/https?:\/\//i.test(limpio) || parsearCoordenadasTexto(limpio)) {
                      e.preventDefault();
                      setFLinkUbicacion(limpio);
                      void resolverEnlaceUbicacion(limpio);
                    }
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void resolverEnlaceUbicacion();
                  }
                }}
              />
              <button
                type="button"
                disabled={resolviendoLink || !fLinkUbicacion.trim()}
                onClick={() => void resolverEnlaceUbicacion()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1f6b40] px-3 py-2 text-xs font-bold text-white hover:bg-[#175532] disabled:opacity-60"
              >
                {resolviendoLink ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MapPin className="h-3.5 w-3.5" />
                )}
                <span>Extraer GPS</span>
              </button>
            </div>

            {linkAviso && (
              <div
                className={`rounded-lg border px-2.5 py-2 text-xs ${
                  linkAviso.tipo === 'ok'
                    ? 'border-[#bde0cb] bg-white text-[#14532d]'
                    : linkAviso.tipo === 'warn'
                      ? 'border-[#f2d08b] bg-[#fff9e8] text-[#8a5d10]'
                      : 'border-[#f5c2c7] bg-[#fff5f5] text-[#9b1c24]'
                }`}
              >
                <p className="font-medium">{linkAviso.texto}</p>
                {linkAviso.direccionSugerida &&
                  fDireccion.trim() !== linkAviso.direccionSugerida.slice(0, 200) && (
                    <button
                      type="button"
                      onClick={() => setFDireccion(linkAviso.direccionSugerida!.slice(0, 200))}
                      className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-[#bde0cb] bg-[#eaf7ef] px-2 py-0.5 text-[11px] font-bold text-[#14532d] hover:bg-[#daf2e3]"
                    >
                      <MapPin className="h-3 w-3" />
                      <span>Usar dirección detectada: {linkAviso.direccionSugerida}</span>
                    </button>
                  )}
              </div>
            )}

            {fLat !== null && fLon !== null && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={urlWaze(fLat, fLon)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#bfdbfe] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1d4ed8] hover:bg-[#eff6ff]"
                  >
                    <Navigation className="h-3 w-3" />
                    <span>Probar en Waze</span>
                  </a>
                  <a
                    href={urlGoogleMaps(fLat, fLon)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Ver en Google Maps</span>
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFLat(null);
                    setFLon(null);
                    setFLinkUbicacion('');
                    setLinkAviso(null);
                  }}
                  className="text-[11px] font-semibold text-[#9b1c24] hover:underline"
                >
                  Quitar GPS
                </button>
              </div>
            )}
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
                      <SearchableSelect
                        id="d-unidad"
                        value={dUnidadId}
                        onChange={setDUnidadId}
                        required={despacharAlGuardar}
                        clearable={!despacharAlGuardar}
                        placeholder={
                          dUnidadesDisponibles.length === 0
                            ? 'Sin unidades disponibles'
                            : 'Seleccionar unidad…'
                        }
                        searchPlaceholder="Buscar por código o tipo (ej. M-19, ambulancia)…"
                        options={dUnidadesDisponibles.map((u) => ({
                          value: String(u.id),
                          badge: u.codigo,
                          label: u.tipo,
                          searchText: `${u.codigo} ${u.tipo}`,
                        }))}
                      />
                    </div>
                    <div>
                      <label htmlFor="d-op" className="bcbm-label">
                        Operador autorizado *
                      </label>
                      <SearchableSelect
                        id="d-op"
                        value={dOperadorId}
                        disabled={!dUnidadId}
                        onChange={setDOperadorId}
                        required={despacharAlGuardar}
                        clearable={!despacharAlGuardar}
                        enableGroupFilter
                        placeholder={
                          !dUnidadId
                            ? 'Selecciona una unidad primero'
                            : dOperadoresAutorizados.length === 0
                              ? 'Sin operadores autorizados disponibles'
                              : 'Buscar operador por nombre, carnet o rango…'
                        }
                        searchPlaceholder="Nombre, apellido, carnet, rango o compañía…"
                        options={dOperadoresAutorizados.map((p) => ({
                          value: String(p.id),
                          badge: p.numero_carnet ? `#${p.numero_carnet}` : undefined,
                          label: p.nombre,
                          sublabel: [p.rango, p.compania].filter(Boolean).join(' · ') || undefined,
                          group: p.compania ?? null,
                          searchText: `${p.numero_carnet ?? ''} ${p.rango ?? ''} ${p.compania ?? ''} ${p.escuadra ?? ''}`,
                        }))}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="d-jefe" className="bcbm-label">
                      Jefe de unidad (opcional)
                    </label>
                    <SearchableSelect
                      id="d-jefe"
                      value={dJefeId}
                      onChange={setDJefeId}
                      enableGroupFilter
                      placeholder="Sin jefe asignado (buscar por nombre, carnet o rango…)"
                      searchPlaceholder="Nombre, apellido, carnet, rango o compañía…"
                      options={dPersonalVisible.map((p) => ({
                        value: String(p.id),
                        badge: p.numero_carnet ? `#${p.numero_carnet}` : undefined,
                        label: p.nombre,
                        sublabel: [p.rango, p.compania].filter(Boolean).join(' · ') || undefined,
                        group: p.compania ?? null,
                        searchText: `${p.numero_carnet ?? ''} ${p.rango ?? ''} ${p.compania ?? ''} ${p.escuadra ?? ''}`,
                      }))}
                    />
                  </div>
                  <div>
                    <div className="bcbm-label">Otros integrantes ({dParticipantes.length})</div>
                    <SearchableMultiSelect
                      values={dParticipantes}
                      onChange={setDParticipantes}
                      searchPlaceholder="Buscar tripulantes por carnet, nombre, apellido, rango o compañía…"
                      maxHeightClass="max-h-44"
                      options={dPersonalVisible.map((p) => ({
                        id: p.id,
                        badge: p.numero_carnet ? `#${p.numero_carnet}` : undefined,
                        label: p.nombre,
                        sublabel: [p.rango, p.compania].filter(Boolean).join(' · ') || undefined,
                        group: p.compania ?? null,
                        searchText: `${p.numero_carnet ?? ''} ${p.rango ?? ''} ${p.compania ?? ''} ${p.escuadra ?? ''}`,
                      }))}
                    />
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
            {/* Cambio rápido de estado operativo por radio directamente desde el acta abierta */}
            <EstadoOperativoSelector
              emergenciaId={detalleActa.id}
              estadoActa={detalleActa.estado}
              estadoActual={detalleActa.estado_operativo}
              notaActual={detalleActa.estado_operativo_nota}
              actualizadoEn={detalleActa.estado_operativo_actualizado_en}
              tipoNombre={detalleActa.tipo_nombre}
              actaFormato={detalleActa.acta_formato}
              unidades={(detalleActa.salidas ?? []).map((s) => s.unidad_codigo)}
              onUpdated={(msg) => {
                setOkMsg(`Acta ${refActa(detalleActa)}: ${msg}`);
                void cargar(true);
                void abrirDetalle(detalleActa.id);
              }}
              onError={(msg) => setError(msg)}
            />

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
