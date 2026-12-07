/**
 * Lista de documentos de una etapa en la presentación elegida (tarjetas,
 * filas, tabla compacta o panel lateral) y el selector para alternarla. La elección se
 * recuerda en este navegador (preferencia de interfaz, sin datos personales).
 */

import { LayoutGrid, List, PanelRight, Rows3 } from "lucide-react";
import { useState } from "react";
import { ControlSegmentado, type OpcionSegmentada } from "../../ui/control-segmentado.js";
import { TablaCompacta } from "../../ui/tabla-compacta.js";
import { MODOS_VISTA_DOCUMENTOS, type ModoVistaDocumentos } from "./documento-reglas.js";
import {
  DocumentoFila,
  DocumentoFilaTabla,
  DocumentoTarjeta,
  ENCABEZADOS_TABLA_DOCUMENTOS,
  ListaFilasDocumentos,
} from "./documento-vistas.js";
import { ItemPanelDocumento, ListaPanelDocumentos } from "./panel-documentos.js";
import { type DocumentoProps, useDocumento } from "./use-documento.js";

const CLAVE_PREFERENCIA = "pis-vista-documentos";

export const OPCIONES_VISTA_DOCUMENTOS: ReadonlyArray<OpcionSegmentada<ModoVistaDocumentos>> = [
  { valor: "tarjetas", etiqueta: "Tarjetas", icono: <LayoutGrid size={13} /> },
  { valor: "filas", etiqueta: "Filas", icono: <List size={13} /> },
  { valor: "tabla", etiqueta: "Tabla", icono: <Rows3 size={13} /> },
  { valor: "panel", etiqueta: "Panel", icono: <PanelRight size={13} /> },
];

function leerPreferencia(): ModoVistaDocumentos {
  try {
    const v = localStorage.getItem(CLAVE_PREFERENCIA);
    return MODOS_VISTA_DOCUMENTOS.find((m) => m === v) ?? "filas";
  } catch {
    return "filas";
  }
}

/** Modo de vista recordado en el navegador (por defecto: filas). */
export function useModoVistaDocumentos(): [ModoVistaDocumentos, (m: ModoVistaDocumentos) => void] {
  const [modo, setModo] = useState<ModoVistaDocumentos>(leerPreferencia);
  return [
    modo,
    (m) => {
      setModo(m);
      try {
        localStorage.setItem(CLAVE_PREFERENCIA, m);
      } catch {
        // Sin almacenamiento (modo privado): la elección dura lo que la página.
      }
    },
  ];
}

export function SelectorVistaDocumentos({
  modo,
  onCambio,
}: {
  modo: ModoVistaDocumentos;
  onCambio: (m: ModoVistaDocumentos) => void;
}) {
  return (
    <ControlSegmentado
      etiqueta="Vista de documentos"
      onCambio={onCambio}
      opciones={OPCIONES_VISTA_DOCUMENTOS}
      valor={modo}
    />
  );
}

function ItemDocumento({ modo, ...p }: DocumentoProps & { modo: ModoVistaDocumentos }) {
  const { vista, acciones, zona, modales } = useDocumento(p);
  if (modo === "panel") {
    return (
      <ItemPanelDocumento acciones={acciones} vista={vista}>
        {modales}
      </ItemPanelDocumento>
    );
  }
  const Vista =
    modo === "tabla" ? DocumentoFilaTabla : modo === "filas" ? DocumentoFila : DocumentoTarjeta;
  return (
    <Vista acciones={acciones} vista={vista} zona={zona}>
      {modales}
    </Vista>
  );
}

/** Documentos de una sección en la presentación `modo`. */
export function ListaDocumentos({
  modo,
  documentos,
}: {
  modo: ModoVistaDocumentos;
  documentos: ReadonlyArray<DocumentoProps>;
}) {
  const items = documentos.map((d) => <ItemDocumento key={d.tipo} modo={modo} {...d} />);
  if (modo === "tabla") {
    return <TablaCompacta encabezados={ENCABEZADOS_TABLA_DOCUMENTOS}>{items}</TablaCompacta>;
  }
  if (modo === "filas") return <ListaFilasDocumentos>{items}</ListaFilasDocumentos>;
  if (modo === "panel") return <ListaPanelDocumentos>{items}</ListaPanelDocumentos>;
  return <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{items}</div>;
}
