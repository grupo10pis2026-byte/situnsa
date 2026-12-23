# Manuales de SITUNSA

Manuales de uso por rol y manual técnico del Sistema de Titulación de Segunda
Especialidad (FIPS – UNSA). El Markdown de esta carpeta es la fuente; los PDF
de `pdf/` se generan a partir de él.

| Manual | Para quién | Markdown | PDF |
|---|---|---|---|
| Tesista | Postulantes y tesistas | [01-manual-tesista.md](01-manual-tesista.md) | [PDF](pdf/01-manual-tesista.pdf) |
| Docente asesor y jurado | Asesores del Taller de Tesis y jurados | [02-manual-docente.md](02-manual-docente.md) | [PDF](pdf/02-manual-docente.pdf) |
| Secretaría | Personal de la Unidad de Segunda Especialidad | [03-manual-secretaria.md](03-manual-secretaria.md) | [PDF](pdf/03-manual-secretaria.pdf) |
| Administración del sistema | Administrador y Secretaría (formatos, oficios y decretos, configuración) | [04-manual-administracion.md](04-manual-administracion.md) | [PDF](pdf/04-manual-administracion.pdf) |
| Técnico | Desarrolladores y TI | [05-manual-tecnico.md](05-manual-tecnico.md) | [PDF](pdf/05-manual-tecnico.pdf) |
| Despliegue en Ubuntu Server | TI que instala y opera el servidor | [despliegue-ubuntu.md](../04-operations/despliegue-ubuntu.md) | [PDF](pdf/06-manual-despliegue-ubuntu.pdf) |

Versión 1.1 (16 de diciembre de 2026): los manuales de uso incluyen **capturas
del sistema** (`img/<rol>/`) y cubren la página **Usuarios**, **Mi clave**, el
**tutorial guiado** y la página **Ayuda**. El manual técnico añade la gestión de
cuentas, `TRUST_PROXY`/`COOKIE_SECURE` y el instalador para Ubuntu.

Versión 1.2 (18 de diciembre de 2026): el manual técnico (§13.4) y el de
despliegue (§8.1) explican paso a paso cómo **actualizar el sistema** a una
versión nueva y cómo volver a la anterior si algo falla. Los manuales de
Secretaría (§8) y de administración (§8) explican qué esperar durante una
actualización y qué comprobar después.

Versión 1.6 (23 de diciembre de 2026): el manual de Secretaría explica que
**Editar datos** muestra todos los campos de un formato, qué cambios se guardan
en el expediente y cuáles solo salen en el documento. El manual técnico (§13.4) y el
de despliegue (§8.1) explican cómo **actualizar con un solo comando**
(`actualizar.sh`).

Versión 1.5 (23 de diciembre de 2026): el manual de Secretaría (§6.2) explica el
padrón de autoridades renovado: filtro por estado, datos compartidos entre los
cargos de una persona y cuándo se puede eliminar.

Versión 1.4 (23 de diciembre de 2026): cada dato tiene su etiqueta. El asesor, el
coasesor y el jurado se escriben con grado, nombres y apellidos por separado
(§1.1 y Anexo A.3 del manual de administración).

Versión 1.3 (23 de diciembre de 2026): el manual de administración explica cómo
cambiar el nombre de un formato (§1.2) y añade el **Anexo A** con todas las
etiquetas. Una prueba (`manual-etiquetas.spec.ts`) falla si una etiqueta del
sistema no está en el anexo.

Las capturas se tomaron sobre una base con **datos ficticios** (seed demo),
nunca con datos reales de estudiantes. Están en PNG de 256 colores para que el
repositorio no crezca; al reemplazar una, conserve el nombre del archivo.

Reemplazan al manual anterior (`docs/manual-de-usuario.html` y
`docs/MANUAL_DE_USUARIO_SITUNSA.*`, de octubre de 2026), que no cubre el Taller
de Tesis, el menú por secciones, los grupos de documentos ni los oficios y
decretos.

## Regenerar los PDF

```bash
python3 docs/manuales/generar-pdf.py
```

El manual de despliegue se genera desde `docs/04-operations/despliegue-ubuntu.md`
(lista `EXTERNOS` del script): se edita allí, no hay copia en esta carpeta.

Requiere Python 3 con el paquete `markdown` y el Chromium de Playwright
(`pnpm --filter pis-e2e exec playwright install chromium`).

Cuando cambie una pantalla, actualice el Markdown del manual afectado en el
mismo PR y vuelva a generar el PDF.
