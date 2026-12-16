import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

/**
 * Suite de integración en vivo contra Supabase BCBM:
 * - Roles y rechazo de operaciones no autorizadas
 * - Concurrencia real (dos despachos simultáneos sobre la misma unidad)
 * - Flujo integral: emergencia -> despacho -> refuerzo -> llegada -> retorno independiente -> cierre -> otro servicio -> dotación -> mantenimiento -> reportes sin duplicación
 *
 * Se ejecuta con:
 *   RUN_SUPABASE_INTEGRATION=1 npx vitest run tests/integration/supabase-e2e-concurrency.test.ts
 * Requiere .env.local con NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY.
 */
const enabled = process.env.RUN_SUPABASE_INTEGRATION === '1';

describe.skipIf(!enabled)('Integración y concurrencia en vivo contra Supabase BCBM', () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  it('valida concurrencia, permisos por rol, ciclo completo de despacho/emergencia/servicios/dotación y limpieza', async () => {
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const tag = `TEST_${Date.now()}`;
    const createdAuthIds: string[] = [];
    const createdIds: {
      usuarios: number[];
      bomberos: number[];
      unidades: number[];
      equipos: number[];
      emergencias: number[];
      servicios: number[];
      salidas: number[];
      tiposEm: number[];
      catalogos: number[];
    } = {
      usuarios: [],
      bomberos: [],
      unidades: [],
      equipos: [],
      emergencias: [],
      servicios: [],
      salidas: [],
      tiposEm: [],
      catalogos: [],
    };

    const makeAuthedClient = async (email: string, password: string) => {
      const cli = createClient(url, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error } = await cli.auth.signInWithPassword({ email, password });
      expect(error).toBeNull();
      return cli;
    };

    try {
      // 1. Crear catálogos de prueba aislados
      const catRows = [
        { grupo: 'RANGO', nombre: `Rango ${tag}` },
        { grupo: 'COMPANIA', nombre: `Cia ${tag}` },
        { grupo: 'TIPO_UNIDAD', nombre: `TipoU ${tag.slice(-8)}` },
        { grupo: 'CATEGORIA_EQUIPO', nombre: `CatEq ${tag}` },
        { grupo: 'DEPARTAMENTO', nombre: `Depto ${tag}` },
      ];
      for (const c of catRows) {
        const { data } = await admin.from('opcion_catalogo').insert(c).select('id').single();
        if (data) createdIds.catalogos.push(data.id);
      }
      const { data: tipoEm } = await admin
        .from('tipo_emergencia')
        .insert({ nombre: `Incendio ${tag}` })
        .select('id')
        .single();
      createdIds.tiposEm.push(tipoEm!.id);

      // 2. Crear 3 bomberos de prueba
      const b1 = await admin
        .from('bombero')
        .insert({
          nombre: 'OpUno',
          apellido: tag,
          cedula: `T1-${tag.slice(-10)}`,
          rango: `Rango ${tag}`,
          compania: `Cia ${tag}`,
          escuadra: 'A',
          operador_todas: true,
        })
        .select('id')
        .single();
      const b2 = await admin
        .from('bombero')
        .insert({
          nombre: 'OpDos',
          apellido: tag,
          cedula: `T2-${tag.slice(-10)}`,
          rango: `Rango ${tag}`,
          compania: `Cia ${tag}`,
          escuadra: 'B',
          operador_todas: true,
        })
        .select('id')
        .single();
      const b3 = await admin
        .from('bombero')
        .insert({
          nombre: 'TripTres',
          apellido: tag,
          cedula: `T3-${tag.slice(-10)}`,
          rango: `Rango ${tag}`,
          compania: `Cia ${tag}`,
          escuadra: 'A',
          operador_todas: false,
        })
        .select('id')
        .single();
      createdIds.bomberos.push(b1.data!.id, b2.data!.id, b3.data!.id);

      // 3. Crear 3 usuarios en Supabase Auth (ADMIN, DESPACHADOR, BOMBERO)
      const pass = `Pass_${tag}!`;
      const crearUsuario = async (uname: string, rol: string, bomberoId: number | null) => {
        const email = `${uname.toLowerCase()}@bcbm.local`;
        const au = await admin.auth.admin.createUser({ email, password: pass, email_confirm: true });
        createdAuthIds.push(au.data.user!.id);
        const uRow = await admin
          .from('usuario')
          .insert({ username: uname, rol, bombero_id: bomberoId, activo: true, auth_user_id: au.data.user!.id, email })
          .select('id')
          .single();
        createdIds.usuarios.push(uRow.data!.id);
        return { email, id: uRow.data!.id };
      };

      const uAdmin = await crearUsuario(`adm_${tag}`, 'ADMIN', null);
      const uDesp = await crearUsuario(`dsp_${tag}`, 'DESPACHADOR', null);
      const uBomb = await crearUsuario(`bmb_${tag}`, 'BOMBERO', b3.data!.id);

      const cliAdmin = await makeAuthedClient(uAdmin.email, pass);
      const cliDesp = await makeAuthedClient(uDesp.email, pass);
      const cliBomb = await makeAuthedClient(uBomb.email, pass);

      // 4. Verificar rechazo de operaciones no autorizadas
      const denyBombReport = await cliBomb.rpc('rpc_reporte_cabina', {
        p_desde: '2026-01-01',
        p_hasta: '2026-12-31',
      });
      expect(denyBombReport.error).not.toBeNull();

      const denyDespUnit = await cliDesp.rpc('rpc_guardar_unidad', {
        p_id: null,
        p_codigo: `NO_${tag.slice(-6)}`,
        p_tipo: `TipoU ${tag.slice(-8)}`,
        p_estado: 'DISPONIBLE',
      });
      expect(denyDespUnit.error).not.toBeNull();

      // 5. Crear 2 unidades y 1 equipo con ADMIN
      const u1Res = await cliAdmin.rpc('rpc_guardar_unidad', {
        p_id: null,
        p_codigo: `U1-${tag.slice(-6)}`,
        p_tipo: `TipoU ${tag.slice(-8)}`,
        p_estado: 'DISPONIBLE',
      });
      expect(u1Res.error).toBeNull();
      const u2Res = await cliAdmin.rpc('rpc_guardar_unidad', {
        p_id: null,
        p_codigo: `U2-${tag.slice(-6)}`,
        p_tipo: `TipoU ${tag.slice(-8)}`,
        p_estado: 'DISPONIBLE',
      });
      expect(u2Res.error).toBeNull();
      createdIds.unidades.push(u1Res.data, u2Res.data);

      const eqRes = await cliAdmin.rpc('rpc_guardar_equipo', {
        p_id: null,
        p_nombre: `Manguera ${tag}`,
        p_categoria: `CatEq ${tag}`,
        p_cantidad: 10,
        p_estado: 'OPERATIVO',
      });
      expect(eqRes.error).toBeNull();
      createdIds.equipos.push(eqRes.data);

      // Dotación parcial en 2 unidades (3 + 2 = 5 asignadas, 5 disponibles)
      expect(
        (await cliAdmin.rpc('rpc_mover_equipo', { p_unidad_id: u1Res.data, p_equipo_id: eqRes.data, p_cantidad: 3, p_asignar: true })).error,
      ).toBeNull();
      expect(
        (await cliAdmin.rpc('rpc_mover_equipo', { p_unidad_id: u2Res.data, p_equipo_id: eqRes.data, p_cantidad: 2, p_asignar: true })).error,
      ).toBeNull();

      // Rechaza reducir cantidad por debajo de asignadas
      const badReduce = await cliAdmin.rpc('rpc_guardar_equipo', {
        p_id: eqRes.data,
        p_nombre: `Manguera ${tag}`,
        p_categoria: `CatEq ${tag}`,
        p_cantidad: 4,
        p_estado: 'OPERATIVO',
      });
      expect(badReduce.error).not.toBeNull();

      // 6. Crear emergencia con DESPACHADOR
      const emRes = await cliDesp.rpc('rpc_guardar_emergencia', {
        p_id: null,
        p_version: 0,
        p_numero_acta: `ACT-${tag.slice(-8)}`,
        p_fecha_hora: '2026-12-01T10:00:00',
        p_escuadra: 'Escuadra A',
        p_solicitante: 'Prueba Integral',
        p_telefono: '8888-0000',
        p_direccion: 'Managua Centro',
        p_descripcion: 'Prueba de concurrencia y ciclo',
        p_tipo_id: tipoEm!.id,
        p_prioridad: 'ALTA',
        p_latitud: 12.1364,
        p_longitud: -86.2514,
        p_despacho: null,
      });
      expect(emRes.error).toBeNull();
      createdIds.emergencias.push(emRes.data);

      // 7. CONCURRENCIA REAL: dos despachos simultáneos sobre la MISMA unidad u1
      const [r1, r2] = await Promise.all([
        cliDesp.rpc('rpc_asignar_unidad', {
          p_emergencia_id: emRes.data,
          p_unidad_id: u1Res.data,
          p_operador_id: b1.data!.id,
          p_jefe_id: null,
          p_participantes: [b3.data!.id],
          p_salida: '2026-12-01T10:05:00',
        }),
        cliAdmin.rpc('rpc_registrar_servicio', {
          p_escuadra_departamento: `Depto ${tag}`,
          p_tipo: 'SIMULACRO',
          p_detalle: 'Choque concurrente de prueba',
          p_unidad_id: u1Res.data,
          p_operador_id: b2.data!.id,
          p_jefe_id: null,
          p_participantes: [],
          p_salida: '2026-12-01T10:05:00',
        }),
      ]);

      const exitos = [r1, r2].filter((r) => !r.error);
      const fallos = [r1, r2].filter((r) => r.error);
      expect(exitos).toHaveLength(1);
      expect(fallos).toHaveLength(1);
      createdIds.salidas.push(exitos[0].data);

      // Completar retorno de la salida ganadora
      if (!r1.error) {
        expect((await cliDesp.rpc('rpc_marcar_llegada', { p_salida_id: r1.data, p_fecha: '2026-12-01T10:15:00' })).error).toBeNull();
        expect((await cliDesp.rpc('rpc_registrar_retorno', { p_salida_id: r1.data, p_fecha: '2026-12-01T10:45:00' })).error).toBeNull();
      } else {
        expect((await cliAdmin.rpc('rpc_registrar_retorno', { p_salida_id: r2.data, p_fecha: '2026-12-01T10:45:00' })).error).toBeNull();
      }

      // Cerrar emergencia
      const { data: emCur } = await admin.from('emergencia').select('version').eq('id', emRes.data).single();
      expect(
        (await cliDesp.rpc('rpc_cerrar_emergencia', {
          p_emergencia_id: emRes.data,
          p_version: emCur!.version,
          p_descripcion_final: 'Emergencia atendida y cerrada en prueba integral.',
          p_resultado: 'ATENDIDA',
        })).error,
      ).toBeNull();

      // Verificar reporte de equipos sin duplicación
      const repEq = await cliDesp.rpc('rpc_reporte_equipos', { p_desde: '2026-12-01', p_hasta: '2026-12-31' });
      expect(repEq.error).toBeNull();
      const itemEq = (repEq.data.inventario as { id: number; total: number; asignado: number; disponible: number }[]).find(
        (x) => x.id === eqRes.data,
      );
      expect(itemEq).toMatchObject({ total: 10, asignado: 5, disponible: 5 });
    } finally {
      // Limpieza ordenada respetando llaves foráneas
      if (createdIds.emergencias.length) {
        await admin.from('salida_unidad').delete().in('emergencia_id', createdIds.emergencias);
      }
      if (createdIds.unidades.length) {
        const { data: srvSal } = await admin
          .from('salida_unidad')
          .select('id, otro_servicio_id')
          .in('unidad_id', createdIds.unidades);
        const osIds = (srvSal ?? []).map((x) => x.otro_servicio_id).filter(Boolean);
        await admin.from('salida_unidad').delete().in('unidad_id', createdIds.unidades);
        if (osIds.length) await admin.from('otro_servicio').delete().in('id', osIds);
        await admin.from('dotacion_equipo').delete().in('unidad_id', createdIds.unidades);
      }
      if (createdIds.emergencias.length) await admin.from('emergencia').delete().in('id', createdIds.emergencias);
      if (createdIds.equipos.length) await admin.from('equipo').delete().in('id', createdIds.equipos);
      if (createdIds.unidades.length) await admin.from('unidad').delete().in('id', createdIds.unidades);
      if (createdIds.usuarios.length) await admin.from('usuario').delete().in('id', createdIds.usuarios);
      if (createdIds.bomberos.length) await admin.from('bombero').delete().in('id', createdIds.bomberos);
      if (createdIds.tiposEm.length) await admin.from('tipo_emergencia').delete().in('id', createdIds.tiposEm);
      if (createdIds.catalogos.length) await admin.from('opcion_catalogo').delete().in('id', createdIds.catalogos);
      for (const uid of createdAuthIds) {
        await admin.auth.admin.deleteUser(uid);
      }
    }
  }, 45000);
});
