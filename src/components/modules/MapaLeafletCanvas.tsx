'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import {
  BCBM_ESTACION_CENTRAL,
  ESTADO_EMERGENCIA_LABELS,
  ESTADO_HIDRANTE_LABELS,
  PRIORIDAD_LABELS,
} from '@/lib/domain/constants';
import { urlGoogleMaps, urlWaze } from '@/lib/domain/cabina-helpers';
import type {
  EstadoEmergenciaDb,
  HidranteRow,
  PrioridadEmergencia,
  SalidaView,
} from '@/lib/domain/types';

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

function colorHidrante(estado: HidranteRow['estado']): string {
  if (estado === 'OPERATIVO') return '#15803d';
  if (estado === 'BAJA_PRESION') return '#ca8a04';
  return '#b8242c';
}

export default function MapaLeafletCanvas({
  emergencias,
  hidrantes,
  mostrarHidrantes,
  mostrarEstacion,
  modoMarcarHidrante,
  focusCoord,
  onMapClick,
  onEditarHidrante,
}: {
  emergencias: MapaEmergenciaItem[];
  hidrantes: HidranteRow[];
  mostrarHidrantes: boolean;
  mostrarEstacion: boolean;
  modoMarcarHidrante: boolean;
  focusCoord: { lat: number; lon: number; key: number } | null;
  onMapClick: (lat: number, lon: number) => void;
  onEditarHidrante: (h: HidranteRow) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const onEditarRef = useRef(onEditarHidrante);
  const modoRef = useRef(modoMarcarHidrante);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    onEditarRef.current = onEditarHidrante;
  }, [onEditarHidrante]);

  useEffect(() => {
    modoRef.current = modoMarcarHidrante;
    const container = containerRef.current;
    if (container) {
      container.style.cursor = modoMarcarHidrante ? 'crosshair' : '';
    }
  }, [modoMarcarHidrante]);

  // Inicializar mapa una sola vez
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [BCBM_ESTACION_CENTRAL.latitud, BCBM_ESTACION_CENTRAL.longitud],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (modoRef.current) {
        onMapClickRef.current(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6)),
        );
      }
    });

    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Enfocar coordenada seleccionada desde la lista lateral
  useEffect(() => {
    if (!focusCoord || !mapRef.current) return;
    mapRef.current.flyTo([focusCoord.lat, focusCoord.lon], 16, { duration: 0.65 });
  }, [focusCoord]);

  // Renderizar marcadores de emergencias, hidrantes y estación central
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (mostrarEstacion) {
      const estIcon = L.divIcon({
        className: 'bcbm-leaflet-icon',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:10px;background:#651a21;border:2px solid #e3b447;color:#fff;font-weight:800;font-size:11px;box-shadow:0 3px 10px rgba(0,0,0,0.35);">BCBM</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      L.marker([BCBM_ESTACION_CENTRAL.latitud, BCBM_ESTACION_CENTRAL.longitud], { icon: estIcon })
        .bindPopup(
          `<div style="font-family:Segoe UI,sans-serif;min-width:180px;">
            <div style="font-weight:700;color:#651a21;font-size:13px;">${esc(BCBM_ESTACION_CENTRAL.nombre)}</div>
            <div style="font-size:11px;color:#546470;margin-top:2px;">Punto de referencia central · Managua</div>
          </div>`,
        )
        .addTo(group);
    }

    if (mostrarHidrantes) {
      for (const h of hidrantes) {
        const bg = colorHidrante(h.estado);
        const hIcon = L.divIcon({
          className: 'bcbm-leaflet-icon',
          html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:${bg};border:2px solid #ffffff;color:#ffffff;font-weight:800;font-size:10px;box-shadow:0 2px 6px rgba(0,0,0,0.3);">H</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        const marker = L.marker([h.latitud, h.longitud], { icon: hIcon });
        const popupEl = document.createElement('div');
        popupEl.style.fontFamily = 'Segoe UI, sans-serif';
        popupEl.style.minWidth = '200px';
        popupEl.innerHTML = `
          <div style="font-weight:700;font-size:13px;color:#20282f;">Hidrante ${esc(h.codigo)}</div>
          <div style="font-size:11px;font-weight:700;color:${bg};margin-top:2px;">${esc(ESTADO_HIDRANTE_LABELS[h.estado])}</div>
          <div style="font-size:11px;color:#42505b;margin-top:4px;">${esc(h.ubicacion)}</div>
          ${h.referencia ? `<div style="font-size:11px;color:#697580;margin-top:2px;">Ref: ${esc(h.referencia)}</div>` : ''}
          ${h.observacion ? `<div style="font-size:11px;color:#697580;margin-top:2px;">${esc(h.observacion)}</div>` : ''}
          <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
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

    for (const em of emergencias) {
      if (em.latitud === null || em.longitud === null) continue;
      const cerrada = em.estado === 'CERRADA';
      const bg = colorPrioridad(em.prioridad, cerrada);
      const pulse = !cerrada && (em.prioridad === 'CRITICA' || em.prioridad === 'ALTA')
        ? 'box-shadow:0 0 0 6px rgba(184,36,44,0.28), 0 3px 10px rgba(0,0,0,0.35);'
        : 'box-shadow:0 3px 10px rgba(0,0,0,0.35);';
      const emIcon = L.divIcon({
        className: 'bcbm-leaflet-icon',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;color:#ffffff;font-weight:800;font-size:11px;${pulse}">!</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      const actaTxt = em.numero_acta ? `Acta ${em.numero_acta}` : `Emergencia #${em.id}`;
      const unidadesTxt =
        em.salidas.length > 0
          ? em.salidas.map((s) => `${s.unidad_codigo}${s.retorno ? ' (ret.)' : ''}`).join(', ')
          : 'Sin unidades despachadas';
      L.marker([em.latitud, em.longitud], { icon: emIcon })
        .bindPopup(
          `<div style="font-family:Segoe UI,sans-serif;min-width:220px;">
            <div style="font-weight:700;font-size:13px;color:#20282f;">${esc(actaTxt)} · ${esc(em.tipo_nombre)}</div>
            <div style="font-size:11px;font-weight:700;color:${bg};margin-top:2px;">
              ${esc(ESTADO_EMERGENCIA_LABELS[em.estado])}${em.prioridad ? ` · Prioridad ${esc(PRIORIDAD_LABELS[em.prioridad])}` : ''}
            </div>
            <div style="font-size:11px;color:#42505b;margin-top:4px;">${esc(em.direccion || 'Sin dirección')}</div>
            <div style="font-size:11px;color:#697580;margin-top:3px;"><strong>Unidades:</strong> ${esc(unidadesTxt)}</div>
            <div style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;">
              <a href="${urlGoogleMaps(em.latitud, em.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Abrir Google Maps</a>
              <a href="${urlWaze(em.latitud, em.longitud)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f4d7a;font-weight:700;text-decoration:underline;">Abrir Waze</a>
            </div>
          </div>`,
        )
        .addTo(group);
    }
  }, [emergencias, hidrantes, mostrarEstacion, mostrarHidrantes]);

  return (
    <div
      ref={containerRef}
      className="h-[520px] w-full rounded-xl border border-[#d8dfe5] bg-[#eef2f5] z-0"
      aria-label="Mapa operativo interactivo de Managua"
    />
  );
}
