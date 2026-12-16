-- ==============================================================================
-- BCBM Systems Web — Catálogos operativos iniciales (OPCIONAL para instalación
-- nueva sin datos migrados). NO inserta usuarios, actas ni datos de demostración.
-- ==============================================================================

INSERT INTO public.opcion_catalogo (grupo, nombre, activo)
SELECT v.grupo, v.nombre, TRUE
FROM (VALUES
    -- Rangos institucionales
    ('RANGO', 'Bombero'),
    ('RANGO', 'Cabo segundo'),
    ('RANGO', 'Cabo primero'),
    ('RANGO', 'Sargento segundo'),
    ('RANGO', 'Sargento primero'),
    ('RANGO', 'Subteniente'),
    ('RANGO', 'Teniente'),
    ('RANGO', 'Capitán'),
    ('RANGO', 'Mayor'),
    ('RANGO', 'Comandante'),
    -- Compañías
    ('COMPANIA', 'Compañía Central'),
    ('COMPANIA', 'Compañía Norte'),
    ('COMPANIA', 'Compañía Sur'),
    ('COMPANIA', 'Compañía Oriental'),
    ('COMPANIA', 'Compañía Occidental'),
    -- Categorías de equipo
    ('CATEGORIA_EQUIPO', 'Extinción'),
    ('CATEGORIA_EQUIPO', 'Protección'),
    ('CATEGORIA_EQUIPO', 'Herramientas'),
    ('CATEGORIA_EQUIPO', 'Rescate'),
    ('CATEGORIA_EQUIPO', 'Médico'),
    ('CATEGORIA_EQUIPO', 'Comunicación'),
    ('CATEGORIA_EQUIPO', 'Iluminación'),
    ('CATEGORIA_EQUIPO', 'Energía'),
    -- Tipos de unidad
    ('TIPO_UNIDAD', 'Camión cisterna'),
    ('TIPO_UNIDAD', 'Camión de escalera'),
    ('TIPO_UNIDAD', 'Ambulancia'),
    ('TIPO_UNIDAD', 'Unidad de rescate'),
    ('TIPO_UNIDAD', 'Camión forestal'),
    ('TIPO_UNIDAD', 'Unidad de apoyo'),
    -- Escuadras y departamentos para Otros servicios
    ('DEPARTAMENTO', 'Escuadra A'),
    ('DEPARTAMENTO', 'Escuadra B'),
    ('DEPARTAMENTO', 'Operaciones'),
    ('DEPARTAMENTO', 'Administración'),
    ('DEPARTAMENTO', 'DPC'),
    ('DEPARTAMENTO', 'Prevención'),
    ('DEPARTAMENTO', 'Taller'),
    ('DEPARTAMENTO', 'Logística y apoyo')
) AS v(grupo, nombre)
WHERE NOT EXISTS (
    SELECT 1 FROM public.opcion_catalogo o
    WHERE o.grupo = v.grupo AND lower(btrim(o.nombre)) = lower(v.nombre)
);

INSERT INTO public.tipo_emergencia (nombre)
SELECT v.nombre
FROM (VALUES
    ('Incendio estructural'),
    ('Incendio forestal'),
    ('Rescate'),
    ('Accidente de tránsito'),
    ('Emergencia médica')
) AS v(nombre)
WHERE NOT EXISTS (
    SELECT 1 FROM public.tipo_emergencia t
    WHERE lower(btrim(t.nombre)) = lower(v.nombre)
);
