'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, Scissors, Undo2, X } from 'lucide-react';
import {
  EXTREMIDAD_AMPUTADA_LABELS,
  TIPO_MARCA_LESION_META,
  type ExtremidadAmputada,
  type MarcaLesionAnatomica,
  type TipoMarcaLesion,
  type TrazoLesion,
} from '@/lib/domain/actas-oficiales';

type Herramienta = TipoMarcaLesion | 'LAPIZ';

const HERRAMIENTAS_ORDEN: TipoMarcaLesion[] = [
  'HERIDA',
  'FRACTURA',
  'QUEMADURA',
  'TRAUMA',
  'DOLOR',
  'AMPUTACION',
];

const EXTREMIDADES_ORDEN: ExtremidadAmputada[] = [
  'BRAZO_DER',
  'BRAZO_IZQ',
  'MANO_DER',
  'MANO_IZQ',
  'PIERNA_DER',
  'PIERNA_IZQ',
  'PIE_DER',
  'PIE_IZQ',
];

// Coordenadas (en viewBox 540x285) para resaltar y tachar extremidades perdidas/amputadas
const AMPUTACION_OVERLAYS: Record<
  ExtremidadAmputada,
  {
    frente: { x: number; y: number; w: number; h: number; cutY?: number };
    espalda: { x: number; y: number; w: number; h: number; cutY?: number };
  }
> = {
  // Frente (x centro = 95): Derecha anatómica = izquierda en pantalla; Izquierda anatómica = derecha en pantalla
  BRAZO_DER: {
    frente: { x: 46, y: 66, w: 22, h: 90, cutY: 74 },
    espalda: { x: 302, y: 66, w: 22, h: 90, cutY: 74 },
  },
  BRAZO_IZQ: {
    frente: { x: 122, y: 66, w: 22, h: 90, cutY: 74 },
    espalda: { x: 226, y: 66, w: 22, h: 90, cutY: 74 },
  },
  MANO_DER: {
    frente: { x: 44, y: 132, w: 20, h: 26, cutY: 134 },
    espalda: { x: 306, y: 132, w: 20, h: 26, cutY: 134 },
  },
  MANO_IZQ: {
    frente: { x: 126, y: 132, w: 20, h: 26, cutY: 134 },
    espalda: { x: 224, y: 132, w: 20, h: 26, cutY: 134 },
  },
  PIERNA_DER: {
    frente: { x: 67, y: 146, w: 26, h: 112, cutY: 152 },
    espalda: { x: 277, y: 146, w: 26, h: 112, cutY: 152 },
  },
  PIERNA_IZQ: {
    frente: { x: 97, y: 146, w: 26, h: 112, cutY: 152 },
    espalda: { x: 247, y: 146, w: 26, h: 112, cutY: 152 },
  },
  PIE_DER: {
    frente: { x: 66, y: 235, w: 25, h: 24, cutY: 237 },
    espalda: { x: 279, y: 235, w: 25, h: 24, cutY: 237 },
  },
  PIE_IZQ: {
    frente: { x: 99, y: 235, w: 25, h: 24, cutY: 237 },
    espalda: { x: 246, y: 235, w: 25, h: 24, cutY: 237 },
  },
};

