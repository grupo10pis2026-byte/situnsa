ALTER TABLE "grupos_documentos" DROP CONSTRAINT "grupos_documentos_expediente_nombre";--> statement-breakpoint
ALTER TABLE "grupos_documentos" DROP CONSTRAINT "grupos_documentos_expediente_id_expedientes_id_fk";
--> statement-breakpoint
-- Grupos con el mismo nombre en varios expedientes: se conservan todos; los
-- posteriores llevan el código de su expediente.
UPDATE "grupos_documentos" g SET
	"nombre" = left(g."nombre", 90) || ' (' || e."codigo" || ')',
	"nombre_clave" = left(g."nombre_clave", 90) || ' (' || lower(e."codigo") || ')'
FROM "expedientes" e, (
	SELECT "id", row_number() OVER (PARTITION BY "nombre_clave" ORDER BY "created_at", "id") AS n
	FROM "grupos_documentos"
) r
WHERE e."id" = g."expediente_id" AND r."id" = g."id" AND r.n > 1;--> statement-breakpoint
-- Los miembros por participante pasan al tipo común (1 y 2 tesistas).
DELETE FROM "grupos_documentos_items" i USING "grupos_documentos_items" o
WHERE i."tipo" ~ '_P[12]$' AND o."grupo_id" = i."grupo_id" AND o."fuente" = i."fuente" AND o."id" <> i."id"
	AND regexp_replace(o."tipo", '_P[12]$', '') = regexp_replace(i."tipo", '_P[12]$', '') AND o."tipo" < i."tipo";--> statement-breakpoint
UPDATE "grupos_documentos_items" SET "tipo" = regexp_replace("tipo", '_P[12]$', '') WHERE "tipo" ~ '_P[12]$';--> statement-breakpoint
ALTER TABLE "grupos_documentos" DROP COLUMN "expediente_id";--> statement-breakpoint
ALTER TABLE "grupos_documentos" ADD CONSTRAINT "grupos_documentos_nombre_clave" UNIQUE("nombre_clave");