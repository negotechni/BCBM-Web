-- ==============================================================================
-- BCBM Systems Web — Migración 001: Esquema base completo (equivalente a
-- schema.sql + migraciones 001..009 del sistema de escritorio + enlace a
-- Supabase Auth).
-- Idempotente y no destructiva: protege datos existentes en el proyecto BCBM.
-- ==============================================================================

-- 1. PERSONAL (bombero)
CREATE TABLE IF NOT EXISTS public.bombero (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    apellido VARCHAR(100) NOT NULL,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    rango VARCHAR(40) NOT NULL,
    telefono VARCHAR(20),
    fecha_ingreso DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Managua')::date),
    estado VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
        CHECK (estado IN ('DISPONIBLE', 'EN_EMERGENCIA', 'EN_SERVICIO', 'DE_BAJA')),
    compania VARCHAR(80),
    escuadra VARCHAR(1) CHECK (escuadra IS NULL OR escuadra IN ('A', 'B')),
    operador_todas BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT ck_bombero_escuadra_compania CHECK (escuadra IS NULL OR compania IS NOT NULL)
);

-- 2. USUARIOS (usuario + enlace Supabase Auth)
CREATE TABLE IF NOT EXISTS public.usuario (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(100),
    rol VARCHAR(20) NOT NULL CHECK (rol IN ('ADMIN', 'DESPACHADOR', 'BOMBERO')),
    bombero_id INT UNIQUE REFERENCES public.bombero(id),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    email VARCHAR(120) UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_usuario_bombero_rol CHECK (rol <> 'BOMBERO' OR bombero_id IS NOT NULL)
);

ALTER TABLE public.usuario ADD COLUMN IF NOT EXISTS auth_user_id UUID;
ALTER TABLE public.usuario ADD COLUMN IF NOT EXISTS email VARCHAR(120);
ALTER TABLE public.usuario ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.usuario ALTER COLUMN password_hash DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_auth_user_id
    ON public.usuario(auth_user_id) WHERE auth_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_email_lower
    ON public.usuario(lower(email)) WHERE email IS NOT NULL;

-- 3. TIPOS DE EMERGENCIA (tipo_emergencia)
CREATE TABLE IF NOT EXISTS public.tipo_emergencia (
    id SERIAL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    nombre VARCHAR(60) NOT NULL UNIQUE CHECK (length(btrim(nombre)) > 0)
);

