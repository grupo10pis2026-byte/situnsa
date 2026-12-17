import { Compass } from "lucide-react";
import {
  PASOS_ADMINISTRACION,
  PREGUNTAS_FRECUENTES,
} from "../components/domain/tutorial/pasos-administracion.js";
import { useTutorial } from "../components/domain/tutorial/tutorial.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Acordeon, AcordeonItem } from "../components/ui/accordion.js";
import { Button } from "../components/ui/button.js";
import { Card, CardEncabezado } from "../components/ui/card.js";
import { PageHeader } from "../components/ui/page-header.js";
import { ContenidoPaso } from "../components/ui/recorrido-guiado.js";

/** Ayuda de la administración: el tutorial guiado y la misma guía por escrito. */
export function AyudaPage() {
  return (
    <AppShell activo="/ayuda">
      <ContenidoAyuda />
    </AppShell>
  );
}

function ContenidoAyuda() {
  // Dentro del AppShell: el proveedor del tutorial ya está montado.
  const tutorial = useTutorial();
  // La bienvenida y el paso «Ayuda» solo tienen sentido dentro del recorrido.
  const guia = PASOS_ADMINISTRACION.filter((p) => p.id !== "bienvenida" && p.id !== "ayuda");
  return (
    <>
      <PageHeader
        titulo="Ayuda"
        descripcion="Guía de uso del sistema para la administración."
        acciones={
          <Button onClick={tutorial.iniciar}>
            <Compass size={16} /> Ver tutorial guiado
          </Button>
        }
      />
      <Card>
        <CardEncabezado
          titulo="Guía por secciones del menú"
          descripcion="Lo mismo que muestra el tutorial guiado, para consultarlo cuando quiera."
        />
        <div className="p-4 md:p-5">
          <Acordeon>
            {guia.map((p) => (
              <AcordeonItem key={p.id} titulo={p.titulo} value={p.id}>
                <ContenidoPaso paso={p} />
              </AcordeonItem>
            ))}
          </Acordeon>
        </div>
      </Card>
      <Card>
        <CardEncabezado titulo="Preguntas frecuentes" />
        <div className="p-4 md:p-5">
          <Acordeon>
            {PREGUNTAS_FRECUENTES.map((f) => (
              <AcordeonItem key={f.pregunta} titulo={f.pregunta} value={f.pregunta}>
                <ContenidoPaso paso={{ resumen: f.respuesta }} />
              </AcordeonItem>
            ))}
          </Acordeon>
        </div>
      </Card>
    </>
  );
}
