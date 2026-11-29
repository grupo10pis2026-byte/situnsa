import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { authContract } from "./auth.contract.js";
import { autoridadesContract } from "./autoridades.contract.js";
import { cierreContract } from "./cierre.contract.js";
import { configuracionContract } from "./configuracion.contract.js";
import { documentosContract } from "./documentos.contract.js";
import { expedientesContract } from "./expedientes.contract.js";
import { formatosContract } from "./formatos.contract.js";
import { gruposContract, reportesContract } from "./grupos-pagos.contract.js";
import { numeracionContract } from "./numeracion.contract.js";
import { programasContract } from "./programas.contract.js";
import { seguimientoContract } from "./seguimiento.contract.js";
import { seguridadContract } from "./seguridad.contract.js";
import { sesionesContract } from "./sesiones.contract.js";
import { solicitudesContract } from "./solicitudes.contract.js";
import { tallerAvancesContract } from "./taller-avances.contract.js";
import { asesoresContract, talleresContract } from "./talleres.contract.js";
import { tesistasContract } from "./tesistas.contract.js";

const c = initContract();

export const appContract = c.router({
  expedientes: expedientesContract,
  solicitudes: solicitudesContract,
  auth: authContract,
  documentos: documentosContract,
  talleres: talleresContract,
  asesores: asesoresContract,
  autoridades: autoridadesContract,
  tesistas: tesistasContract,
  seguridad: seguridadContract,
  seguimiento: seguimientoContract,
  grupos: gruposContract,
  sesiones: sesionesContract,
  tallerAvances: tallerAvancesContract,
  reportes: reportesContract,
  cierre: cierreContract,
  configuracion: configuracionContract,
  programas: programasContract,
  formatos: formatosContract,
  numeracion: numeracionContract,
  health: {
    method: "GET",
    path: "/api/health",
    responses: { 200: z.object({ ok: z.literal(true), version: z.string() }) },
    summary: "Healthcheck",
  },
});

export * from "./analisis-documental.js";
export * from "./api-conventions.js";
export * from "./auth.contract.js";
export * from "./autoridades.contract.js";
export * from "./catalogo-formatos.js";
export * from "./cierre.contract.js";
export * from "./configuracion.contract.js";
export * from "./documentos.contract.js";
export * from "./enums.js";
export * from "./expedientes.contract.js";
export * from "./formatos.contract.js";
export * from "./grupos-pagos.contract.js";
export * from "./numeracion.contract.js";
export * from "./programas.contract.js";
export * from "./reportes.contract.js";
export * from "./seguimiento.contract.js";
export * from "./seguridad.contract.js";
export * from "./sesiones.contract.js";
export * from "./solicitudes.contract.js";
export * from "./taller-avances.contract.js";
export * from "./talleres.contract.js";
export * from "./tesistas.contract.js";
