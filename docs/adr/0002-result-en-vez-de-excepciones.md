# ADR-0002: `Result` en lugar de excepciones para reglas de negocio

- Estado: vigente
- Fecha registrada: 2026-12-14 (decisión aplicada desde el inicio del proyecto)

## Contexto

Un expediente que intenta una transición ilegal, un documento que no cumple la modalidad, un
pago sobre una cuota ya validada: nada de eso es un fallo del programa. Son respuestas normales
del dominio. Tratarlas como excepciones las mezcla con los fallos reales (base caída, disco
lleno) y deja que se propaguen sin que nadie las trate.

## Decisión

Las reglas de negocio devuelven `Result<T, DomainError>`. **Nunca se lanza una excepción para una
regla de negocio.** Biome bloquea `any`, y el tipo `Result` obliga a comprobar `ok` antes de usar
el valor.

```ts
const gate = assertTransition(exp.estado, "PLAN_APROBADO");
if (!gate.ok) return fail(gate.error);
```

`uow.run` interpreta un `Result` fallido como orden de revertir la transacción. Si el callback
lanza, también revierte.

## Alternativas consideradas

**Excepciones tipadas con una jerarquía de clases.** Descartada: TypeScript no comprueba qué
excepciones puede lanzar una función, así que el compilador no habría ayudado. El olvido de un
`catch` no se detecta hasta producción.

**Códigos de error devueltos como número o cadena.** Descartada: no transporta el dato asociado
al error y obliga a una tabla de traducción aparte.

## Consecuencias

A favor: el compilador obliga a tratar cada fallo de negocio donde ocurre. Un caso de uso que
olvida comprobar `ok` no compila. Y `uow.run` puede revertir sin necesidad de un `try/catch` por
caso de uso.

En contra: el código es más verboso. Cada llamada que puede fallar añade tres líneas de
comprobación. Es un costo asumido a cambio de que el fallo no se pueda ignorar.

Límite: esto aplica a reglas de negocio. Los fallos de infraestructura **sí** son excepciones, y
las traduce un único punto, `infra/http/manejador-errores.ts`.
