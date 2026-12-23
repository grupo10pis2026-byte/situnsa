CREATE TABLE "formatos_etiquetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" varchar(64) NOT NULL,
	"variante" smallint NOT NULL,
	"mayusculas" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"actualizado_por" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formatos_etiquetas_tipo_variante" UNIQUE("tipo","variante")
);
--> statement-breakpoint
ALTER TABLE "formatos_etiquetas" ADD CONSTRAINT "formatos_etiquetas_actualizado_por_usuarios_id_fk" FOREIGN KEY ("actualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;