CREATE TABLE "notificaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"tipo" varchar(40) NOT NULL,
	"titulo" varchar(160) NOT NULL,
	"texto" text NOT NULL,
	"enlace" varchar(255),
	"clave" varchar(120),
	"leida_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "encuesta_lanzamientos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"taller_id" uuid NOT NULL,
	"fecha_lanzamiento" date NOT NULL,
	"dias" integer NOT NULL,
	"fecha_limite" date NOT NULL,
	"avisado_at" timestamp with time zone,
	"creado_por" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "encuesta_lanzamientos_dias_ck" CHECK ("encuesta_lanzamientos"."dias" between 1 and 30),
	CONSTRAINT "encuesta_lanzamientos_fechas_ck" CHECK ("encuesta_lanzamientos"."fecha_limite" >= "encuesta_lanzamientos"."fecha_lanzamiento")
);
--> statement-breakpoint
ALTER TABLE "encuesta_participaciones" DROP CONSTRAINT "encuesta_participaciones_taller_id_alumno_id_periodo_pk";--> statement-breakpoint
ALTER TABLE "encuesta_participaciones" ADD COLUMN "lanzamiento_id" uuid;--> statement-breakpoint
ALTER TABLE "encuesta_respuestas" ADD COLUMN "lanzamiento_id" uuid;--> statement-breakpoint
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "encuesta_lanzamientos" ADD CONSTRAINT "encuesta_lanzamientos_taller_id_talleres_id_fk" FOREIGN KEY ("taller_id") REFERENCES "public"."talleres"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "encuesta_lanzamientos" ADD CONSTRAINT "encuesta_lanzamientos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notificaciones_usuario_idx" ON "notificaciones" USING btree ("usuario_id","created_at");--> statement-breakpoint
CREATE INDEX "notificaciones_clave_idx" ON "notificaciones" USING btree ("usuario_id","clave");--> statement-breakpoint
CREATE INDEX "encuesta_lanzamientos_taller_idx" ON "encuesta_lanzamientos" USING btree ("taller_id","fecha_lanzamiento");--> statement-breakpoint
ALTER TABLE "encuesta_participaciones" ADD CONSTRAINT "encuesta_participaciones_lanzamiento_id_encuesta_lanzamientos_id_fk" FOREIGN KEY ("lanzamiento_id") REFERENCES "public"."encuesta_lanzamientos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "encuesta_respuestas" ADD CONSTRAINT "encuesta_respuestas_lanzamiento_id_encuesta_lanzamientos_id_fk" FOREIGN KEY ("lanzamiento_id") REFERENCES "public"."encuesta_lanzamientos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "encuesta_participaciones_lanzamiento_uq" ON "encuesta_participaciones" USING btree ("lanzamiento_id","alumno_id") WHERE "encuesta_participaciones"."lanzamiento_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "encuesta_participaciones_periodo_uq" ON "encuesta_participaciones" USING btree ("taller_id","alumno_id","periodo") WHERE "encuesta_participaciones"."lanzamiento_id" is null;