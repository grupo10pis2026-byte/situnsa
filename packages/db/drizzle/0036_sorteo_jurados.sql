CREATE TABLE "sorteos_jurado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expediente_id" uuid NOT NULL,
	"tipo" varchar(16) NOT NULL,
	"estado" varchar(16) DEFAULT 'VIGENTE' NOT NULL,
	"semilla" varchar(64) NOT NULL,
	"opciones" jsonb NOT NULL,
	"elegibles" jsonb NOT NULL,
	"excluidos" jsonb NOT NULL,
	"resultado" jsonb NOT NULL,
	"modalidad_acto" varchar(16) NOT NULL,
	"asistencia_tesista" boolean NOT NULL,
	"justificacion" text,
	"grabacion_url" text,
	"motivo" text,
	"sorteado_por" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"anulado_motivo" text,
	"anulado_por" uuid,
	"anulado_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "jurados" ADD COLUMN "telefono" varchar(20);--> statement-breakpoint
ALTER TABLE "jurados" ADD COLUMN "especialidad" text;--> statement-breakpoint
ALTER TABLE "jurados" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "jurados" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "sorteos_jurado" ADD CONSTRAINT "sorteos_jurado_expediente_id_expedientes_id_fk" FOREIGN KEY ("expediente_id") REFERENCES "public"."expedientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sorteos_jurado" ADD CONSTRAINT "sorteos_jurado_sorteado_por_usuarios_id_fk" FOREIGN KEY ("sorteado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sorteos_jurado" ADD CONSTRAINT "sorteos_jurado_anulado_por_usuarios_id_fk" FOREIGN KEY ("anulado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sorteos_jurado_expediente_idx" ON "sorteos_jurado" USING btree ("expediente_id","created_at");