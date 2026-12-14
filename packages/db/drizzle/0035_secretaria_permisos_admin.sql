-- La Secretaría tiene los mismos permisos que el administrador: los usuarios
-- con rol legacy SECRETARIA reciben también el rol RBAC ADMIN_SISTEMA.
-- Idempotente. En una base nueva los roles aún no existen (los crea el seed,
-- que aplica el mismo mapa en MAPA_ROL_LEGACY): aquí no inserta nada.
INSERT INTO "usuarios_roles" ("usuario_id", "rol_id")
SELECT u."id", r."id"
FROM "usuarios" u
CROSS JOIN "roles" r
WHERE u."rol" = 'SECRETARIA' AND r."nombre" = 'ADMIN_SISTEMA'
ON CONFLICT DO NOTHING;
