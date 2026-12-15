# ADR-0005: Rutas nativas de Fastify para multipart

- Estado: vigente
- Fecha registrada: 2026-12-14 (decisión aplicada desde el inicio del proyecto)

## Contexto

El ADR-0003 establece que todo el protocolo pasa por los contratos. La subida de archivos es la
excepción: `@ts-rest/fastify` no maneja multipart de forma fiable.

## Decisión

La subida multipart y algunas descargas son **rutas nativas de Fastify**, declaradas en
`documentos.routes.ts`, `reportes/` y `taller-archivos.routes.ts`. El caso de uso detrás sí usa
`Result`, igual que los demás.

Se tipan con el genérico de la ruta, no con `FastifyRequest<…>`, porque esto último rompe con
`exactOptionalPropertyTypes`:

```ts
app.get<{ Params: { id: string } }>(
  url,
  { preHandler: async (req, reply) => requireAuth(req, reply) },
  handler,
);
```

## Alternativas consideradas

**Forzar multipart a través de ts-rest.** Probada y descartada: el manejo no era fiable.

**Subir en base64 dentro de un JSON contractual.** Descartada: infla el payload un 33 % y
contradice el ADR-0004, porque obligaría a tener el archivo entero en memoria.

## Consecuencias

A favor: la subida funciona y el caso de uso mantiene el mismo patrón que el resto.

En contra: estas rutas **no están cubiertas por la validación automática del contrato**. Su
validación es manual, y eso significa que un cambio en ellas no rompe la compilación de la web.
Hay que revisarlas a mano.

Esto tiene consecuencia de seguridad, registrada en la auditoría: la validación de tipo de
archivo por bytes mágicos y el límite de 50 MB están implementados en estas rutas, pero el
límite de *número* de archivos no está puesto en todas. Al no haber contrato, nada lo recuerda.
