'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import {
  BCBM_ESTACION_CENTRAL,
  ESTADO_EMERGENCIA_LABELS,
  ESTADO_HIDRANTE_LABELS,
  ESTADO_UNIDAD_LABELS,
  PRIORIDAD_LABELS,
} from '@/lib/domain/constants';
import {
  segundosDesdeManagua,
  urlGoogleMaps,
  urlMapillary,
  urlStreetView,
  urlWaze,
} from '@/lib/domain/cabina-helpers';
import { formatearFechaHora } from '@/lib/domain/datetime';
import { HOSPITALES_MANAGUA } from '@/lib/domain/hospitales-managua';
import managuaDistritosRaw from '@/lib/domain/managua-distritos.json';
import type {
  EstadoEmergenciaDb,
  EstadoUnidad,
  HidranteRow,
  PrioridadEmergencia,
  SalidaView,
  UnidadUbicacionLive,
  UnidadUbicacionPunto,
} from '@/lib/domain/types';

export interface DistritoProps {
  osmId: number;
  numero: string;
  nombre: string;
  color: string;
  labelLat: number;
  labelLon: number;
}

export const MANAGUA_DISTRITOS = managuaDistritosRaw as unknown as FeatureCollection<
  Geometry,
  DistritoProps
>;

export interface MapaEmergenciaItem {
  id: number;
  numero_acta: string | null;
  tipo_nombre: string;
  direccion: string | null;
  descripcion: string | null;
  prioridad: PrioridadEmergencia | null;
  estado: EstadoEmergenciaDb;
  fecha_hora: string;
  escuadra: string | null;
  solicitante: string | null;
  telefono: string | null;
  latitud: number | null;
  longitud: number | null;
  salidas: SalidaView[];
}

