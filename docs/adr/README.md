# Decisiones de arquitectura (ADR)

`docs/agents/domain.md` declara este directorio como la ubicación oficial de las decisiones de
arquitectura. Hasta el 2026-12-14 el directorio no existía: las decisiones estaban tomadas y
aplicadas en el código, pero sin registrar. Estos ADR las documentan a posteriori, leyendo el
código y las restricciones ya verificadas en `AGENTS.md`.

Cada ADR dice qué se decidió, contra qué alternativa, y qué cuesta la decisión. Un ADR que solo
enumera ventajas no sirve para revisarlo después.

| ADR | Decisión | Estado |
| --- | --- | --- |
| [0001](0001-infraestructura-minima.md) | Infraestructura mínima: Postgres, disco y Nginx | Vigente |
| [0002](0002-result-en-vez-de-excepciones.md) | `Result` en lugar de excepciones para reglas de negocio | Vigente |
| [0003](0003-contratos-como-fuente-de-verdad.md) | Contratos tipados como única fuente de verdad | Vigente |
| [0004](0004-entrega-de-archivos-por-x-accel.md) | Entrega de archivos por `X-Accel-Redirect` | Vigente |
| [0005](0005-rutas-nativas-para-multipart.md) | Rutas nativas de Fastify para multipart | Vigente |
| [0006](0006-cadena-de-custodia.md) | Cadena de custodia SHA-256 dentro de la transacción | Vigente |

## Plantilla

```markdown
# ADR-NNNN: Título en una línea

- Estado: propuesto | vigente | reemplazado por ADR-XXXX
- Fecha: AAAA-MM-DD

## Contexto
Qué problema había y qué restricciones aplicaban.

## Decisión
Qué se eligió, en una frase.

## Alternativas consideradas
Qué se descartó y por qué.

## Consecuencias
Lo que mejora y lo que cuesta. Ambas cosas.
```
