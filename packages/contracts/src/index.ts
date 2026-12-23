import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { alertasTallerContract } from "./alertas-taller.contract.js";
import { asesoresContract } from "./asesores.contract.js";
import { authContract } from "./auth.contract.js";
import { autoridadesContract } from "./autoridades.contract.js";
import { cierreContract } from "./cierre.contract.js";
import { configuracionContract } from "./configuracion.contract.js";
import { documentosContract } from "./documentos.contract.js";
import { encuestasTallerContract } from "./encuestas-taller.contract.js";
import { expedientesContract } from "./expedientes.contract.js";
import { fichaCierreContract } from "./ficha-cierre.contract.js";
import { formatosContract } from "./formatos.contract.js";
import { gruposDocumentosContract } from "./grupos-documentos.contract.js";
import { hitosContract } from "./hitos.contract.js";
import { juradosContract } from "./jurados.contract.js";
import { miTallerContract } from "./mi-taller.contract.js";
import { numeracionContract } from "./numeracion.contract.js";
import { pagosTallerContract } from "./pagos-taller.contract.js";
import { programasContract, programasGestionContract } from "./programas.contract.js";
import { proyectosContract } from "./proyectos.contract.js";
import { seguimientoContract } from "./seguimiento.contract.js";
import { seguridadContract } from "./seguridad.contract.js";
import { sesionesContract } from "./sesiones.contract.js";
import { solicitudesContract } from "./solicitudes.contract.js";
import { tallerConfiguracionContract } from "./taller-configuracion.contract.js";
import { talleresContract } from "./talleres.contract.js";
import { tesistasContract } from "./tesistas.contract.js";
import { usuariosContract } from "./usuarios.contract.js";

const c = initContract();

const healthContract = c.router({
  health: {
    method: "GET",
    path: "/api/health",
    responses: { 200: z.object({ ok: z.literal(true), version: z.string() }) },
    summary: "Healthcheck",
  },
});

/**
 * Tipo explícito: con todos los módulos, el tipo inferido del router supera
 * el límite que TypeScript puede serializar en las declaraciones (TS7056).
 */
export interface AppContract {
  expedientes: typeof expedientesContract;
  solicitudes: typeof solicitudesContract;
  auth: typeof authContract;
  documentos: typeof documentosContract;
  talleres: typeof talleresContract;
  proyectos: typeof proyectosContract;
  sesiones: typeof sesionesContract;
  hitos: typeof hitosContract;
  miTaller: typeof miTallerContract;
  encuestasTaller: typeof encuestasTallerContract;
  alertasTaller: typeof alertasTallerContract;
  fichaCierre: typeof fichaCierreContract;
  pagosTaller: typeof pagosTallerContract;
  asesores: typeof asesoresContract;
  autoridades: typeof autoridadesContract;
  tesistas: typeof tesistasContract;
  usuarios: typeof usuariosContract;
  seguridad: typeof seguridadContract;
  seguimiento: typeof seguimientoContract;
  cierre: typeof cierreContract;
  jurados: typeof juradosContract;
  configuracion: typeof configuracionContract;
  tallerConfiguracion: typeof tallerConfiguracionContract;
  programas: typeof programasContract;
  programasGestion: typeof programasGestionContract;
  formatos: typeof formatosContract;
  numeracion: typeof numeracionContract;
  gruposDocumentos: typeof gruposDocumentosContract;
  health: (typeof healthContract)["health"];
}

export const appContract: AppContract = c.router({
  expedientes: expedientesContract,
  solicitudes: solicitudesContract,
  auth: authContract,
  documentos: documentosContract,
  talleres: talleresContract,
  proyectos: proyectosContract,
  sesiones: sesionesContract,
  hitos: hitosContract,
  miTaller: miTallerContract,
  encuestasTaller: encuestasTallerContract,
  alertasTaller: alertasTallerContract,
  fichaCierre: fichaCierreContract,
  pagosTaller: pagosTallerContract,
  asesores: asesoresContract,
  autoridades: autoridadesContract,
  tesistas: tesistasContract,
  usuarios: usuariosContract,
  seguridad: seguridadContract,
  seguimiento: seguimientoContract,
  cierre: cierreContract,
  jurados: juradosContract,
  configuracion: configuracionContract,
  tallerConfiguracion: tallerConfiguracionContract,
  programas: programasContract,
  programasGestion: programasGestionContract,
  formatos: formatosContract,
  numeracion: numeracionContract,
  gruposDocumentos: gruposDocumentosContract,
  health: healthContract.health,
});

export * from "./alertas-taller.contract.js";
export * from "./analisis-documental.js";
export * from "./api-conventions.js";
export * from "./asesores.contract.js";
export * from "./auth.contract.js";
export * from "./autoridades.contract.js";
export * from "./catalogo-formatos.js";
export * from "./cierre.contract.js";
export * from "./configuracion.contract.js";
export * from "./dashboard-taller.contract.js";
export * from "./documentos.contract.js";
export * from "./encuestas-taller.contract.js";
export * from "./enums.js";
export * from "./expedientes.contract.js";
export * from "./ficha-cierre.contract.js";
export * from "./formatos.contract.js";
export * from "./grupos-documentos.contract.js";
export * from "./hitos.contract.js";
export * from "./jurados.contract.js";
export * from "./mi-taller.contract.js";
export * from "./notificaciones.contract.js";
export * from "./numeracion.contract.js";
export * from "./pagos-taller.contract.js";
export * from "./programas.contract.js";
export * from "./proyectos.contract.js";
export * from "./reportes.contract.js";
export * from "./seguimiento.contract.js";
export * from "./seguridad.contract.js";
export * from "./sesiones.contract.js";
export * from "./solicitudes.contract.js";
export * from "./taller-configuracion.contract.js";
export * from "./talleres.contract.js";
export * from "./tesistas.contract.js";
export * from "./usuarios.contract.js";
