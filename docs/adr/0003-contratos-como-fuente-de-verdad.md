# ADR-0003: Contratos tipados como única fuente de verdad

- Estado: vigente
- Fecha registrada: 2026-12-14 (decisión aplicada desde el inicio del proyecto)

## Contexto

Diecinueve personas trabajando en paralelo sobre una API de 99 endpoints. El modo habitual de
romper algo en ese escenario es que alguien cambie la forma de una respuesta en el backend y la
interfaz siga esperando la anterior: no falla al compilar, falla en pantalla, y a veces solo en
un caso particular.

## Decisión

`packages/contracts` (Zod + ts-rest) es la **única fuente de verdad** del protocolo. Web y API
importan de ahí, nunca definen su propia forma de los datos. Cambiar un contrato obliga a
actualizar web **y** API en el mismo PR.

## Alternativas consideradas

**OpenAPI generado desde el backend.** Descartada: el esquema se genera *después* de escribir el
código, así que el desajuste se detecta tarde. Además exige un paso de generación de cliente que
alguien olvidará correr.

**`@ts-rest/react-query` en la web.** Probada y descartada: su API de cliente cambió entre
versiones y rompía el typecheck. La web usa `fetch` más `Schema.parse()` de `@pis/contracts`,
que es más explícito y no depende de esa compatibilidad.

## Consecuencias

A favor: un cambio de contrato rompe la compilación de quien no se adaptó, en vez de romper la
pantalla del usuario. En un equipo de este tamaño, eso es lo que evita el desajuste silencioso.

En contra: el acoplamiento es real. Un cambio de contrato toca tres paquetes y no se puede
desplegar la API sin desplegar la web. Para este sistema, desplegado como un único contenedor,
no es un problema; en un despliegue independiente lo sería.

Nota operativa: las rutas declaradas en los contratos deben coincidir con las registradas en
Fastify. Los routers ts-rest se registran con `OPCIONES_TS_REST`, que produce el envelope
`VALIDACION_FALLIDA` en los errores de validación.