function esc(val: string | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colorPrioridad(p: PrioridadEmergencia | null, cerrada: boolean): string {
  if (cerrada) return '#697580';
  if (p === 'CRITICA') return '#b8242c';
  if (p === 'ALTA') return '#d97706';
  if (p === 'MEDIA') return '#2563eb';
  return '#1f6b40';
}

export type EstiloMapa = 'calles' | 'satelite' | 'hibrido' | 'relieve' | 'oscuro';

function colorHidrante(estado: HidranteRow['estado']): string {
  if (estado === 'OPERATIVO') return '#15803d';
  if (estado === 'BAJA_PRESION') return '#ca8a04';
  return '#b8242c';
}

function colorUnidadGps(estado: EstadoUnidad, reciente: boolean): string {
  if (!reciente) return '#64748b';
  if (estado === 'EN_EMERGENCIA') return '#b8242c';
  if (estado === 'EN_SERVICIO') return '#2563eb';
  if (estado === 'MANTENIMIENTO') return '#d97706';
  return '#15803d';
}

export default function MapaLeafletCanvas({
  emergencias,
  hidrantes,
  ubicacionesUnidades,
  rutaHistorial,
  rutaPlaybackIdx,
  estiloMapa = 'calles',
  mostrarDistritos,
  mostrarHospitales,
  mostrarHidrantes,
  mostrarEstacion,
  mostrarUnidadesGps,
  modoMarcarHidrante,
  modoStreetView = false,
  focusCoord,
  onMapClick,
  onEditarHidrante,
  onStreetViewSelect,
}: {
  emergencias: MapaEmergenciaItem[];
  hidrantes: HidranteRow[];
  ubicacionesUnidades: UnidadUbicacionLive[];
  rutaHistorial?: { routeKey: number; codigoUnidad: string; puntos: UnidadUbicacionPunto[] } | null;
  rutaPlaybackIdx?: number | null;
  estiloMapa?: EstiloMapa;
  mostrarDistritos: boolean;
  mostrarHospitales: boolean;
  mostrarHidrantes: boolean;
  mostrarEstacion: boolean;
  mostrarUnidadesGps: boolean;
  modoMarcarHidrante: boolean;
  modoStreetView?: boolean;
  focusCoord: { lat: number; lon: number; zoom?: number; key: number } | null;
  onMapClick: (lat: number, lon: number) => void;
  onEditarHidrante: (h: HidranteRow) => void;
  onStreetViewSelect?: (lat: number, lon: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileGroupRef = useRef<L.LayerGroup | null>(null);
  const distritosGroupRef = useRef<L.LayerGroup | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const playbackGroupRef = useRef<L.LayerGroup | null>(null);
  const pegmanGroupRef = useRef<L.LayerGroup | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const lastFittedRouteKeyRef = useRef<number | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const onEditarRef = useRef(onEditarHidrante);
  const onStreetViewRef = useRef(onStreetViewSelect);
  const modoRef = useRef(modoMarcarHidrante);
  const modoSvRef = useRef(modoStreetView);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    onEditarRef.current = onEditarHidrante;
  }, [onEditarHidrante]);

  useEffect(() => {
    onStreetViewRef.current = onStreetViewSelect;
  }, [onStreetViewSelect]);

  useEffect(() => {
    modoRef.current = modoMarcarHidrante;
    modoSvRef.current = modoStreetView;
    const container = containerRef.current;
    if (container) {
      container.style.cursor = modoMarcarHidrante || modoStreetView ? 'crosshair' : '';
    }
  }, [modoMarcarHidrante, modoStreetView]);

  // Inicializar mapa centrado en Managua urbana (Distritos I-VII + BCBM + hospitales)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [12.134, -86.268],
      zoom: 12,
      zoomControl: true,
    });

    // Pane dedicado para polígonos de distritos debajo de todos los pines interactivos
    const distPane = map.createPane('distritosPane');
    distPane.style.zIndex = '350';

    const baseTileGroup = L.layerGroup().addTo(map);
    const distGroup = L.layerGroup().addTo(map);
    const routeGroup = L.layerGroup().addTo(map);
    const playbackGroup = L.layerGroup().addTo(map);
    const pegmanGroup = L.layerGroup().addTo(map);
    const markerGroup = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lon = Number(e.latlng.lng.toFixed(6));
      if (modoRef.current) {
        onMapClickRef.current(lat, lon);
      } else if (modoSvRef.current) {
        onStreetViewRef.current?.(lat, lon);
      }
    });

    mapRef.current = map;
    baseTileGroupRef.current = baseTileGroup;
    distritosGroupRef.current = distGroup;
    routeGroupRef.current = routeGroup;
    playbackGroupRef.current = playbackGroup;
    pegmanGroupRef.current = pegmanGroup;
    markersGroupRef.current = markerGroup;

    // Recalcular tamaño de Leaflet ante cambios de orientación o colapso de barra lateral
    const containerEl = containerRef.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
          })
        : null;
    if (resizeObserver && containerEl) {
      resizeObserver.observe(containerEl);
    }

    return () => {
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      baseTileGroupRef.current = null;
      distritosGroupRef.current = null;
      routeGroupRef.current = null;
      playbackGroupRef.current = null;
      pegmanGroupRef.current = null;
      markersGroupRef.current = null;
      lastFittedRouteKeyRef.current = null;
    };
  }, []);

  // Cambiar capa base del mapa (Calles / Satélite / Híbrido / Relieve / Nocturno) sin resetear zoom ni posición
  useEffect(() => {
    const group = baseTileGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (estiloMapa === 'satelite') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Imágenes &copy; Esri, Maxar, Earthstar Geographics',
          maxZoom: 19,
        },
      ).addTo(group);
    } else if (estiloMapa === 'hibrido') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Imágenes &copy; Esri',
          maxZoom: 19,
        },
      ).addTo(group);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          opacity: 0.9,
        },
      ).addTo(group);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
        },
      ).addTo(group);
    } else if (estiloMapa === 'relieve') {
      L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors, SRTM | &copy; OpenTopoMap',
        maxZoom: 17,
      }).addTo(group);
    } else if (estiloMapa === 'oscuro') {
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        maxZoom: 20,
      }).addTo(group);
    } else {
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(group);
    }
  }, [estiloMapa]);

  // Herramienta Pegman ("la personita" amarilla arrastrable) para abrir Street View 360° en cualquier calle
  useEffect(() => {
    const group = pegmanGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();
    if (!modoStreetView) return;

    const buildPopupHtml = (lat: number, lon: number) => `
      <div style="font-family:Segoe UI,sans-serif;min-width:215px;">
        <div style="font-weight:800;font-size:13px;color:#9a630a;">Vista de calle 360° (Pegman)</div>
        <div style="font-size:11px;color:#546470;margin-top:2px;">Arrastra la personita amarilla a cualquier calle o haz clic en el mapa.</div>
        <div style="font-family:monospace;font-size:10px;color:#697580;margin-top:4px;">${lat.toFixed(6)}, ${lon.toFixed(6)}</div>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:5px;">
          <a href="${urlStreetView(lat, lon)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;padding:6px 10px;border-radius:6px;background:#e3b447;color:#20282f;font-size:11px;font-weight:800;text-decoration:none;">Abrir Google Street View 360° ↗</a>
          <a href="${urlMapillary(lat, lon)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:600;text-decoration:underline;text-align:center;">Alternativa libre: Mapillary 360°</a>
        </div>
      </div>
    `;

    const c = map.getCenter();
    const startLat = Number(c.lat.toFixed(6));
    const startLon = Number(c.lng.toFixed(6));
    const pegIcon = L.divIcon({
      className: 'bcbm-leaflet-icon',
      html: `<div title="Arrastra a cualquier calle para ver Street View 360°" style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#f5b700;border:3px solid #ffffff;color:#20282f;box-shadow:0 0 0 5px rgba(245,183,0,0.35), 0 4px 12px rgba(0,0,0,0.4);cursor:grab;"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="4.5" r="2.5"/><path d="M9.5 8.5h5a1.5 1.5 0 0 1 1.5 1.5v5h-2v6h-4v-6H8v-5a1.5 1.5 0 0 1 1.5-1.5z"/></svg></div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    const marker = L.marker([startLat, startLon], {
      icon: pegIcon,
      draggable: true,
      zIndexOffset: 1000,
    })
      .bindPopup(buildPopupHtml(startLat, startLon))
      .addTo(group);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const lat = Number(pos.lat.toFixed(6));
      const lon = Number(pos.lng.toFixed(6));
      marker.setPopupContent(buildPopupHtml(lat, lon)).openPopup();
      onStreetViewRef.current?.(lat, lon);
    });

    const onClickMove = (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lon = Number(e.latlng.lng.toFixed(6));
      marker.setLatLng([lat, lon]);
      marker.setPopupContent(buildPopupHtml(lat, lon)).openPopup();
    };
    map.on('click', onClickMove);

    marker.openPopup();
    onStreetViewRef.current?.(startLat, startLon);

    return () => {
      map.off('click', onClickMove);
    };
  }, [modoStreetView]);

  // Enfocar coordenada o distrito seleccionado desde el panel lateral
  useEffect(() => {
    if (!focusCoord || !mapRef.current) return;
    mapRef.current.flyTo([focusCoord.lat, focusCoord.lon], focusCoord.zoom ?? 16, {
      duration: 0.65,
    });
  }, [focusCoord]);

  // Capa de división por Distritos de Managua (I - VII)
  useEffect(() => {
    const group = distritosGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!mostrarDistritos) return;

    const geoLayer = L.geoJSON(MANAGUA_DISTRITOS, {
      pane: 'distritosPane',
      style: (feature) => {
        const props = (feature as Feature<Geometry, DistritoProps> | undefined)?.properties;
        const color = props?.color ?? '#334155';
        return {
          color,
          weight: 2.2,
          opacity: 0.85,
          dashArray: '6 4',
          fillColor: color,
          fillOpacity: 0.08,
        };
      },
      onEachFeature: (feature, layer) => {
        const props = (feature as Feature<Geometry, DistritoProps>).properties;
        if (!props) return;
        layer.bindTooltip(props.nombre, {
          sticky: true,
          direction: 'top',
          opacity: 0.92,
        });
        layer.on('mouseover', () => {
          if ('setStyle' in layer && typeof layer.setStyle === 'function') {
            layer.setStyle({ fillOpacity: 0.17, weight: 3 });
          }
        });
        layer.on('mouseout', () => {
          geoLayer.resetStyle(layer);
        });
      },
    });
    geoLayer.addTo(group);

    // Etiquetas permanentes centradas en cada Distrito
    for (const f of MANAGUA_DISTRITOS.features) {
      const p = f.properties;
      const lblIcon = L.divIcon({
        className: 'bcbm-distrito-label',
        html: `<div style="display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;padding:2px 7px;border-radius:9999px;background:rgba(255,255,255,0.88);border:1.5px solid ${p.color};color:${p.color};font-family:Segoe UI,sans-serif;font-weight:800;font-size:10px;letter-spacing:0.02em;box-shadow:0 1px 4px rgba(15,23,42,0.18);pointer-events:none;">${esc(p.nombre)}</div>`,
        iconSize: [74, 20],
        iconAnchor: [37, 10],
      });
      L.marker([p.labelLat, p.labelLon], {
        icon: lblIcon,
        interactive: false,
        pane: 'distritosPane',
      }).addTo(group);
    }
  }, [mostrarDistritos]);

  // Capa de historial de recorrido / ruta de la unidad seleccionada
  useEffect(() => {
    const group = routeGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    if (!rutaHistorial || rutaHistorial.puntos.length === 0) {
      lastFittedRouteKeyRef.current = null;
      return;
    }

    const { codigoUnidad, puntos } = rutaHistorial;
    const latlngs: [number, number][] = puntos.map((p) => [p.latitud, p.longitud]);

    if (latlngs.length >= 2) {
      // Borde blanco para alto contraste sobre calles de OpenStreetMap
      L.polyline(latlngs, {
        color: '#ffffff',
        weight: 7,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(group);

      // Línea principal del recorrido
      L.polyline(latlngs, {
        color: '#1d4ed8',
        weight: 4,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(group);
    }

    // Puntos intermedios clickeables (muestreo si hay > 150 puntos para fluidez)
    const step = puntos.length > 150 ? Math.ceil(puntos.length / 150) : 1;
    for (let i = 0; i < puntos.length; i += step) {
      if (i === 0 || i === puntos.length - 1) continue;
      const p = puntos[i];
      L.circleMarker([p.latitud, p.longitud], {
        radius: 3.5,
        color: '#ffffff',
        weight: 1.5,
        fillColor: '#1d4ed8',
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<div style="font-family:Segoe UI,sans-serif;min-width:185px;">
            <div style="font-weight:800;font-size:12px;color:#1d4ed8;">${esc(codigoUnidad)} · Punto #${i + 1}</div>
            <div style="font-size:11px;color:#20282f;margin-top:3px;"><strong>Hora:</strong> ${esc(formatearFechaHora(p.registrado_en, '—', false))}</div>
            <div style="font-size:11px;color:#34414c;margin-top:2px;">
              <strong>Vel.:</strong> ${p.velocidad_kmh !== null ? `${p.velocidad_kmh} km/h` : '0 km/h'}
              ${p.precision_m !== null ? ` · ±${Math.round(p.precision_m)} m` : ''}
            </div>
            <div style="font-size:10px;color:#697580;margin-top:2px;">Fuente: ${p.fuente === 'TRACCAR' ? 'Traccar 24/7' : 'PWA'}${p.bateria_pct !== null ? ` · Bat. ${p.bateria_pct}%` : ''}</div>
          </div>`,
        )
        .addTo(group);
    }

    // Pin de INICIO (A)
    const inicio = puntos[0];
    const startIcon = L.divIcon({
      className: 'bcbm-leaflet-icon',
      html: `<div style="display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:9999px;background:#15803d;border:2px solid #ffffff;color:#ffffff;font-family:Segoe UI,sans-serif;font-weight:800;font-size:10px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);">INICIO · ${esc(codigoUnidad)}</div>`,
      iconSize: [86, 22],
      iconAnchor: [43, 11],
    });
    L.marker([inicio.latitud, inicio.longitud], { icon: startIcon, zIndexOffset: 650 })
      .bindPopup(
        `<div style="font-family:Segoe UI,sans-serif;min-width:190px;">
          <div style="font-weight:800;color:#15803d;font-size:12px;">Inicio del recorrido · ${esc(codigoUnidad)}</div>
          <div style="font-size:11px;color:#20282f;margin-top:3px;">${esc(formatearFechaHora(inicio.registrado_en, '—', false))}</div>
          <div style="font-size:10px;color:#697580;margin-top:2px;">${inicio.latitud.toFixed(5)}, ${inicio.longitud.toFixed(5)}</div>
        </div>`,
      )
      .addTo(group);

    // Pin de FIN (B) si hay al menos 2 puntos
    if (puntos.length >= 2) {
      const fin = puntos[puntos.length - 1];
      const endIcon = L.divIcon({
        className: 'bcbm-leaflet-icon',
        html: `<div style="display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:9999px;background:#b8242c;border:2px solid #ffffff;color:#ffffff;font-family:Segoe UI,sans-serif;font-weight:800;font-size:10px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);">FIN · ${esc(codigoUnidad)}</div>`,
        iconSize: [74, 22],
        iconAnchor: [37, 11],
      });
      L.marker([fin.latitud, fin.longitud], { icon: endIcon, zIndexOffset: 660 })
        .bindPopup(
          `<div style="font-family:Segoe UI,sans-serif;min-width:190px;">
            <div style="font-weight:800;color:#b8242c;font-size:12px;">Fin del recorrido · ${esc(codigoUnidad)}</div>
            <div style="font-size:11px;color:#20282f;margin-top:3px;">${esc(formatearFechaHora(fin.registrado_en, '—', false))}</div>
            <div style="font-size:10px;color:#697580;margin-top:2px;">${fin.latitud.toFixed(5)}, ${fin.longitud.toFixed(5)}</div>
          </div>`,
        )
        .addTo(group);
    }

    // Encuadrar SOLO UNA VEZ cuando el usuario carga una nueva ruta (no bloquear zoom/pan después)
    if (lastFittedRouteKeyRef.current !== rutaHistorial.routeKey) {
      lastFittedRouteKeyRef.current = rutaHistorial.routeKey;
      if (latlngs.length === 1) {
        map.flyTo(latlngs[0], 16, { duration: 0.6 });
      } else {
        map.fitBounds(L.latLngBounds(latlngs), { padding: [38, 38], maxZoom: 16 });
      }
    }
  }, [rutaHistorial]);

  // Marcador móvil de reproducción del historial (slider / Play)
  useEffect(() => {
    const group = playbackGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (
      !rutaHistorial ||
      rutaPlaybackIdx === null ||
      rutaPlaybackIdx === undefined ||
      rutaPlaybackIdx < 0 ||
      rutaPlaybackIdx >= rutaHistorial.puntos.length
    ) {
      return;
    }

    const p = rutaHistorial.puntos[rutaPlaybackIdx];
    const pbIcon = L.divIcon({
      className: 'bcbm-leaflet-icon',
      html: `<div style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:9999px;background:#e3b447;border:2.5px solid #651a21;color:#20282f;font-family:Segoe UI,sans-serif;font-weight:900;font-size:11px;white-space:nowrap;box-shadow:0 0 0 6px rgba(227,180,71,0.35), 0 3px 10px rgba(0,0,0,0.4);">● ${esc(rutaHistorial.codigoUnidad)}</div>`,
      iconSize: [74, 26],
      iconAnchor: [37, 13],
    });
    L.marker([p.latitud, p.longitud], { icon: pbIcon, zIndexOffset: 900 }).addTo(group);
  }, [rutaHistorial, rutaPlaybackIdx]);

  // Renderizar marcadores: Estación BCBM (contiguo al MTI), Hospitales H-1..H-19, Hidrantes y Emergencias
  useEffect(() => {
    const group = markersGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Estación Central BCBM (contiguo al MTI)
    if (mostrarEstacion) {
      const estIcon = L.divIcon({
        className: 'bcbm-leaflet-icon',
        html: `<div style="display:flex;align-items:center;justify-content:center;gap:3px;padding:0 7px;height:30px;border-radius:9px;background:#651a21;border:2px solid #e3b447;color:#fff;font-family:Segoe UI,sans-serif;font-weight:800;font-size:11px;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.4);">★ BCBM</div>`,
        iconSize: [70, 30],
        iconAnchor: [35, 15],
      });
      L.marker([BCBM_ESTACION_CENTRAL.latitud, BCBM_ESTACION_CENTRAL.longitud], {
        icon: estIcon,
        zIndexOffset: 500,
      })
        .bindPopup(
          `<div style="font-family:Segoe UI,sans-serif;min-width:210px;">
            <div style="font-weight:800;color:#651a21;font-size:13px;">${esc(BCBM_ESTACION_CENTRAL.nombre)}</div>
            <div style="font-size:11px;color:#34414c;margin-top:2px;">${esc(BCBM_ESTACION_CENTRAL.direccion)}</div>
            <div style="font-size:11px;color:#697580;margin-top:2px;">${esc(BCBM_ESTACION_CENTRAL.distrito)} · ${BCBM_ESTACION_CENTRAL.latitud.toFixed(5)}, ${BCBM_ESTACION_CENTRAL.longitud.toFixed(5)}</div>
            <div style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;">
              <a href="${urlGoogleMaps(BCBM_ESTACION_CENTRAL.latitud, BCBM_ESTACION_CENTRAL.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Google Maps</a>
              <a href="${urlWaze(BCBM_ESTACION_CENTRAL.latitud, BCBM_ESTACION_CENTRAL.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Waze</a>
              <a href="${urlStreetView(BCBM_ESTACION_CENTRAL.latitud, BCBM_ESTACION_CENTRAL.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#9a630a;font-weight:700;text-decoration:underline;">Street View 360°</a>
            </div>
          </div>`,
        )
        .addTo(group);
    }

    // 2. Hospitales de Managua con código radial (H-1 .. H-19)
    if (mostrarHospitales) {
      for (const h of HOSPITALES_MANAGUA) {
        if (h.latitud === null || h.longitud === null) continue;
        const hospIcon = L.divIcon({
          className: 'bcbm-leaflet-icon',
          html: `<div style="display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:7px;background:#0f4c81;border:1.8px solid #ffffff;color:#ffffff;font-family:Segoe UI,sans-serif;font-weight:800;font-size:10px;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,0.35);"><span style="display:inline-flex;align-items:center;justify-content:center;width:13px;height:13px;border-radius:3px;background:#ffffff;color:#dc2626;font-weight:900;font-size:11px;line-height:1;">+</span><span>${esc(h.codigo)}</span></div>`,
          iconSize: [52, 22],
          iconAnchor: [26, 11],
        });
        L.marker([h.latitud, h.longitud], { icon: hospIcon, zIndexOffset: 250 })
          .bindPopup(
            `<div style="font-family:Segoe UI,sans-serif;min-width:210px;">
              <div style="display:inline-block;padding:1px 6px;border-radius:4px;background:#0f4c81;color:#fff;font-size:11px;font-weight:800;">${esc(h.codigo)}</div>
              <div style="font-weight:700;font-size:13px;color:#20282f;margin-top:4px;">${esc(h.nombre)}</div>
              ${h.nota ? `<div style="font-size:11px;color:#546470;margin-top:2px;">${esc(h.nota)}</div>` : ''}
              ${h.distrito ? `<div style="font-size:11px;color:#697580;margin-top:2px;">${esc(h.distrito)}</div>` : ''}
              <div style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;">
                <a href="${urlGoogleMaps(h.latitud, h.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Google Maps</a>
                <a href="${urlWaze(h.latitud, h.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Waze</a>
                <a href="${urlStreetView(h.latitud, h.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#9a630a;font-weight:700;text-decoration:underline;">Street View 360°</a>
              </div>
            </div>`,
          )
          .addTo(group);
      }
    }

    // 3. Hidrantes (gota de agua para no confundir con códigos H-1..H-20 de hospitales)
    if (mostrarHidrantes) {
      for (const h of hidrantes) {
        const bg = colorHidrante(h.estado);
        const hIcon = L.divIcon({
          className: 'bcbm-leaflet-icon',
          html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:${bg};border:2px solid #ffffff;color:#ffffff;font-weight:800;font-size:11px;box-shadow:0 2px 6px rgba(0,0,0,0.3);"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        const marker = L.marker([h.latitud, h.longitud], { icon: hIcon, zIndexOffset: 200 });
        const popupEl = document.createElement('div');
        popupEl.style.fontFamily = 'Segoe UI, sans-serif';
        popupEl.style.minWidth = '200px';
        popupEl.innerHTML = `
          <div style="font-weight:700;font-size:13px;color:#20282f;">Hidrante ${esc(h.codigo)}</div>
          <div style="font-size:11px;font-weight:700;color:${bg};margin-top:2px;">${esc(ESTADO_HIDRANTE_LABELS[h.estado])}</div>
          <div style="font-size:11px;color:#42505b;margin-top:4px;">${esc(h.ubicacion)}</div>
          ${h.referencia ? `<div style="font-size:11px;color:#697580;margin-top:2px;">Ref: ${esc(h.referencia)}</div>` : ''}
          ${h.observacion ? `<div style="font-size:11px;color:#697580;margin-top:2px;">${esc(h.observacion)}</div>` : ''}
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
            <a href="${urlGoogleMaps(h.latitud, h.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:600;text-decoration:underline;">Google Maps</a>
            <button type="button" data-edit-hidrante="1" style="font-size:11px;color:#b8242c;font-weight:700;background:none;border:none;cursor:pointer;padding:0;text-decoration:underline;">Editar hidrante</button>
          </div>
        `;
        popupEl.querySelector('[data-edit-hidrante]')?.addEventListener('click', () => {
          onEditarRef.current(h);
        });
        marker.bindPopup(popupEl).addTo(group);
      }
    }

    // 4. Emergencias (prioridad visual máxima encima de todo)
    for (const em of emergencias) {
      if (em.latitud === null || em.longitud === null) continue;
      const cerrada = em.estado === 'CERRADA';
      const bg = colorPrioridad(em.prioridad, cerrada);
      const pulse =
        !cerrada && (em.prioridad === 'CRITICA' || em.prioridad === 'ALTA')
          ? 'box-shadow:0 0 0 6px rgba(184,36,44,0.28), 0 3px 10px rgba(0,0,0,0.35);'
          : 'box-shadow:0 3px 10px rgba(0,0,0,0.35);';
      const emIcon = L.divIcon({
        className: 'bcbm-leaflet-icon',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;color:#ffffff;font-weight:800;font-size:12px;${pulse}">!</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      const actaTxt = em.numero_acta ? `Acta ${em.numero_acta}` : `Emergencia #${em.id}`;
      const unidadesTxt =
        em.salidas.length > 0
          ? em.salidas.map((s) => `${s.unidad_codigo}${s.retorno ? ' (ret.)' : ''}`).join(', ')
          : 'Sin unidades despachadas';
      L.marker([em.latitud, em.longitud], { icon: emIcon, zIndexOffset: 600 })
        .bindPopup(
          `<div style="font-family:Segoe UI,sans-serif;min-width:220px;">
            <div style="font-weight:700;font-size:13px;color:#20282f;">${esc(actaTxt)} · ${esc(em.tipo_nombre)}</div>
            <div style="font-size:11px;font-weight:700;color:${bg};margin-top:2px;">
              ${esc(ESTADO_EMERGENCIA_LABELS[em.estado])}${em.prioridad ? ` · Prioridad ${esc(PRIORIDAD_LABELS[em.prioridad])}` : ''}
            </div>
            <div style="font-size:11px;color:#42505b;margin-top:4px;">${esc(em.direccion || 'Sin dirección')}</div>
            <div style="font-size:11px;color:#697580;margin-top:3px;"><strong>Unidades:</strong> ${esc(unidadesTxt)}</div>
            <div style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;">
              <a href="${urlGoogleMaps(em.latitud, em.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Google Maps</a>
              <a href="${urlWaze(em.latitud, em.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Waze</a>
              <a href="${urlStreetView(em.latitud, em.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#9a630a;font-weight:700;text-decoration:underline;">Street View 360°</a>
            </div>
          </div>`,
        )
        .addTo(group);
    }

    // 5. Unidades BCBM con GPS en tiempo real (máxima visibilidad operativa)
    if (mostrarUnidadesGps) {
      const ahoraMs = Date.now();
      for (const u of ubicacionesUnidades) {
        const segs = segundosDesdeManagua(u.actualizado_en, ahoraMs);
        const reciente = segs <= 120;
        const bg = colorUnidadGps(u.unidad_estado, reciente);
        const halo =
          reciente && u.unidad_estado === 'EN_EMERGENCIA'
            ? 'box-shadow:0 0 0 6px rgba(184,36,44,0.32), 0 3px 10px rgba(0,0,0,0.45);'
            : reciente
              ? 'box-shadow:0 0 0 4px rgba(21,128,61,0.25), 0 3px 10px rgba(0,0,0,0.38);'
              : 'box-shadow:0 2px 6px rgba(0,0,0,0.3);opacity:0.82;';
        const uIcon = L.divIcon({
          className: 'bcbm-leaflet-icon',
          html: `<div style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:9999px;background:${bg};border:2px solid #ffffff;color:#ffffff;font-family:Segoe UI,sans-serif;font-weight:800;font-size:11px;white-space:nowrap;${halo}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17h4V5H2v12h3"/><path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg><span>${esc(u.unidad_codigo)}</span></div>`,
          iconSize: [74, 26],
          iconAnchor: [37, 13],
        });

        const velTxt = u.velocidad_kmh !== null ? `${u.velocidad_kmh} km/h` : '0 km/h';
        const precTxt = u.precision_m !== null ? `±${Math.round(u.precision_m)} m` : '—';
        const batTxt = u.bateria_pct !== null ? ` · Bat. ${u.bateria_pct}%` : '';
        const haceTxt =
          segs < 10
            ? 'Ahora mismo'
            : segs < 60
              ? `Hace ${segs} s`
              : `Hace ${Math.floor(segs / 60)} min`;

        L.marker([u.latitud, u.longitud], { icon: uIcon, zIndexOffset: 750 })
          .bindPopup(
            `<div style="font-family:Segoe UI,sans-serif;min-width:215px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-weight:800;font-size:14px;color:#20282f;">${esc(u.unidad_codigo)}</span>
                <span style="padding:1px 7px;border-radius:9999px;background:${bg};color:#fff;font-size:10px;font-weight:700;">${esc(ESTADO_UNIDAD_LABELS[u.unidad_estado])}</span>
              </div>
              <div style="font-size:11px;color:#546470;margin-top:2px;">${esc(u.unidad_tipo)}</div>
              <div style="font-size:11px;color:#20282f;margin-top:5px;">
                <strong>Velocidad:</strong> ${esc(velTxt)} · <strong>Precisión:</strong> ${esc(precTxt)}${esc(batTxt)}
              </div>
              <div style="font-size:11px;color:#697580;margin-top:3px;">
                <strong>GPS (${u.fuente === 'TRACCAR' ? 'Traccar 24/7' : 'PWA'}):</strong> ${esc(u.reportado_por_username)} · ${esc(haceTxt)} (${esc(formatearFechaHora(u.actualizado_en, '—', false))})
              </div>
              <div style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;">
                <a href="${urlGoogleMaps(u.latitud, u.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Google Maps</a>
                <a href="${urlWaze(u.latitud, u.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Waze</a>
                <a href="${urlStreetView(u.latitud, u.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#9a630a;font-weight:700;text-decoration:underline;">Street View 360°</a>
              </div>
            </div>`,
          )
          .addTo(group);
      }
    }
  }, [emergencias, hidrantes, ubicacionesUnidades, mostrarEstacion, mostrarHidrantes, mostrarHospitales, mostrarUnidadesGps]);

  return (
    <div
      ref={containerRef}
      className="h-[360px] sm:h-[460px] lg:h-[540px] w-full rounded-xl border border-[#d8dfe5] bg-[#eef2f5] z-0"
      aria-label="Mapa operativo interactivo de Managua por distritos"
    />
  );
}
