CREATE TABLE "intentos_acceso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ocurrido_at" timestamp with time zone DEFAULT now() NOT NULL,
	"usuario_id" uuid,
	"via" varchar(8) NOT NULL,
	"motivo" varchar(24) NOT NULL,
	"ip" varchar(64),
	"agente" text
);
--> statement-breakpoint
ALTER TABLE "intentos_acceso" ADD CONSTRAINT "intentos_acceso_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "intentos_acceso_ocurrido_at_idx" ON "intentos_acceso" USING btree ("ocurrido_at");