import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  redirect,
} from "@tanstack/react-router";
import { reintentarConsulta } from "./api/errores.js";
import { redirigirSiNoPuede, rolGuardado } from "./api/guard.js";
import { SessionProvider } from "./api/session.js";
import { ToastProvider } from "./components/ui/toast.js";
import { ActivarPage } from "./routes/activar.js";
import { AdminPage } from "./routes/admin.js";
import { AsesorPage } from "./routes/asesor.js";
import { AsesorPerfilPage } from "./routes/asesor-perfil.js";
import { AsesorTallerPage } from "./routes/asesor-taller.js";
import { AutoridadesPage } from "./routes/autoridades.js";
import { AyudaPage } from "./routes/ayuda.js";
import { ConfiguracionPage } from "./routes/configuracion.js";
import { EncuestaPage, EncuestasResultadosPage } from "./routes/encuesta.js";
import { ExpedienteDetallePage } from "./routes/expedientes.$id.js";
import { NuevoExpedientePage } from "./routes/expedientes-nuevo.js";
import { FormatosPage } from "./routes/formatos.js";
import { GruposDocumentosPage } from "./routes/grupos-documentos.js";
import { InscripcionesPage } from "./routes/inscripciones.js";
import { LandingPage } from "./routes/landing.js";
import { IngresoTallerPage, LoginPage } from "./routes/login.js";
import { MesaDePartesPage } from "./routes/mesa-de-partes.js";
import { MiTallerPage } from "./routes/mi-taller.js";
import { MiTramitePage } from "./routes/mi-tramite.js";
import { MisPagosPage } from "./routes/mis-pagos.js";
import { PagosTallerPage } from "./routes/pagos-taller.js";
import { ProgramasPage } from "./routes/programas.js";
import { PropuestasDocumentosPage } from "./routes/propuestas-documentos.js";
import { ProyectoEntregasPage } from "./routes/proyecto-entregas.js";
import { RegistroOficiosPage } from "./routes/registro-oficios.js";
import { ReportesYAlertasPage } from "./routes/reportes-alertas.js";
import { RestablecerPage } from "./routes/restablecer.js";
import { SolicitudDetallePage } from "./routes/solicitudes.$id.js";
import { SolicitudesPage } from "./routes/solicitudes.js";
import { SorteosPage } from "./routes/sorteos.js";
import { TallerDetallePage } from "./routes/taller-detalle.js";
import { TalleresPage } from "./routes/talleres-asesores.js";
import { TallerEditarPage, TalleresNuevoPage } from "./routes/talleres-nuevo.js";
import { TesistasPage } from "./routes/tesistas.js";
import { UsuariosPage } from "./routes/usuarios.js";

const rootRoute = createRootRoute();

/**
 * Rutas antiguas que ahora son una pestaña de otra página: redirigen
 * conservando la consulta (p. ej. ?tallerId=).
 */
function aPestana(destino: string, vista: string) {
  return ({ location }: { location: { searchStr: string } }) => {
    const q = new URLSearchParams(location.searchStr);
    q.set("vista", vista);
    throw redirect({ href: `${destino}?${q.toString()}` });
  };
}

/** Guard de rol solo-UI (el servidor revalida): redirige según matriz. */
function guard(path: string) {
  return () => {
    const destino = redirigirSiNoPuede(rolGuardado(), path);
    if (destino) throw redirect({ to: destino });
  };
}
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => <LandingPage />,
});
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});
const ingresoTallerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ingreso-taller",
  component: IngresoTallerPage,
});
const activarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/activar",
  component: ActivarPage,
});
const restablecerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/restablecer",
  component: RestablecerPage,
});
const configuracionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/configuracion",
  beforeLoad: guard("/configuracion"),
  component: ConfiguracionPage,
});
const formatosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/formatos",
  beforeLoad: guard("/formatos"),
  component: FormatosPage,
});
const gruposDocumentosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/grupos-documentos",
  beforeLoad: guard("/grupos-documentos"),
  component: GruposDocumentosPage,
});
const propuestasDocumentosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/propuestas/documentos",
  beforeLoad: guard("/propuestas/documentos"),
  component: PropuestasDocumentosPage,
});
const registroOficiosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/registro-oficios",
  beforeLoad: guard("/registro-oficios"),
  component: RegistroOficiosPage,
});
const usuariosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/usuarios",
  beforeLoad: guard("/usuarios"),
  component: UsuariosPage,
});

const ayudaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ayuda",
  beforeLoad: guard("/ayuda"),
  component: AyudaPage,
});
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin",
  beforeLoad: guard("/admin"),
  component: AdminPage,
});
const miTramiteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mi-tramite",
  beforeLoad: guard("/mi-tramite"),
  component: MiTramitePage,
});
const asesorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/asesor",
  beforeLoad: guard("/asesor"),
  component: AsesorPage,
});
const nuevoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/expedientes/nuevo",
  beforeLoad: guard("/expedientes/nuevo"),
  component: NuevoExpedientePage,
});
const detalleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/expedientes/$id",
  beforeLoad: guard("/expedientes/x"),
  component: ExpedienteDetallePage,
});
const inscripcionesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/inscripciones",
  beforeLoad: guard("/inscripciones"),
  component: InscripcionesPage,
});
const talleresRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/talleres",
  beforeLoad: guard("/talleres"),
  component: TalleresPage,
});
const autoridadesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/autoridades",
  beforeLoad: guard("/autoridades"),
  component: AutoridadesPage,
});
const programasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/programas",
  beforeLoad: guard("/programas"),
  component: ProgramasPage,
});
const asesoresRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/asesores",
  beforeLoad: aPestana("/autoridades", "asesores"),
});
const presidentesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/presidentes",
  beforeLoad: aPestana("/autoridades", "presidentes"),
});
const secretariosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/secretarios",
  beforeLoad: aPestana("/autoridades", "secretarios"),
});
const sorteosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sorteos",
  beforeLoad: guard("/sorteos"),
  component: SorteosPage,
});
const juradosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/jurados",
  beforeLoad: aPestana("/autoridades", "jurados"),
});
const coasesoresRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/coasesores",
  beforeLoad: aPestana("/autoridades", "coasesores"),
});
const tesistasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tesistas",
  beforeLoad: guard("/tesistas"),
  component: TesistasPage,
});
const asesorPerfilRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/asesores/$id",
  beforeLoad: guard("/asesores/x"),
  component: function AsesorPerfilRouteWrapper() {
    const { id } = asesorPerfilRoute.useParams();
    return <AsesorPerfilPage id={id} />;
  },
});
const talleresNuevoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/talleres/nuevo",
  beforeLoad: guard("/talleres/nuevo"),
  component: TalleresNuevoPage,
});
const tallerEditarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/talleres/$id/editar",
  beforeLoad: guard("/talleres/x/editar"),
  component: function TallerEditarRouteWrapper() {
    const { id } = tallerEditarRoute.useParams();
    return <TallerEditarPage id={id} />;
  },
});
const tallerDetalleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/taller/$id",
  beforeLoad: guard("/taller/x"),
  component: function TallerDetalleRouteWrapper() {
    const { id } = tallerDetalleRoute.useParams();
    return <TallerDetallePage id={id} />;
  },
});
const proyectoEntregasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/proyectos/$id/entregas",
  beforeLoad: guard("/proyectos/x/entregas"),
  component: function ProyectoEntregasRouteWrapper() {
    const { id } = proyectoEntregasRoute.useParams();
    return <ProyectoEntregasPage id={id} />;
  },
});
const pagosTallerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/pagos-taller",
  beforeLoad: guard("/pagos-taller"),
  component: PagosTallerPage,
});
const misPagosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mis-pagos",
  beforeLoad: guard("/mis-pagos"),
  component: MisPagosPage,
});
const reportesTallerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reportes-taller",
  beforeLoad: guard("/reportes-taller"),
  component: ReportesYAlertasPage,
});
const dashboardTallerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dashboard-taller",
  beforeLoad: aPestana("/reportes-taller", "dashboard"),
});
const encuestaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/encuesta",
  beforeLoad: guard("/encuesta"),
  component: EncuestaPage,
});
const encuestasResultadosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/encuestas-resultados",
  beforeLoad: guard("/encuestas-resultados"),
  component: EncuestasResultadosPage,
});
const asesorTallerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/asesor/taller",
  beforeLoad: guard("/asesor/taller"),
  component: AsesorTallerPage,
});
const miTallerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mi-taller",
  beforeLoad: guard("/mi-taller"),
  component: MiTallerPage,
});
const mesaDePartesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mesa-de-partes",
  component: MesaDePartesPage,
});
const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/landing",
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
});
const solicitudesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/solicitudes",
  beforeLoad: guard("/solicitudes"),
  component: SolicitudesPage,
});
const solicitudDetalleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/solicitudes/$id",
  beforeLoad: guard("/solicitudes/x"),
  component: SolicitudDetallePage,
});
const routeTree = rootRoute.addChildren([
  ayudaRoute,
  usuariosRoute,
  indexRoute,
  loginRoute,
  ingresoTallerRoute,
  activarRoute,
  restablecerRoute,
  configuracionRoute,
  formatosRoute,
  gruposDocumentosRoute,
  propuestasDocumentosRoute,
  registroOficiosRoute,
  adminRoute,
  solicitudesRoute,
  solicitudDetalleRoute,
  mesaDePartesRoute,
  landingRoute,
  miTramiteRoute,
  asesorRoute,
  nuevoRoute,
  detalleRoute,
  inscripcionesRoute,
  talleresRoute,
  autoridadesRoute,
  programasRoute,
  asesoresRoute,
  presidentesRoute,
  secretariosRoute,
  juradosRoute,
  sorteosRoute,
  coasesoresRoute,
  tesistasRoute,
  asesorPerfilRoute,
  talleresNuevoRoute,
  tallerEditarRoute,
  tallerDetalleRoute,
  proyectoEntregasRoute,
  pagosTallerRoute,
  misPagosRoute,
  reportesTallerRoute,
  dashboardTallerRoute,
  encuestaRoute,
  encuestasResultadosRoute,
  asesorTallerRoute,
  miTallerRoute,
]);

const router = createRouter({ routeTree });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// INC-07: un 403/404 no se reintenta (antes la vista quedaba "cargando" varios segundos).
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: reintentarConsulta } },
});

export function App() {
  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}