function detectarZonaAnatomica(
  vx: number,
  vy: number,
): { vista: 'FRENTE' | 'ESPALDA' | 'PERFIL'; zona: string } {
  const vista: 'FRENTE' | 'ESPALDA' | 'PERFIL' =
    vx < 185 ? 'FRENTE' : vx < 365 ? 'ESPALDA' : 'PERFIL';

  if (vista === 'PERFIL') {
    if (vy < 52) return { vista, zona: 'Cabeza / Rostro (Perfil)' };
    if (vy < 68) return { vista, zona: 'Cuello (Perfil)' };
    if (vy < 116) return { vista, zona: 'Tórax / Hombro (Perfil)' };
    if (vy < 152) return { vista, zona: 'Abdomen / Cadera (Perfil)' };
    if (vy < 205) return { vista, zona: 'Muslo / Rodilla (Perfil)' };
    if (vy < 240) return { vista, zona: 'Pierna / Pantorrilla (Perfil)' };
    return { vista, zona: 'Pie / Tobillo (Perfil)' };
  }

  const centro = vista === 'FRENTE' ? 95 : 275;
  const dx = vx - centro;
  // En Frente: izquierda en pantalla = Derecha anatómica. En Espalda: izquierda = Izquierda anatómica.
  const lado =
    vista === 'FRENTE'
      ? dx < -10
        ? 'der.'
        : dx > 10
          ? 'izq.'
          : ''
      : dx < -10
        ? 'izq.'
        : dx > 10
          ? 'der.'
          : '';

  if (vy < 52) return { vista, zona: vista === 'FRENTE' ? 'Cabeza / Rostro' : 'Cabeza (Occipital)' };
  if (vy < 66) return { vista, zona: vista === 'FRENTE' ? 'Cuello' : 'Nuca / Cervical' };
  if (vy < 145 && Math.abs(dx) > 25) {
    return {
      vista,
      zona: vy > 128 ? `Mano / Muñeca ${lado}` : `Brazo / Antebrazo ${lado}`,
    };
  }
  if (vy < 110) {
    return { vista, zona: vista === 'FRENTE' ? 'Tórax / Pecho' : 'Espalda alta / Omóplatos' };
  }
  if (vy < 150) {
    return { vista, zona: vista === 'FRENTE' ? 'Abdomen / Pelvis' : 'Espalda baja / Glúteos' };
  }
  if (vy < 200) return { vista, zona: `Muslo ${lado || 'central'}`.trim() };
  if (vy < 238) return { vista, zona: `Pierna / Rodilla ${lado || ''}`.trim() };
  return { vista, zona: `Pie / Tobillo ${lado || ''}`.trim() };
}

function derivarZonasResumen(
  marcas: MarcaLesionAnatomica[],
  amputaciones: ExtremidadAmputada[],
): string[] {
  const set = new Set<string>();
  for (const amp of amputaciones) {
    set.add(`Amputación / Pérdida: ${EXTREMIDAD_AMPUTADA_LABELS[amp]}`);
  }
  for (const m of marcas) {
    const meta = TIPO_MARCA_LESION_META[m.tipo];
    set.add(`${meta.label}: ${m.zona}`);
  }
  return Array.from(set);
}

