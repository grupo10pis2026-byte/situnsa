ALTER TABLE "catalogo_subetapas" ADD COLUMN "dependencia" text;--> statement-breakpoint
ALTER TABLE "catalogo_subetapas" ADD COLUMN "cierre_automatico" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "subetapas" ADD COLUMN "dependencia" text;--> statement-breakpoint
-- ─── Datos: flujo simplificado con la USE el 10-12-2026 (38 → 32 subetapas) ───
-- Subetapa retirada → subetapa que la reemplaza (fusionada o, si se omitió, la siguiente).
-- Misma tabla que CLAVES_SUBETAPA_RETIRADAS en @pis/domain.
CREATE TEMP TABLE "_retiro_0034" ("clave" varchar(40) PRIMARY KEY, "heredera" varchar(40) NOT NULL);--> statement-breakpoint
INSERT INTO "_retiro_0034" VALUES
  ('E2_REVISION_DOCUMENTAL', 'E2_CARGA_DOCUMENTOS'),
  ('E3_RECEPCION', 'E3_SORTEO_JURADOS'),
  ('E4_PROPUESTA_FECHAS', 'E4_COORDINACION_JURADOS'),
  ('E4_VERSION_FINAL', 'E4_SUSTENTACION'),
  ('E5_FIRMA_INFORME', 'E5_INFORME_SIMILITUD'),
  ('E5_URL_REPOSITORIO', 'E5_REPOSITORIO');--> statement-breakpoint
-- Catálogo editable (HU-0052).
DELETE FROM "catalogo_subetapas" c USING "_retiro_0034" m WHERE c."clave" = m."clave";--> statement-breakpoint
UPDATE "catalogo_docs_requeridos" d SET "requerido_en" = m."heredera" FROM "_retiro_0034" m WHERE d."requerido_en" = m."clave";--> statement-breakpoint
-- Nombre y plazo solo de las subetapas que absorbieron a otra o se renombraron.
CREATE TEMP TABLE "_nombres_0034" ("clave" varchar(40) PRIMARY KEY, "nombre" text NOT NULL, "plazo" varchar(120) NOT NULL);--> statement-breakpoint
INSERT INTO "_nombres_0034" VALUES
  ('E2_CARGA_DOCUMENTOS', 'Carga y revisión de documentos', 'Variable'),
  ('E4_COORDINACION_JURADOS', 'Coordinación con jurados', '3 a 8 días hábiles'),
  ('E4_SUSTENTACION', 'Sustentación presencial o virtual', 'Fecha programada'),
  ('E5_INFORME_SIMILITUD', 'Emisión y firma del informe de similitud', '3 a 7 días hábiles'),
  ('E5_REPOSITORIO', 'Registro en repositorio institucional y URL', '6 a 16 días hábiles');--> statement-breakpoint
UPDATE "catalogo_subetapas" c SET "nombre" = n."nombre", "plazo" = n."plazo" FROM "_nombres_0034" n WHERE c."clave" = n."clave";--> statement-breakpoint
-- Oficina que atiende cada subetapa y cierre automático por defecto.
CREATE TEMP TABLE "_oficinas_0034" ("clave" varchar(40) PRIMARY KEY, "dependencia" text, "automatico" boolean NOT NULL);--> statement-breakpoint
INSERT INTO "_oficinas_0034" VALUES
  ('E1_PRESENTACION_PLAN', 'Unidad de Segunda Especialidad (USE)', false),
  ('E1_VALIDACION_DOCUMENTOS', 'Unidad de Segunda Especialidad (USE)', false),
  ('E1_ASIGNACION_TERNA', 'Unidad de Segunda Especialidad (USE)', true),
  ('E1_REVISION_TERNA', 'Jurados', true),
  ('E1_LEVANTAMIENTO', 'Alumno', true),
  ('E1_DECRETO', 'Unidad de Segunda Especialidad (USE)', true),
  ('E2_CARGA_DOCUMENTOS', 'Unidad de Segunda Especialidad (USE)', true),
  ('E2_VALIDACION_EXPEDIENTE', 'Unidad de Segunda Especialidad (USE)', false),
  ('E3_SORTEO_JURADOS', 'USE – Secretaría Académica', true),
  ('E3_REVISION_JURADOS', 'Jurados', true),
  ('E3_OBSERVACIONES', 'Jurados', true),
  ('E3_LEVANTAMIENTO', 'Alumno', true),
  ('E3_CONFORMIDAD_FINAL', 'Jurados', true),
  ('E4_COORDINACION_JURADOS', 'Unidad de Segunda Especialidad (USE)', true),
  ('E4_PUBLICACION', 'Unidad de Segunda Especialidad (USE)', false),
  ('E4_SUSTENTACION', 'Unidad de Segunda Especialidad (USE)', true),
  ('E5_TURNITIN', 'USE – Oficina de Tecnologías de Información (OTI)', true),
  ('E5_REVISION_SIMILITUD', 'Unidad de Segunda Especialidad (USE)', false),
  ('E5_INFORME_SIMILITUD', 'Unidad de Investigación', false),
  ('E5_REPOSITORIO', NULL::text, true),
  ('E6_SECRETARIA', 'Secretaría Académica', true),
  ('E6_COMISION', NULL::text, true),
  ('E6_CONSEJO_FACULTAD', NULL::text, true),
  ('E6_RESOLUCION', NULL::text, true),
  ('E6_SISGRAD', NULL::text, true),
  ('E6_VALIDACION_DATOS', NULL::text, false),
  ('E6_FIRMA_DECANO', NULL::text, true),
  ('E6_GRADOS_TITULOS', NULL::text, true),
  ('E6_CONSEJO_UNIVERSITARIO', NULL::text, true),
  ('E7_COLACION', NULL::text, true),
  ('E7_EMISION_TITULO', NULL::text, false),
  ('E7_SUNEDU', NULL::text, true);--> statement-breakpoint
