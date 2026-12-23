/**
 * Autoridades: asesores, co-asesores, presidentes, secretarios y el padrón de
 * jurados (sorteo E3) en una sola opción del menú, con una pestaña por padrón.
 */
import { VistasConPestanas } from "../components/domain/vistas-con-pestanas.js";
import { AsesoresPage } from "./asesores.js";
import { CoasesoresPage } from "./coasesores.js";
import { JuradosPadronPage } from "./jurados-padron.js";
import { PresidentesPage } from "./presidentes.js";
import { SecretariosPage } from "./secretarios.js";

const VISTAS = [
  { valor: "asesores", etiqueta: "Asesores", contenido: () => <AsesoresPage /> },
  { valor: "coasesores", etiqueta: "Co-asesores", contenido: () => <CoasesoresPage /> },
  { valor: "presidentes", etiqueta: "Presidentes", contenido: () => <PresidentesPage /> },
  { valor: "secretarios", etiqueta: "Secretarios", contenido: () => <SecretariosPage /> },
  { valor: "jurados", etiqueta: "Jurados (sorteo)", contenido: () => <JuradosPadronPage /> },
] as const;

export function AutoridadesPage() {
  return <VistasConPestanas activo="/autoridades" vistas={VISTAS} />;
}
