-- Apellidos separados en paterno y materno. `apellidos` pasa a calcularse a partir
-- de ambos. Lo ya registrado se reparte así: el último apellido (con su «de la»,
-- «del», etc.) es el materno y todo lo anterior queda en el paterno, de modo que
-- un apellido compuesto se une al primero. Un apellido único queda como paterno.
-- El texto completo no cambia (solo se normalizan los espacios).
ALTER TABLE "autoridades" ADD COLUMN "apellido_paterno" text;--> statement-breakpoint
ALTER TABLE "autoridades" ADD COLUMN "apellido_materno" text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE "autoridades" AS t SET
  "apellido_paterno" = CASE WHEN s.partes IS NULL OR s.partes[1] ~* '^((de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von)( |$))+$' THEN s.texto ELSE s.partes[1] END,
  "apellido_materno" = CASE WHEN s.partes IS NULL OR s.partes[1] ~* '^((de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von)( |$))+$' THEN '' ELSE s.partes[2] END
FROM (
  SELECT "id", x.texto, regexp_match(x.texto, '^(.+?) ((?:(?:de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von) )*[^ ]+)$', 'i') AS partes
  FROM "autoridades", LATERAL (SELECT btrim(regexp_replace("apellidos", '\s+', ' ', 'g')) AS texto) x
) s
WHERE s."id" = t."id";--> statement-breakpoint
ALTER TABLE "autoridades" ALTER COLUMN "apellido_paterno" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "autoridades" DROP COLUMN "apellidos";--> statement-breakpoint
ALTER TABLE "autoridades" ADD COLUMN "apellidos" text GENERATED ALWAYS AS (btrim(apellido_paterno || ' ' || apellido_materno)) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "jurados" ADD COLUMN "apellido_paterno" text;--> statement-breakpoint
ALTER TABLE "jurados" ADD COLUMN "apellido_materno" text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE "jurados" AS t SET
  "apellido_paterno" = CASE WHEN s.partes IS NULL OR s.partes[1] ~* '^((de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von)( |$))+$' THEN s.texto ELSE s.partes[1] END,
  "apellido_materno" = CASE WHEN s.partes IS NULL OR s.partes[1] ~* '^((de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von)( |$))+$' THEN '' ELSE s.partes[2] END
FROM (
  SELECT "id", x.texto, regexp_match(x.texto, '^(.+?) ((?:(?:de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von) )*[^ ]+)$', 'i') AS partes
  FROM "jurados", LATERAL (SELECT btrim(regexp_replace("apellidos", '\s+', ' ', 'g')) AS texto) x
) s
WHERE s."id" = t."id";--> statement-breakpoint
ALTER TABLE "jurados" ALTER COLUMN "apellido_paterno" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "jurados" DROP COLUMN "apellidos";--> statement-breakpoint
ALTER TABLE "jurados" ADD COLUMN "apellidos" text GENERATED ALWAYS AS (btrim(apellido_paterno || ' ' || apellido_materno)) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "solicitud_participantes" ADD COLUMN "apellido_paterno" text;--> statement-breakpoint
ALTER TABLE "solicitud_participantes" ADD COLUMN "apellido_materno" text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE "solicitud_participantes" AS t SET
  "apellido_paterno" = CASE WHEN s.partes IS NULL OR s.partes[1] ~* '^((de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von)( |$))+$' THEN s.texto ELSE s.partes[1] END,
  "apellido_materno" = CASE WHEN s.partes IS NULL OR s.partes[1] ~* '^((de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von)( |$))+$' THEN '' ELSE s.partes[2] END
FROM (
  SELECT "id", x.texto, regexp_match(x.texto, '^(.+?) ((?:(?:de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von) )*[^ ]+)$', 'i') AS partes
  FROM "solicitud_participantes", LATERAL (SELECT btrim(regexp_replace("apellidos", '\s+', ' ', 'g')) AS texto) x
) s
WHERE s."id" = t."id";--> statement-breakpoint
ALTER TABLE "solicitud_participantes" ALTER COLUMN "apellido_paterno" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "solicitud_participantes" DROP COLUMN "apellidos";--> statement-breakpoint
ALTER TABLE "solicitud_participantes" ADD COLUMN "apellidos" text GENERATED ALWAYS AS (btrim(apellido_paterno || ' ' || apellido_materno)) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "apellido_paterno" text;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "apellido_materno" text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE "usuarios" AS t SET
  "apellido_paterno" = CASE WHEN s.partes IS NULL OR s.partes[1] ~* '^((de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von)( |$))+$' THEN s.texto ELSE s.partes[1] END,
  "apellido_materno" = CASE WHEN s.partes IS NULL OR s.partes[1] ~* '^((de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von)( |$))+$' THEN '' ELSE s.partes[2] END
FROM (
  SELECT "id", x.texto, regexp_match(x.texto, '^(.+?) ((?:(?:de|del|la|las|los|san|santa|y|e|da|das|do|dos|di|van|von) )*[^ ]+)$', 'i') AS partes
  FROM "usuarios", LATERAL (SELECT btrim(regexp_replace("apellidos", '\s+', ' ', 'g')) AS texto) x
) s
WHERE s."id" = t."id";--> statement-breakpoint
ALTER TABLE "usuarios" ALTER COLUMN "apellido_paterno" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" DROP COLUMN "apellidos";--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "apellidos" text GENERATED ALWAYS AS (btrim(apellido_paterno || ' ' || apellido_materno)) STORED NOT NULL;