UPDATE "catalogo_subetapas" c SET "dependencia" = o."dependencia", "cierre_automatico" = o."automatico" FROM "_oficinas_0034" o WHERE c."clave" = o."clave";--> statement-breakpoint
UPDATE "catalogo_subetapas" c SET "orden" = r."n" FROM (SELECT "id", row_number() OVER (PARTITION BY "etapa_numero" ORDER BY "orden") AS "n" FROM "catalogo_subetapas") r WHERE c."id" = r."id" AND c."orden" <> r."n";--> statement-breakpoint
-- Expedientes en curso: si la subetapa EN_CURSO se retira, su heredera pasa a EN_CURSO
-- (se reabre si ya estaba finalizada: vuelve a evaluar las guardas que absorbió).
UPDATE "subetapas" h SET "estado" = 'EN_CURSO', "inicio" = COALESCE(s."inicio", now()), "fin" = NULL, "alertada_at" = NULL
  FROM "subetapas" s JOIN "_retiro_0034" m ON m."clave" = s."clave"
  WHERE s."estado" = 'EN_CURSO' AND h."expediente_id" = s."expediente_id" AND h."clave" = m."heredera";--> statement-breakpoint
CREATE TEMP TABLE "_huerfanos_0034" AS
  SELECT DISTINCT s."expediente_id" FROM "subetapas" s JOIN "_retiro_0034" m ON m."clave" = s."clave"
  WHERE s."estado" = 'EN_CURSO'
    AND NOT EXISTS (SELECT 1 FROM "subetapas" h WHERE h."expediente_id" = s."expediente_id" AND h."clave" = m."heredera");--> statement-breakpoint
DELETE FROM "subetapas" s USING "_retiro_0034" m WHERE s."clave" = m."clave";--> statement-breakpoint
-- Sin heredera en el expediente (seguimiento antiguo): se habilita la siguiente pendiente.
UPDATE "subetapas" x SET "estado" = 'EN_CURSO', "inicio" = now()
  FROM (SELECT DISTINCT ON (s."expediente_id") s."id" FROM "subetapas" s JOIN "_huerfanos_0034" h ON h."expediente_id" = s."expediente_id"
        WHERE s."estado" = 'NO_INICIADO' ORDER BY s."expediente_id", s."etapa", s."orden") p
  WHERE x."id" = p."id";--> statement-breakpoint
UPDATE "subetapas" s SET "nombre" = n."nombre", "plazo" = n."plazo" FROM "_nombres_0034" n WHERE s."clave" = n."clave";--> statement-breakpoint
UPDATE "subetapas" s SET "dependencia" = o."dependencia" FROM "_oficinas_0034" o WHERE s."clave" = o."clave";--> statement-breakpoint
UPDATE "subetapas" s SET "orden" = r."n" FROM (SELECT "id", row_number() OVER (PARTITION BY "expediente_id", "etapa" ORDER BY "orden") AS "n" FROM "subetapas") r WHERE s."id" = r."id" AND s."orden" <> r."n";--> statement-breakpoint
DROP TABLE "_retiro_0034", "_nombres_0034", "_oficinas_0034", "_huerfanos_0034";
