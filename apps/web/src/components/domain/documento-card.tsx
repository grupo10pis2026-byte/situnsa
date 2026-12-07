/**
 * Componente compartido por las vistas /expedientes/$id y /mi-tramite.
 * La tarjeta enlaza carga/descarga/visto bueno y el panel de análisis del plan estructurado.
 *
 * La lógica vive en `documentos/use-documento.tsx` y las reglas puras en
 * `documentos/documento-reglas.ts`; aquí solo se conecta con la presentación.
 */

import { DocumentoTarjeta } from "./documentos/documento-vistas.js";
import { type DocumentoProps, useDocumento } from "./documentos/use-documento.js";

export {
  type AvisoDocumento,
  NOMBRES_LISTADO_OFICIAL,
  obtenerCamposPendientesUnificados,
  requiereFirma,
  resolverAvisoDocumento,
} from "./documentos/documento-reglas.js";
export type { DocumentoProps } from "./documentos/use-documento.js";

/**
 * Tarjeta de /expedientes/$id y /mi-tramite: carga, descarga y visto bueno del documento.
 * La API vuelve a comprobar autorización y reglas que la vista usa para habilitar acciones.
 */
export function DocumentoCard(p: DocumentoProps) {
  const { vista, acciones, zona, modales } = useDocumento(p);
  return (
    <DocumentoTarjeta acciones={acciones} vista={vista} zona={zona}>
      {modales}
    </DocumentoTarjeta>
  );
}
