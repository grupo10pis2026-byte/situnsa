/**
 * Reportes y alertas del taller: el dashboard (resumen) y las alertas y
 * reportes en una sola opción del menú, como pestañas (antes eran 2 páginas).
 */
import { VistasConPestanas } from "../components/domain/vistas-con-pestanas.js";
import { DashboardTallerPage } from "./dashboard-taller.js";
import { ReportesTallerPage } from "./reportes-taller.js";

const VISTAS = [
  { valor: "dashboard", etiqueta: "Dashboard", contenido: () => <DashboardTallerPage /> },
  { valor: "alertas", etiqueta: "Alertas y reportes", contenido: () => <ReportesTallerPage /> },
] as const;

export function ReportesYAlertasPage() {
  return <VistasConPestanas activo="/reportes-taller" vistas={VISTAS} />;
}
