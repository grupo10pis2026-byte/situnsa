-- Autoridades (Presidentes, Secretarios, Asesores y Co-asesores): la tabla
-- está en el esquema de feat/tarea-1-revision-documentos pero sin migración.
-- IF NOT EXISTS: no falla si el servidor ya la tiene creada por otra vía.
CREATE TABLE IF NOT EXISTS "autoridades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" varchar(32) NOT NULL,
	"dni" varchar(8) NOT NULL,
	"nombres" text NOT NULL,
	"apellidos" text NOT NULL,
	"email" varchar(255) NOT NULL,
	"telefono" varchar(20),
	"grado" varchar(16),
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "autoridades_tipo_dni_idx" ON "autoridades" USING btree ("tipo","dni");