export function SiluetaLesionesPad({
  marcas,
  extremidadesPerdidas,
  trazos,
  onChange,
}: {
  marcas: MarcaLesionAnatomica[];
  extremidadesPerdidas: ExtremidadAmputada[];
  trazos: TrazoLesion[];
  onChange: (next: {
    marcas_lesion: MarcaLesionAnatomica[];
    extremidades_perdidas: ExtremidadAmputada[];
    trazos_lesion: TrazoLesion[];
    zonas_lesion: string[];
    diagrama_lesiones_png: string | null;
  }) => void;
}) {
  const [herramienta, setHerramienta] = useState<Herramienta>('HERIDA');
  const [trazoActivo, setTrazoActivo] = useState<[number, number][] | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const renderizarPngDesdeSvg = useCallback((): Promise<string | null> => {
    return new Promise((resolve) => {
      const svg = svgRef.current;
      if (!svg || typeof window === 'undefined') {
        resolve(null);
        return;
      }
      try {
        const clone = svg.cloneNode(true) as SVGSVGElement;
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', '600');
        clone.setAttribute('height', '316');
        const svgStr = new XMLSerializer().serializeToString(clone);
        const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 600;
            canvas.height = 316;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              resolve(canvas.toDataURL('image/png'));
            } else {
              resolve(null);
            }
          } catch {
            resolve(null);
          } finally {
            URL.revokeObjectURL(url);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(null);
        };
        img.src = url;
      } catch {
        resolve(null);
      }
    });
  }, []);

  // Re-generar snapshot PNG para PDF cada vez que cambian marcas, amputaciones o trazos
  const lastSnapKey = useRef<string>('');
  useEffect(() => {
    const key = JSON.stringify({ marcas, extremidadesPerdidas, trazos });
    if (key === lastSnapKey.current) return;
    lastSnapKey.current = key;

    const hayAlgo =
      marcas.length > 0 || extremidadesPerdidas.length > 0 || trazos.length > 0;
    const t = window.setTimeout(async () => {
      const png = hayAlgo ? await renderizarPngDesdeSvg() : null;
      onChangeRef.current({
        marcas_lesion: marcas,
        extremidades_perdidas: extremidadesPerdidas,
        trazos_lesion: trazos,
        zonas_lesion: derivarZonasResumen(marcas, extremidadesPerdidas),
        diagrama_lesiones_png: png,
      });
    }, 80);
    return () => window.clearTimeout(t);
  }, [marcas, extremidadesPerdidas, trazos, renderizarPngDesdeSvg]);

  function emitirInmediato(
    nMarcas: MarcaLesionAnatomica[],
    nAmps: ExtremidadAmputada[],
    nTrazos: TrazoLesion[],
  ) {
    onChange({
      marcas_lesion: nMarcas,
      extremidades_perdidas: nAmps,
      trazos_lesion: nTrazos,
      zonas_lesion: derivarZonasResumen(nMarcas, nAmps),
      diagrama_lesiones_png: null,
    });
  }

  function svgCoords(e: React.PointerEvent<SVGSVGElement>): [number, number] {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 540;
    const y = ((e.clientY - rect.top) / rect.height) * 285;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    // Evitar agregar marca si tocó un botón de eliminar marca
    if ((e.target as HTMLElement).dataset?.marcaId) return;

    const [vx, vy] = svgCoords(e);
    if (herramienta === 'LAPIZ') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setTrazoActivo([[vx, vy]]);
      return;
    }

    const { vista, zona } = detectarZonaAnatomica(vx, vy);
    const nueva: MarcaLesionAnatomica = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      vista,
      x: Number(((vx / 540) * 100).toFixed(2)),
      y: Number(((vy / 285) * 100).toFixed(2)),
      tipo: herramienta,
      zona,
    };
    emitirInmediato([...marcas, nueva], extremidadesPerdidas, trazos);
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!trazoActivo) return;
    const [vx, vy] = svgCoords(e);
    setTrazoActivo((prev) => (prev ? [...prev, [vx, vy]] : null));
  }

  function handlePointerUp() {
    if (!trazoActivo) return;
    if (trazoActivo.length >= 2) {
      emitirInmediato(marcas, extremidadesPerdidas, [
        ...trazos,
        { color: '#dc2626', puntos: trazoActivo },
      ]);
    }
    setTrazoActivo(null);
  }

  function toggleExtremidad(ext: ExtremidadAmputada) {
    const next = extremidadesPerdidas.includes(ext)
      ? extremidadesPerdidas.filter((x) => x !== ext)
      : [...extremidadesPerdidas, ext];
    emitirInmediato(marcas, next, trazos);
  }

  function quitarMarca(id: string) {
    emitirInmediato(
      marcas.filter((m) => m.id !== id),
      extremidadesPerdidas,
      trazos,
    );
  }

  function deshacer() {
    if (herramienta === 'LAPIZ' && trazos.length > 0) {
      emitirInmediato(marcas, extremidadesPerdidas, trazos.slice(0, -1));
    } else if (marcas.length > 0) {
      emitirInmediato(marcas.slice(0, -1), extremidadesPerdidas, trazos);
    } else if (trazos.length > 0) {
      emitirInmediato(marcas, extremidadesPerdidas, trazos.slice(0, -1));
    } else if (extremidadesPerdidas.length > 0) {
      emitirInmediato(marcas, extremidadesPerdidas.slice(0, -1), trazos);
    }
  }

  function limpiarTodo() {
    emitirInmediato([], [], []);
  }

  const hayAnotaciones =
    marcas.length > 0 || extremidadesPerdidas.length > 0 || trazos.length > 0;

  return (
    <div className="rounded-xl border border-[#d8dfe5] bg-[#fafbfc] p-3 space-y-2.5">
      {/* Barra de herramientas clínicas */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {HERRAMIENTAS_ORDEN.map((code) => {
            const meta = TIPO_MARCA_LESION_META[code];
            const active = herramienta === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setHerramienta(code)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-all ${
                  active
                    ? 'border-[#20282f] bg-[#20282f] text-white shadow-xs'
                    : 'border-[#d8dfe5] bg-white text-[#34414c] hover:bg-[#edf1f5]'
                }`}
              >
                <span
                  style={{ backgroundColor: meta.color }}
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-black text-white"
                >
                  {meta.codigo}
                </span>
                <span>{meta.label.split(' / ')[0]}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setHerramienta('LAPIZ')}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-all ${
              herramienta === 'LAPIZ'
                ? 'border-[#b8242c] bg-[#b8242c] text-white shadow-xs'
                : 'border-[#d8dfe5] bg-white text-[#34414c] hover:bg-[#edf1f5]'
            }`}
            title="Dibujar libremente con el dedo sobre la silueta"
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>Trazo libre</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!hayAnotaciones}
            onClick={deshacer}
            className="inline-flex items-center gap-1 rounded-lg border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#42505b] hover:bg-[#edf1f5] disabled:opacity-40"
            title="Deshacer última marca"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!hayAnotaciones}
            onClick={limpiarTodo}
            className="inline-flex items-center gap-1 rounded-lg border border-[#f2c6c9] bg-white px-2 py-1 text-[11px] font-semibold text-[#b8242c] hover:bg-[#fdf2f3] disabled:opacity-40"
            title="Limpiar silueta"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Limpiar</span>
          </button>
        </div>
      </div>

      {/* Lienzo interactivo con las 3 siluetas anatómicas (Frente · Espalda · Perfil) */}
      <div className="rounded-lg border border-[#dce3ea] bg-white p-1.5">
        <svg
          ref={svgRef}
          viewBox="0 0 540 285"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`block w-full select-none touch-none ${
            herramienta === 'LAPIZ' ? 'cursor-crosshair' : 'cursor-pointer'
          }`}
          role="img"
          aria-label="Silueta anatómica de Frente, Espalda y Perfil para marcar lesiones y pérdida de extremidades"
        >
          <defs>
            <pattern
              id="bcbm-amp-hatch"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line x1="0" y1="0" x2="0" y2="6" stroke="#b8242c" strokeWidth="2" />
            </pattern>
          </defs>

          {/* Fondo blanco limpio + separadores suaves */}
          <rect x="0" y="0" width="540" height="285" fill="#ffffff" />
          <line x1="185" y1="12" x2="185" y2="270" stroke="#edf1f5" strokeWidth="1" strokeDasharray="4 4" />
          <line x1="365" y1="12" x2="365" y2="270" stroke="#edf1f5" strokeWidth="1" strokeDasharray="4 4" />

          {/* ==================== 1. SILUETA FRENTE (ANTERIOR) ==================== */}
          <g stroke="#2c3742" strokeWidth="1.6" fill="#f7f9fb" strokeLinejoin="round" strokeLinecap="round">
            {/* Cabeza y cuello */}
            <ellipse cx="95" cy="30" rx="12.5" ry="16" />
            <path d="M88,45 L88,58 L102,58 L102,45" fill="#f7f9fb" />
            {/* Torso + brazos + manos + piernas + pies */}
            <path
              d="
                M88,56 L72,62 C64,65 60,72 58,84 L52,118 L48,136 C46,143 47,151 51,153 C54,154 57,149 58,143 L60,136 L67,104 L70,88
                L71,126 L69,144 L68,188 L71,238 L66,251 C65,255 71,257 77,256 C82,255 83,251 82,245 L83,234 L88,188 L93,154 L95,152 L97,154
                L102,188 L107,234 L108,245 C107,251 108,255 113,256 C119,257 125,255 124,251 L119,238 L122,188 L121,144 L119,126
                L120,88 L123,104 L130,136 L132,143 C133,149 136,154 139,153 C143,151 144,143 142,136 L138,118 L132,84 C130,72 126,65 118,62 L102,56 Z
              "
            />
            {/* Líneas anatómicas sutiles de tórax, abdomen y rodillas */}
            <path d="M77,80 Q86,86 95,82 Q104,86 113,80" fill="none" stroke="#94a3b8" strokeWidth="0.9" />
            <line x1="95" y1="84" x2="95" y2="128" stroke="#cbd5e1" strokeWidth="0.8" />
            <circle cx="95" cy="126" r="1.4" fill="#94a3b8" stroke="none" />
            <path d="M74,193 Q80,196 86,193 M104,193 Q110,196 116,193" fill="none" stroke="#94a3b8" strokeWidth="0.9" />
          </g>
          {/* Indicadores anatómicos D / I en Frente */}
          <text x="42" y="54" fontSize="9" fontWeight="700" fill="#64748b" fontFamily="sans-serif">D</text>
          <text x="142" y="54" fontSize="9" fontWeight="700" fill="#64748b" fontFamily="sans-serif">I</text>
          <text x="95" y="276" textAnchor="middle" fontSize="10" fontWeight="800" fill="#475569" fontFamily="sans-serif">
            FRENTE
          </text>

          {/* ==================== 2. SILUETA ESPALDA (POSTERIOR) ==================== */}
          <g stroke="#2c3742" strokeWidth="1.6" fill="#f7f9fb" strokeLinejoin="round" strokeLinecap="round">
            <ellipse cx="275" cy="30" rx="12.5" ry="16" />
            <path d="M268,45 L268,58 L282,58 L282,45" fill="#f7f9fb" />
            <path
              d="
                M268,56 L252,62 C244,65 240,72 238,84 L232,118 L228,136 C226,143 227,151 231,153 C234,154 237,149 238,143 L240,136 L247,104 L250,88
                L251,126 L249,144 L248,188 L251,238 L247,251 C246,255 251,257 257,256 C262,255 263,251 262,245 L263,234 L268,188 L273,154 L275,152 L277,154
                L282,188 L287,234 L288,245 C287,251 288,255 293,256 C299,257 304,255 303,251 L299,238 L302,188 L301,144 L299,126
                L300,88 L303,104 L310,136 L312,143 C313,149 316,154 319,153 C323,151 324,143 322,136 L318,118 L312,84 C310,72 306,65 298,62 L282,56 Z
              "
            />
            {/* Columna, omóplatos y glúteos */}
            <line x1="275" y1="56" x2="275" y2="142" stroke="#94a3b8" strokeWidth="1" />
            <path d="M259,74 Q266,92 271,94 M291,74 Q284,92 279,94" fill="none" stroke="#94a3b8" strokeWidth="0.9" />
            <path d="M252,148 Q263,154 275,148 Q287,154 298,148" fill="none" stroke="#94a3b8" strokeWidth="0.9" />
            <path d="M254,193 L266,193 M284,193 L296,193" fill="none" stroke="#cbd5e1" strokeWidth="0.9" />
          </g>
          {/* Indicadores anatómicos I / D en Espalda */}
          <text x="222" y="54" fontSize="9" fontWeight="700" fill="#64748b" fontFamily="sans-serif">I</text>
          <text x="322" y="54" fontSize="9" fontWeight="700" fill="#64748b" fontFamily="sans-serif">D</text>
          <text x="275" y="276" textAnchor="middle" fontSize="10" fontWeight="800" fill="#475569" fontFamily="sans-serif">
            ESPALDA
          </text>

          {/* ==================== 3. SILUETA PERFIL (LATERAL) ==================== */}
          <g stroke="#2c3742" strokeWidth="1.6" fill="#f7f9fb" strokeLinejoin="round" strokeLinecap="round">
            {/* Cabeza perfil mirando a la izquierda */}
            <path
              d="
                M448,14 C461,14 467,24 466,36 C465,43 460,48 459,54
                L463,62 C470,74 470,96 465,116 C462,126 466,136 468,146 C470,158 465,172 462,188 L462,238 L464,251
                C464,255 456,256 444,256 L428,256 C424,256 424,251 430,248 L442,242 L442,190 L438,150
                C436,136 436,118 438,104 C434,90 434,74 440,62 L442,50
                C438,48 436,44 436,40 L433,38 L436,33 C436,22 440,14 448,14 Z
              "
            />
            {/* Brazo en perfil */}
            <path
              d="M452,72 C457,76 458,94 454,114 L449,138 C448,145 444,151 441,149 C439,147 440,140 442,132 L446,108 C447,94 446,78 452,72 Z"
              fill="#eef2f6"
            />
          </g>
          <text x="450" y="276" textAnchor="middle" fontSize="10" fontWeight="800" fill="#475569" fontFamily="sans-serif">
            PERFIL
          </text>

          {/* ==================== OVERLAYS DE EXTREMIDADES AMPUTADAS / PERDIDAS ==================== */}
          {extremidadesPerdidas.map((ext) => {
            const ov = AMPUTACION_OVERLAYS[ext];
            return (
              <g key={ext}>
                {[ov.frente, ov.espalda].map((box, idx) => (
                  <g key={idx}>
                    <rect
                      x={box.x}
                      y={box.y}
                      width={box.w}
                      height={box.h}
                      rx="4"
                      fill="url(#bcbm-amp-hatch)"
                      fillOpacity="0.45"
                      stroke="#b8242c"
                      strokeWidth="1.5"
                    />
                    <line
                      x1={box.x + 2}
                      y1={box.y + 2}
                      x2={box.x + box.w - 2}
                      y2={box.y + box.h - 2}
                      stroke="#111827"
                      strokeWidth="2.2"
                    />
                    <line
                      x1={box.x + box.w - 2}
                      y1={box.y + 2}
                      x2={box.x + 2}
                      y2={box.y + box.h - 2}
                      stroke="#111827"
                      strokeWidth="2.2"
                    />
                    {box.cutY && (
                      <line
                        x1={box.x - 4}
                        y1={box.cutY}
                        x2={box.x + box.w + 4}
                        y2={box.cutY}
                        stroke="#dc2626"
                        strokeWidth="2.4"
                        strokeDasharray="4 2"
                      />
                    )}
                  </g>
                ))}
              </g>
            );
          })}

          {/* ==================== TRAZOS LIBRES ==================== */}
          {trazos.map((t, idx) => (
            <polyline
              key={idx}
              fill="none"
              stroke={t.color}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.85"
              points={t.puntos.map((p) => `${p[0]},${p[1]}`).join(' ')}
            />
          ))}
          {trazoActivo && trazoActivo.length >= 2 && (
            <polyline
              fill="none"
              stroke="#dc2626"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.85"
              points={trazoActivo.map((p) => `${p[0]},${p[1]}`).join(' ')}
            />
          )}

          {/* ==================== MARCAS CLÍNICAS COLOCADAS ==================== */}
          {marcas.map((m) => {
            const cx = (m.x / 100) * 540;
            const cy = (m.y / 100) * 285;
            const meta = TIPO_MARCA_LESION_META[m.tipo];
            return (
              <g
                key={m.id}
                onClick={(e) => {
                  e.stopPropagation();
                  quitarMarca(m.id);
                }}
                style={{ cursor: 'pointer' }}
              >
                <title>{`${meta.label} · ${m.zona} (clic para quitar)`}</title>
                <circle
                  data-marca-id={m.id}
                  cx={cx}
                  cy={cy}
                  r="8.5"
                  fill={meta.color}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  data-marca-id={m.id}
                  x={cx}
                  y={cy + 3.2}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="900"
                  fill="#ffffff"
                  fontFamily="sans-serif"
                >
                  {meta.codigo}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selector rápido de pérdida / amputación de extremidades */}
      <div className="rounded-lg border border-[#f2c6c9] bg-[#fff7f7] p-2.5 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#9b1c24]">
          <Scissors className="h-3.5 w-3.5" />
          <span>Pérdida / Amputación de extremidad (marca y tacha la extremidad en la silueta)</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {EXTREMIDADES_ORDEN.map((ext) => {
            const active = extremidadesPerdidas.includes(ext);
            return (
              <button
                key={ext}
                type="button"
                onClick={() => toggleExtremidad(ext)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                  active
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#e6c5c8] bg-white text-[#543236] hover:bg-[#fde8ea]'
                }`}
              >
                {active && <span className="text-[#fca5a5]">✕</span>}
                <span>{EXTREMIDAD_AMPUTADA_LABELS[ext]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Resumen interactivo de marcas colocadas */}
      {marcas.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {marcas.map((m) => {
            const meta = TIPO_MARCA_LESION_META[m.tipo];
            return (
              <span
                key={m.id}
                style={{ backgroundColor: meta.bg, color: meta.color }}
                className="inline-flex items-center gap-1 rounded-full border border-black/10 px-2 py-0.5 text-[11px] font-bold"
              >
                <span>{meta.codigo}</span>
                <span>· {m.zona}</span>
                <button
                  type="button"
                  onClick={() => quitarMarca(m.id)}
                  aria-label={`Quitar marca ${m.zona}`}
                  className="ml-0.5 rounded-full p-0.5 hover:bg-black/10"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <p className="text-[10px] text-[#697580]">
        Toca cualquier punto de las siluetas para marcar <strong>Herida (H)</strong>,{' '}
        <strong>Fractura (F)</strong>, <strong>Quemadura (Q)</strong>, <strong>Trauma (T)</strong>,{' '}
        <strong>Dolor (D)</strong> o <strong>Amputación (X)</strong>. Toca una marca para quitarla.
        Se estampa automáticamente en el PDF oficial.
      </p>
    </div>
  );
}
