/**
 * Autoridades: asesores, co-asesores, presidentes y secretarios en una sola
 * opción del menú, con una pestaña por padrón (antes eran 4 páginas).
 */
import { VistasConPestanas } from "../components/domain/vistas-con-pestanas.js";
import { AsesoresPage } from "./asesores.js";
import { CoasesoresPage } from "./coasesores.js";
import { PresidentesPage } from "./presidentes.js";
import { SecretariosPage } from "./secretarios.js";

const VISTAS = [
  { valor: "asesores", etiqueta: "Asesores", contenido: () => <AsesoresPage /> },
  { valor: "coasesores", etiqueta: "Co-asesores", contenido: () => <CoasesoresPage /> },
  { valor: "presidentes", etiqueta: "Presidentes", contenido: () => <PresidentesPage /> },
  { valor: "secretarios", etiqueta: "Secretarios", contenido: () => <SecretariosPage /> },
] as const;

export function AutoridadesPage() {
  return <VistasConPestanas activo="/autoridades" vistas={VISTAS} />;
}
