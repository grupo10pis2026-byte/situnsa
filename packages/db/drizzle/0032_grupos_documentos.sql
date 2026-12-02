CREATE TYPE "public"."fuente_documento_grupo" AS ENUM('CARGADO', 'GENERADO');--> statement-breakpoint
CREATE TABLE "grupos_documentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expediente_id" uuid NOT NULL,
	"nombre" varchar(120) NOT NULL,
	"nombre_clave" varchar(120) NOT NULL,
	"creado_por" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grupos_documentos_expediente_nombre" UNIQUE("expediente_id","nombre_clave")
);
--> statement-breakpoint
CREATE TABLE "grupos_documentos_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"grupo_id" uuid NOT NULL,
	"fuente" "fuente_documento_grupo" NOT NULL,
	"tipo" varchar(64) NOT NULL,
	"orden" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grupos_documentos_items_grupo_fuente_tipo" UNIQUE("grupo_id","fuente","tipo")
);
--> statement-breakpoint
ALTER TABLE "grupos_documentos" ADD CONSTRAINT "grupos_documentos_expediente_id_expedientes_id_fk" FOREIGN KEY ("expediente_id") REFERENCES "public"."expedientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grupos_documentos" ADD CONSTRAINT "grupos_documentos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grupos_documentos_items" ADD CONSTRAINT "grupos_documentos_items_grupo_id_grupos_documentos_id_fk" FOREIGN KEY ("grupo_id") REFERENCES "public"."grupos_documentos"("id") ON DELETE cascade ON UPDATE no action;