-- 4. EMERGENCIAS Y ACTAS (emergencia)
CREATE TABLE IF NOT EXISTS public.emergencia (
    id SERIAL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    tipo_id INT REFERENCES public.tipo_emergencia(id),
    direccion VARCHAR(200),
    descripcion TEXT,
    prioridad VARCHAR(10) CHECK (prioridad IS NULL OR prioridad IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
    estado VARCHAR(20) NOT NULL DEFAULT 'REPORTADA'
        CHECK (estado IN ('REPORTADA', 'EN_CURSO', 'CERRADA')),
    fecha_hora TIMESTAMP NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Managua')::timestamp),
    fecha_cierre TIMESTAMP,
    registrado_por INT NOT NULL REFERENCES public.usuario(id),
    numero_acta VARCHAR(30),
    escuadra VARCHAR(100),
    solicitante VARCHAR(120),
    telefono VARCHAR(30),
    descripcion_final TEXT,
    resultado VARCHAR(24) CHECK (resultado IS NULL OR resultado IN ('ATENDIDA', 'FALSA_ALARMA', 'NO_ATENDIDA')),
    latitud DOUBLE PRECISION,
    longitud DOUBLE PRECISION,
    CONSTRAINT ck_emergencia_fecha_cierre CHECK (fecha_cierre IS NULL OR fecha_cierre >= fecha_hora),
    CONSTRAINT ck_emergencia_cerrada_fecha CHECK (estado <> 'CERRADA' OR fecha_cierre IS NOT NULL),
    CONSTRAINT ck_emergencia_coordenadas CHECK (
        (latitud IS NULL AND longitud IS NULL) OR
        (latitud IS NOT NULL AND longitud IS NOT NULL AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS emergencia_numero_acta_idx
    ON public.emergencia (lower(numero_acta));
CREATE INDEX IF NOT EXISTS idx_emergencia_estado ON public.emergencia(estado);
CREATE INDEX IF NOT EXISTS idx_emergencia_fecha ON public.emergencia(fecha_hora);

-- 5. UNIDADES / FLOTA (unidad)
CREATE TABLE IF NOT EXISTS public.unidad (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(20) NOT NULL UNIQUE,
    tipo VARCHAR(30) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
        CHECK (estado IN ('DISPONIBLE', 'EN_EMERGENCIA', 'EN_SERVICIO', 'MANTENIMIENTO'))
);

-- 6. ASIGNACIONES LEGADAS (asignacion — solo lectura histórica / bloqueo de cierre)
CREATE TABLE IF NOT EXISTS public.asignacion (
    id SERIAL PRIMARY KEY,
    emergencia_id INT NOT NULL REFERENCES public.emergencia(id) ON DELETE CASCADE,
    unidad_id INT NOT NULL REFERENCES public.unidad(id),
    bombero_id INT NOT NULL REFERENCES public.bombero(id),
    fecha_asignacion TIMESTAMP NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Managua')::timestamp),
    UNIQUE (emergencia_id, bombero_id)
);

CREATE INDEX IF NOT EXISTS idx_asignacion_emergencia ON public.asignacion(emergencia_id);
CREATE INDEX IF NOT EXISTS idx_asignacion_bombero ON public.asignacion(bombero_id);

-- 7. INVENTARIO DE EQUIPOS (equipo)
CREATE TABLE IF NOT EXISTS public.equipo (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    categoria VARCHAR(40) NOT NULL,
    cantidad INT NOT NULL DEFAULT 1 CHECK (cantidad >= 0),
    estado VARCHAR(20) NOT NULL DEFAULT 'OPERATIVO'
        CHECK (estado IN ('OPERATIVO', 'EN_REPARACION', 'BAJA')),
    ultimo_mantenimiento DATE,
    unidad_id INT REFERENCES public.unidad(id)
);

-- 8. DOTACIÓN PARCIAL POR UNIDAD (dotacion_equipo)
CREATE TABLE IF NOT EXISTS public.dotacion_equipo (
    id SERIAL PRIMARY KEY,
    equipo_id INT NOT NULL REFERENCES public.equipo(id) ON DELETE CASCADE,
    unidad_id INT NOT NULL REFERENCES public.unidad(id),
    cantidad INT NOT NULL CHECK (cantidad > 0),
    CONSTRAINT uq_dotacion_equipo_unidad UNIQUE (equipo_id, unidad_id)
);

CREATE INDEX IF NOT EXISTS idx_dotacion_equipo_unidad ON public.dotacion_equipo(unidad_id);

-- 9. HISTORIAL DE MANTENIMIENTO (mantenimiento_equipo)
CREATE TABLE IF NOT EXISTS public.mantenimiento_equipo (
    id SERIAL PRIMARY KEY,
    equipo_id INT NOT NULL REFERENCES public.equipo(id),
    fecha DATE NOT NULL,
    descripcion TEXT NOT NULL CHECK (length(btrim(descripcion)) > 0),
    proxima_fecha DATE,
    registrado_por INT NOT NULL REFERENCES public.usuario(id),
    CONSTRAINT ck_mantenimiento_proxima CHECK (proxima_fecha IS NULL OR proxima_fecha >= fecha)
);

CREATE INDEX IF NOT EXISTS idx_mantenimiento_equipo_fecha
    ON public.mantenimiento_equipo(equipo_id, fecha DESC);

-- 10. OTROS SERVICIOS (otro_servicio)
CREATE TABLE IF NOT EXISTS public.otro_servicio (
    id SERIAL PRIMARY KEY,
    escuadra_departamento VARCHAR(100) NOT NULL CHECK (length(btrim(escuadra_departamento)) > 0),
    tipo VARCHAR(100) NOT NULL CHECK (length(btrim(tipo)) > 0),
    detalle TEXT NOT NULL CHECK (length(btrim(detalle)) BETWEEN 1 AND 4000)
);

-- 11. SALIDAS / DESPACHO DE UNIDADES (salida_unidad)
CREATE TABLE IF NOT EXISTS public.salida_unidad (
    id SERIAL PRIMARY KEY,
    emergencia_id INT REFERENCES public.emergencia(id),
    otro_servicio_id INT REFERENCES public.otro_servicio(id),
    unidad_id INT NOT NULL REFERENCES public.unidad(id),
    operador_id INT NOT NULL REFERENCES public.bombero(id),
    jefe_id INT REFERENCES public.bombero(id),
    registrado_por INT NOT NULL REFERENCES public.usuario(id),
    salida TIMESTAMP NOT NULL,
    llegada TIMESTAMP,
    retorno TIMESTAMP,
    CONSTRAINT ck_salida_destino CHECK ((emergencia_id IS NOT NULL) <> (otro_servicio_id IS NOT NULL)),
    CONSTRAINT ck_salida_llegada CHECK (llegada IS NULL OR (emergencia_id IS NOT NULL AND llegada >= salida)),
    CONSTRAINT ck_salida_retorno CHECK (
        retorno IS NULL OR (retorno >= salida AND (llegada IS NULL OR retorno >= llegada))
    ),
    CONSTRAINT ck_salida_secuencia CHECK (
        emergencia_id IS NULL OR retorno IS NULL OR llegada IS NOT NULL
    )
);

-- Índice único parcial que impide salidas simultáneas abiertas de una misma unidad
CREATE UNIQUE INDEX IF NOT EXISTS uq_unidad_salida_abierta
    ON public.salida_unidad(unidad_id) WHERE retorno IS NULL;
CREATE INDEX IF NOT EXISTS idx_salida_emergencia ON public.salida_unidad(emergencia_id);
CREATE INDEX IF NOT EXISTS idx_salida_servicio ON public.salida_unidad(otro_servicio_id);
CREATE INDEX IF NOT EXISTS idx_salida_mes ON public.salida_unidad(salida);

-- 12. PARTICIPANTES POR SALIDA (salida_participante)
CREATE TABLE IF NOT EXISTS public.salida_participante (
    salida_id INT NOT NULL REFERENCES public.salida_unidad(id) ON DELETE CASCADE,
    bombero_id INT NOT NULL REFERENCES public.bombero(id),
    PRIMARY KEY (salida_id, bombero_id)
);

CREATE INDEX IF NOT EXISTS idx_participante_bombero ON public.salida_participante(bombero_id);

-- 13. CATÁLOGOS CONFIGURABLES (opcion_catalogo)
CREATE TABLE IF NOT EXISTS public.opcion_catalogo (
    id SERIAL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    grupo VARCHAR(30) NOT NULL CHECK (
        grupo IN ('RANGO', 'COMPANIA', 'CATEGORIA_EQUIPO', 'TIPO_UNIDAD', 'DEPARTAMENTO', 'TIPO_SERVICIO')
    ),
    nombre VARCHAR(100) NOT NULL CHECK (length(btrim(nombre)) > 0),
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_catalogo_nombre
    ON public.opcion_catalogo(grupo, lower(nombre));

-- 14. AUTORIZACIONES DE OPERADORES POR UNIDAD (operador_unidad)
CREATE TABLE IF NOT EXISTS public.operador_unidad (
    bombero_id INT NOT NULL REFERENCES public.bombero(id) ON DELETE CASCADE,
    unidad_id INT NOT NULL REFERENCES public.unidad(id) ON DELETE CASCADE,
    PRIMARY KEY (bombero_id, unidad_id)
);

-- ==============================================================================
-- Semillas operativas idempotentes del catálogo TIPO_SERVICIO (idénticas a
-- schema.sql y migración 009_catalogos_servicios.sql).
-- ==============================================================================
INSERT INTO public.opcion_catalogo (grupo, nombre, activo)
SELECT 'TIPO_SERVICIO', v.nombre, TRUE
FROM (VALUES
    ('COBERTURA_EVENTOS'),
    ('GESTION_ADMINISTRATIVA'),
    ('TALLER'),
    ('CAPACITACION'),
    ('GESTION_DPC'),
    ('CAPACITACION_PERSONAL'),
    ('REUNION_OPERATIVA'),
    ('GESTIONES_VARIAS'),
    ('LABOR_PREVENTIVA'),
    ('INFORME'),
    ('PROTECCION_SERVICIOS'),
    ('SERVICIO_ESPECIAL'),
    ('SERVICIO_FUNEBRE'),
    ('SERVICIO_OPERATIVO'),
    ('SIMULACRO'),
    ('SUMINISTRO_COMBUSTIBLE'),
    ('SUMINISTRO_AGUA'),
    ('TRASLADO_BOMBEROS'),
    ('TRASLADO_PACIENTES'),
    ('VIAJE_AGUA'),
    ('RECORRIDO'),
    ('OTRO')
) AS v(nombre)
WHERE NOT EXISTS (
    SELECT 1 FROM public.opcion_catalogo o
    WHERE o.grupo = 'TIPO_SERVICIO' AND lower(btrim(o.nombre)) = lower(v.nombre)
);
