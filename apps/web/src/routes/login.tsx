import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, GraduationCap, LockKeyhole } from "lucide-react";
import { useId, useState } from "react";
import { destinoPorRol, destinoTallerPorRol } from "../api/auth.js";
import { useSession } from "../api/session.js";
import { BotonGoogle } from "../components/domain/boton-google.js";
import { Button } from "../components/ui/button.js";
import { controlClase, Field } from "../components/ui/field.js";
import { useTituloPagina } from "../utils/titulo-pagina.js";

/** Ingreso general: cada rol va a su panel. */
export function LoginPage() {
  return <FormularioIngreso destino={destinoPorRol} />;
}

/** Ingreso del Taller de Titulación: mismas cuentas, cada rol va a su taller. */
export function IngresoTallerPage() {
  return <FormularioIngreso destino={destinoTallerPorRol} taller />;
}

/**
 * §3 Login: identidad UNSA/FIPS + acceso (clave o Google institucional) +
 * error controlado + navegación por rol.
 */
function FormularioIngreso({
  destino,
  taller = false,
}: {
  destino: (rol: string) => string;
  taller?: boolean;
}) {
  useTituloPagina(taller ? "Taller de Titulación" : "Iniciar sesión");
  const { entrar, entrarConGoogle, sesion } = useSession();
  const navigate = useNavigate();
  const [identificador, setIdentificador] = useState("");
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idUsuario = useId();
  const idClave = useId();

  if (sesion) {
    void navigate({ to: destino(sesion.rol) });
    return null;
  }

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (cargando) return;
    setError(null);
    setCargando(true);
    try {
      const s = await entrar(identificador.trim(), password);
      void navigate({ to: destino(s.rol) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión");
    } finally {
      setCargando(false);
    }
  }

  async function onGoogle(idToken: string): Promise<void> {
    if (cargando) return;
    setError(null);
    setCargando(true);
    try {
      const s = await entrarConGoogle(idToken);
      void navigate({ to: destino(s.rol) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión con Google");
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="login-fondo flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center text-white">
          <div
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-dorado-500 bg-white/5 shadow-flotante"
            aria-hidden
          >
            <GraduationCap size={30} className="text-dorado-500" />
          </div>
          <p className="mt-3 text-[11px] font-semibold tracking-[0.18em] text-navy-100 uppercase">
            Universidad Nacional de San Agustín
          </p>
          <p className="mt-0.5 text-xs text-navy-100/80">
            Facultad de Ingeniería de Producción y Servicios
          </p>
          <div className="mx-auto mt-3 h-px w-24 bg-dorado-500/70" aria-hidden />
          <h1 className="mt-3 text-xl font-bold tracking-wide">
            {taller ? "TALLER DE TITULACIÓN" : "SISTEMA DE TITULACIÓN"}
          </h1>
          <p className="mt-0.5 text-xs text-navy-100">
            Segunda Especialidad · Acceso institucional
          </p>
        </div>
        <form
          aria-label={taller ? "Ingresar al Taller de Titulación" : "Iniciar sesión"}
          className="space-y-4 rounded-2xl bg-white p-6 shadow-flotante"
          onSubmit={(e) => {
            void onSubmit(e);
          }}
        >
          <Field etiqueta="Usuario" htmlFor={idUsuario}>
            <input
              autoComplete="username"
              className={controlClase}
              id={idUsuario}
              placeholder="DNI, CUI o correo"
              value={identificador}
              onChange={(e) => setIdentificador(e.target.value)}
            />
          </Field>
          <Field etiqueta="Contraseña" htmlFor={idClave}>
            <input
              autoComplete="current-password"
              className={controlClase}
              id={idClave}
              placeholder="Ingrese su contraseña"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && (
            <p
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-800"
              role="alert"
            >
              {error}
            </p>
          )}
          <Button
            className="w-full"
            disabled={cargando || !identificador || !password}
            tamano="lg"
            type="submit"
          >
            <LockKeyhole size={16} />
            {cargando ? "Validando credenciales…" : "Ingresar"}
          </Button>
          <BotonGoogle
            deshabilitado={cargando}
            onCredencial={(t) => {
              void onGoogle(t);
            }}
          />
          <p className="text-center text-xs">
            <Link className="font-semibold text-navy-800 hover:underline" to="/restablecer">
              ¿Primera vez u olvidaste tu clave?
            </Link>
          </p>
        </form>
        <div className="mt-5 flex flex-col items-center gap-2.5 text-sm">
          <Link
            className="font-semibold text-dorado-500 hover:underline"
            to={taller ? "/login" : "/ingreso-taller"}
          >
            {taller ? "Ir al ingreso general" : "Ingresar al Taller de Titulación"}
          </Link>
          <Link
            className="inline-flex items-center gap-1.5 text-navy-100 hover:text-white hover:underline"
            to="/"
          >
            <ArrowLeft size={14} aria-hidden /> Volver a la página principal
          </Link>
        </div>
        <p className="mt-3 text-center text-[11px] text-navy-100/70">
          Uso institucional · Segunda Especialidad FIPS — UNSA
        </p>
      </div>
    </main>
  );
}
