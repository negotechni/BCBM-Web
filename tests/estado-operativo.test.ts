import { describe, expect, it } from 'vitest';
import {
  detectarPerfilOperativoEmergencia,
  ESTADO_OPERATIVO_META,
  ESTADOS_OPERATIVOS_POR_GRUPO,
} from '@/lib/domain/constants';

describe('Estado operativo por radio de emergencias', () => {
  it('detecta automáticamente perfil INCENDIO para tipos o unidades de fuego', () => {
    expect(
      detectarPerfilOperativoEmergencia({ tipoNombre: 'Incendio estructural' }),
    ).toBe('INCENDIO');
    expect(
      detectarPerfilOperativoEmergencia({ actaFormato: 'INCENDIOS' }),
    ).toBe('INCENDIO');
    expect(
      detectarPerfilOperativoEmergencia({ tipoNombre: 'Otro', unidades: ['M-43'] }),
    ).toBe('INCENDIO');
  });

  it('detecta automáticamente perfil AMBULANCIA para M-18, M-19, M-20 o atención prehospitalaria', () => {
    expect(
      detectarPerfilOperativoEmergencia({ tipoNombre: 'Atención prehospitalaria' }),
    ).toBe('AMBULANCIA');
    expect(
      detectarPerfilOperativoEmergencia({ actaFormato: 'AMBULANCIA_M20' }),
    ).toBe('AMBULANCIA');
    expect(
      detectarPerfilOperativoEmergencia({ tipoNombre: 'Emergencia', unidades: ['M-19'] }),
    ).toBe('AMBULANCIA');
  });

  it('usa GENERAL como respaldo y todos los grupos referencian códigos válidos', () => {
    expect(detectarPerfilOperativoEmergencia({ tipoNombre: 'Árbol caído' })).toBe('GENERAL');
    for (const codes of Object.values(ESTADOS_OPERATIVOS_POR_GRUPO)) {
      for (const code of codes) {
        expect(ESTADO_OPERATIVO_META[code]).toBeDefined();
        expect(ESTADO_OPERATIVO_META[code].label.length).toBeGreaterThan(2);
      }
    }
  });
});
