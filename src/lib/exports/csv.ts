import { formatearPorcentaje } from '@/lib/domain/datetime';
import type { ReporteCabinaFila } from '@/lib/domain/types';

function escaparCsv(valor: string): string {
  const limpio = valor.trimStart();
  const seguro = limpio.length > 0 && '=+-@'.includes(limpio[0]) ? `'${valor}` : valor;
  return `"${seguro.replace(/"/g, '""')}"`;
}

export function generarCsvCabina(filas: ReporteCabinaFila[], desde: string, hasta: string): string {
  const periodo = `${desde} a ${hasta}`;
  const lineas = ['\uFEFFPeríodo;Reporte;Grupo;Tipo;Cantidad;Total del grupo;Porcentaje'];
  for (const f of filas) {
    lineas.push(
      [
        escaparCsv(periodo),
        escaparCsv(f.seccion),
        escaparCsv(f.grupo),
        escaparCsv(f.tipo),
        String(f.cantidad),
        String(f.total),
        escaparCsv(formatearPorcentaje(f.porcentaje)),
      ].join(';'),
    );
  }
  return lineas.join('\r\n');
}
