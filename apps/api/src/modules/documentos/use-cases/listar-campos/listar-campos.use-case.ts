import type { CamposDocumentoDTO } from "@pis/contracts";
import {
  type DomainError,
  datoDeAutoridad,
  type EtapaPlantilla,
  etiquetasDePlantilla,
  ok,
  type Result,
  renderizarPlantilla,
} from "@pis/domain";
import { etiquetasDeDocx } from "../../../../infra/docx/analizar-plantilla.js";
import { procesarDocxBuffer } from "../../../../infra/docx/render-docx.js";
import { resolverPlantillaDocx } from "../../../formatos/formatos.repository.js";
import { tiposVinculados } from "../../../numeracion/numeracion.repository.js";
import {
  datosDelFormato,
  destinoDeEtiqueta,
  type GeneracionPreparada,
  prepararGeneracion,
} from "../../preparar-generacion.js";

/** Una autoridad sin registrar se informa una vez, con su nombre: aquí se pide en <<NOMBRES X>>. */
function estaPendiente(clave: string, pendientes: ReadonlySet<string>): boolean {
  const parte = datoDeAutoridad(clave);
  return pendientes.has(clave) || (parte?.dato === "NOMBRES" && pendientes.has(parte.autoridad));
}

/** Etiquetas de la plantilla vigente con su valor y las que quedarían pendientes. */
async function etiquetasDelFormato({
  items,
  numTesistas,
  datosBase,
  padron,
}: GeneracionPreparada): Promise<{
  etiquetas: string[];
  datos: Record<string, string>;
  pendientes: ReadonlySet<string>;
}> {
  const item = items[0];
  const resuelta = item && (await resolverPlantillaDocx(item.tipo, item.etapaBase, numTesistas));
  if (resuelta) {
    const etiquetas = etiquetasDeDocx(resuelta.buffer);
    const datos = datosDelFormato(item.tipo, etiquetas, datosBase, padron);
    const { pendientes } = procesarDocxBuffer(resuelta.buffer, datos);
    return { etiquetas, datos, pendientes: new Set(pendientes) };
  }
  // Formatos que el sistema redacta sin plantilla Word.
  const plantilla = item?.plantilla;
  if (!plantilla) return { etiquetas: [], datos: {}, pendientes: new Set() };
  const { pendientes } = renderizarPlantilla(plantilla, datosBase);
  return {
    etiquetas: etiquetasDePlantilla(plantilla, datosBase),
    datos: datosBase,
    pendientes: new Set(pendientes),
  };
}

/**
 * Campos de «Editar datos»: todas las etiquetas del formato, también las que ya
 * tienen dato, con el valor que saldría si se generara ahora.
 */
export class ListarCamposUseCase {
  async execute(
    expedienteId: string,
    etapa: EtapaPlantilla,
    tipo: string,
    actor: { esAdmin: boolean },
    ahora = new Date(),
  ): Promise<Result<CamposDocumentoDTO, DomainError>> {
    const preparada = await prepararGeneracion(expedienteId, etapa, ahora, tipo);
    if (!preparada.ok) return preparada;
    const { etiquetas, datos, pendientes } = await etiquetasDelFormato(preparada.value);
    const contexto = {
      tipo,
      esAdmin: actor.esAdmin,
      vinculados: await tiposVinculados(expedienteId),
      sustentacionProgramada: preparada.value.sustentacionProgramada,
    };
    return ok({
      tipo,
      campos: etiquetas.map((clave) => ({
        clave,
        valor: datos[clave] ?? "",
        pendiente: estaPendiente(clave, pendientes),
        destino: destinoDeEtiqueta(clave, contexto),
      })),
    });
  }
}
