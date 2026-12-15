# ADR-0006: Cadena de custodia SHA-256 dentro de la transacción

- Estado: vigente
- Fecha registrada: 2026-12-14 (decisión aplicada desde el inicio del proyecto)

## Contexto

Un expediente de titulación es un documento administrativo con efectos legales: termina en un
título inscrito en SUNEDU. Si alguien cuestiona quién aprobó qué y cuándo, el sistema tiene que
poder responder con algo más que un campo `updated_at` que cualquiera con acceso a la base puede
reescribir.

## Decisión

Cada transición escribe un eslabón en `auditoria_transiciones` encadenado por SHA-256: el hash de
cada registro incluye el hash del anterior y el `actorDni` de quien la ejecutó. Alterar un
registro intermedio rompe la cadena a partir de ahí.

Dos reglas hacen que esto signifique algo:

1. **Solo `appendAuditoria` (o la semilla) escribe en esa tabla.**
2. **`appendAuditoria` recibe el `tx`, no el pool.** El eslabón se escribe en la misma
   transacción que el cambio que documenta.

Tras tocar la auditoría o restaurar un respaldo,
`pnpm --filter @pis/api verificar-auditoria` debe terminar con código 0.

## Alternativas consideradas

**Una tabla de auditoría sin encadenar.** Descartada: un `UPDATE` directo sobre una fila la deja
indistinguible de la original. No prueba nada frente a quien tenga acceso a la base.

**Escribir la auditoría fuera de la transacción, después del commit.** Descartada, y es el error
más fácil de cometer: si el cambio se revierte y la auditoría ya se escribió, el registro afirma
algo que no ocurrió. Si el commit sale bien y la auditoría falla, el cambio queda sin rastro.
Solo la misma transacción evita ambos casos.

## Consecuencias

A favor: la trazabilidad es verificable, no declarativa. Hay un comando que falla si la cadena
está rota.

En contra: la cadena es **secuencial**, así que las transiciones de un mismo expediente no se
pueden escribir en paralelo. Con el volumen de un trámite administrativo no es un límite real.

Límite conocido, registrado en la auditoría de seguridad: **el campo `detalle` no entra en el
hash**, así que su contenido puede modificarse sin romper la cadena. Y quien tenga acceso de
escritura a la base puede recalcular la cadena entera desde el punto que altere. La cadena prueba
integridad frente a una modificación puntual, no frente a un atacante con control total de la
base; para eso haría falta anclar los hashes fuera del sistema.
