import type { RolPersonal } from "@pis/contracts";
import { ROLES_PERSONAL } from "@pis/domain/dist/seguridad/cuentas.js";
import {
  KeyRound,
  Lock,
  Mail,
  Plus,
  RotateCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  UserX,
} from "lucide-react";
import { useState } from "react";
import { ApiError } from "../api/errores.js";
import { useSession } from "../api/session.js";
import {
  type UsuarioDTO,
  useCrearUsuario,
  useDesbloquearUsuario,
  useEditarUsuario,
  useEnviarAcceso,
  useUsuarios,
} from "../api/usuarios.js";
import { AccesosFallidosDialogo } from "../components/domain/usuarios/accesos-fallidos-dialogo.js";
import {
  accionesCuenta,
  ETIQUETA_ESTADO,
  ETIQUETA_ROL,
  esPersonal,
  filtrarUsuarios,
  textoUltimoAcceso,
} from "../components/domain/usuarios/usuarios-vista.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Button } from "../components/ui/button.js";
import { ConfirmDialog } from "../components/ui/confirm-dialog.js";
import { DataTable } from "../components/ui/data-table.js";
import { Dialogo } from "../components/ui/dialog.js";
import { controlClase, Field } from "../components/ui/field.js";
import { type ItemMenuAcciones, MenuAcciones } from "../components/ui/menu-acciones.js";
import { PageHeader } from "../components/ui/page-header.js";
import { Select } from "../components/ui/select.js";
import { StatCard } from "../components/ui/stat-card.js";
import { StatusBadge } from "../components/ui/status-badge.js";
import { useToast } from "../components/ui/toast.js";
import { cn } from "../utils/cn.js";

/**
 * Usuarios (solo administración): alta del personal, activar/desactivar,
 * desbloquear, cambio de rol o correo y envío de enlaces de acceso. Las cuentas no se
 * borran; tesistas y asesores nacen en sus flujos. El servidor revalida todo.
 */

const AYUDA_ROL: Record<RolPersonal, string> = {
  ADMIN_FIPS: "Acceso completo al sistema, incluida esta página",
  SECRETARIA: "Mismos permisos que Administración",
  DECANO: "Consulta y firma; no administra el sistema",
};

type Pendiente =
  | { tipo: "alternar"; usuario: UsuarioDTO }
  | { tipo: "rol"; usuario: UsuarioDTO }
  | { tipo: "correo"; usuario: UsuarioDTO }
  | null;

export function UsuariosPage() {
  const query = useUsuarios();
  const { sesion } = useSession();
  const [nuevo, setNuevo] = useState(false);
  const [verFallidos, setVerFallidos] = useState(false);
  const [pendiente, setPendiente] = useState<Pendiente>(null);
  const [texto, setTexto] = useState("");
  const [rol, setRol] = useState("");
  const [estado, setEstado] = useState("");
  const items = query.data ?? [];
  const filas = filtrarUsuarios(items, { texto, rol, estado });

  return (
    <AppShell activo="/usuarios">
      <PageHeader
        titulo="Usuarios"
        descripcion="Cuentas de acceso al sistema. Registra al personal, envía enlaces de acceso y desbloquea o desactiva cuentas. Ninguna cuenta se borra."
        acciones={
          <span className="flex flex-wrap gap-2">
            <Button variante="contorno" onClick={() => setVerFallidos(true)} type="button">
              <ShieldAlert size={15} />
              Accesos fallidos
            </Button>
            <Button variante="contorno" onClick={() => void query.refetch()} type="button">
              <RotateCw size={15} />
              RECARGAR
            </Button>
            <Button variante="oscuro" onClick={() => setNuevo(true)} type="button">
              <Plus size={16} />
              Nuevo usuario
            </Button>
          </span>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          etiqueta="Cuentas"
          valor={items.length}
          icono={<Users size={20} />}
          acento="bg-navy-950"
        />
        <StatCard
          etiqueta="Personal activo"
          valor={items.filter((u) => esPersonal(u.rol) && u.activo).length}
          icono={<ShieldCheck size={20} />}
          acento="bg-verde-inst-700"
        />
        <StatCard
          etiqueta="Sin activar"
          valor={items.filter((u) => u.estado === "SIN_ACTIVAR").length}
          icono={<KeyRound size={20} />}
          acento="bg-dorado-500"
        />
        <StatCard
          etiqueta="Bloqueadas"
          valor={items.filter((u) => u.estado === "BLOQUEADA").length}
          icono={<Lock size={20} />}
          acento="bg-red-700"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_200px_200px] sm:items-end">
        <Field etiqueta="Buscar">
          <span className="relative block">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grafito-600"
              aria-hidden
            />
            <input
              aria-label="Buscar usuario"
              className={cn(controlClase, "h-9 pl-9")}
              placeholder="Nombre, DNI o correo…"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
            />
          </span>
        </Field>
        <Select label="ROL" value={rol} onChange={setRol}>
          <option value="">Todos</option>
          <option value="PERSONAL">Personal administrativo</option>
          {Object.entries(ETIQUETA_ROL).map(([clave, etiqueta]) => (
            <option key={clave} value={clave}>
              {etiqueta}
            </option>
          ))}
        </Select>
        <Select label="ESTADO" value={estado} onChange={setEstado}>
          <option value="">Todos</option>
          {Object.entries(ETIQUETA_ESTADO).map(([clave, etiqueta]) => (
            <option key={clave} value={clave}>
              {etiqueta}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        cargando={query.isPending}
        vacio={
          items.length === 0
            ? "Aún no hay cuentas registradas."
            : "Ninguna cuenta coincide con los filtros."
        }
        columnas={[
          {
            encabezado: "Usuario",
            celda: (u) => (
              <span>
                <span className="font-medium">
                  {u.nombres} {u.apellidos}
                </span>
                {u.id === sesion?.userId && (
                  <span className="ml-1.5 text-xs font-semibold text-navy-800">(tú)</span>
                )}
                <br />
                <span className="text-xs tabular-nums text-grafito-600">
                  DNI {u.dni} · {u.email}
                </span>
              </span>
            ),
          },
          { encabezado: "Rol", celda: (u) => ETIQUETA_ROL[u.rol] },
          {
            encabezado: "Estado",
            celda: (u) => (
              <span>
                <StatusBadge estado={u.estado} etiqueta={ETIQUETA_ESTADO[u.estado]} />
                {u.bloqueadoHasta && (
                  <span className="mt-0.5 block text-[11px] text-grafito-600">
                    hasta{" "}
                    {new Date(u.bloqueadoHasta).toLocaleTimeString("es-PE", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </span>
            ),
          },
          {
            encabezado: "Último acceso",
            celda: (u) => (
              <span className="text-xs text-grafito-600">{textoUltimoAcceso(u.ultimoAcceso)}</span>
            ),
          },
          {
            encabezado: "Acciones",
            clase: "text-right",
            celda: (u) => (
              <Acciones
                usuario={u}
                actorId={sesion?.userId ?? ""}
                onAlternar={() => setPendiente({ tipo: "alternar", usuario: u })}
                onCambiarRol={() => setPendiente({ tipo: "rol", usuario: u })}
                onCambiarCorreo={() => setPendiente({ tipo: "correo", usuario: u })}
              />
            ),
          },
        ]}
        filas={filas}
      />

      {verFallidos && <AccesosFallidosDialogo onCerrar={() => setVerFallidos(false)} />}
      {nuevo && <NuevoUsuarioDialogo onCerrar={() => setNuevo(false)} />}
      {pendiente?.tipo === "alternar" && (
        <ConfirmarAlternar usuario={pendiente.usuario} onCerrar={() => setPendiente(null)} />
      )}
      {pendiente?.tipo === "rol" && (
        <CambiarRolDialogo usuario={pendiente.usuario} onCerrar={() => setPendiente(null)} />
      )}
      {pendiente?.tipo === "correo" && (
        <CambiarCorreoDialogo usuario={pendiente.usuario} onCerrar={() => setPendiente(null)} />
      )}
    </AppShell>
  );
}

function mensajeDe(e: unknown, defecto: string): string {
  return e instanceof Error ? e.message : defecto;
}

function Acciones({
  usuario,
  actorId,
  onAlternar,
  onCambiarRol,
  onCambiarCorreo,
}: {
  usuario: UsuarioDTO;
  actorId: string;
  onAlternar: () => void;
  onCambiarRol: () => void;
  onCambiarCorreo: () => void;
}) {
  const avisar = useToast();
  const enviarAcceso = useEnviarAcceso();
  const desbloquear = useDesbloquearUsuario();
  const a = accionesCuenta(usuario, actorId);
  const nombre = `${usuario.nombres} ${usuario.apellidos}`;

  async function enviar(): Promise<void> {
    try {
      const r = await enviarAcceso.mutateAsync(usuario.id);
      avisar(
        r.tipo === "ACTIVACION"
          ? `Enlace de activación enviado a ${r.email}`
          : `Enlace para restablecer la clave enviado a ${r.email}`,
      );
    } catch (e) {
      avisar(mensajeDe(e, "No se pudo enviar el enlace"), "error");
    }
  }

  async function quitarBloqueo(): Promise<void> {
    try {
      await desbloquear.mutateAsync(usuario.id);
      avisar(`${nombre} puede volver a iniciar sesión`);
    } catch (e) {
      avisar(mensajeDe(e, "No se pudo desbloquear"), "error");
    }
  }

  const items: ItemMenuAcciones[] = [
    {
      clave: "acceso",
      etiqueta: a.enviarAcceso.etiqueta,
      icono: <KeyRound size={14} />,
      onSelect: () => void enviar(),
      deshabilitado: a.enviarAcceso.motivo !== null || enviarAcceso.isPending,
      ...(a.enviarAcceso.motivo ? { ayuda: a.enviarAcceso.motivo } : {}),
    },
  ];
  if (a.cambiarCorreo)
    items.push({
      clave: "correo",
      etiqueta: "Cambiar correo",
      icono: <Mail size={14} />,
      onSelect: onCambiarCorreo,
    });
  if (a.cambiarRol.visible)
    items.push({
      clave: "rol",
      etiqueta: "Cambiar rol",
      icono: <UserCog size={14} />,
      onSelect: onCambiarRol,
      deshabilitado: a.cambiarRol.motivo !== null,
      ...(a.cambiarRol.motivo ? { ayuda: a.cambiarRol.motivo } : {}),
    });
  items.push({
    clave: "alternar",
    etiqueta: a.alternarActivo.etiqueta === "Activar" ? "Activar cuenta" : "Desactivar cuenta",
    icono: a.alternarActivo.etiqueta === "Activar" ? <UserCheck size={14} /> : <UserX size={14} />,
    onSelect: onAlternar,
    deshabilitado: a.alternarActivo.motivo !== null,
    ...(a.alternarActivo.motivo ? { ayuda: a.alternarActivo.motivo } : {}),
  });

  return (
    <span className="flex items-center justify-end gap-1.5">
      {a.desbloquear && (
        <Button
          aria-label={`Desbloquear a ${nombre}`}
          tamano="sm"
          variante="contorno"
          disabled={desbloquear.isPending}
          onClick={() => void quitarBloqueo()}
          type="button"
        >
          Desbloquear
        </Button>
      )}
      <MenuAcciones etiqueta={`Acciones de ${nombre}`} items={items} />
    </span>
  );
}

function ConfirmarAlternar({ usuario, onCerrar }: { usuario: UsuarioDTO; onCerrar: () => void }) {
  const avisar = useToast();
  const editar = useEditarUsuario();
  const nombre = `${usuario.nombres} ${usuario.apellidos}`;
  const activar = !usuario.activo;

  async function confirmar(): Promise<void> {
    onCerrar();
    try {
      await editar.mutateAsync({ id: usuario.id, cambios: { activo: activar } });
      avisar(activar ? `${nombre}: cuenta activada` : `${nombre}: cuenta desactivada`);
    } catch (e) {
      avisar(mensajeDe(e, "No se pudo cambiar el estado"), "error");
    }
  }

  return (
    <ConfirmDialog
      titulo={activar ? `¿Activar la cuenta de ${nombre}?` : `¿Desactivar la cuenta de ${nombre}?`}
      mensaje={
        activar
          ? "Podrá volver a iniciar sesión con su clave. Si no la recuerda, envíale un enlace para restablecerla."
          : "No podrá iniciar sesión y se cerrarán sus sesiones abiertas. Su historial se conserva y puedes reactivarla cuando quieras."
      }
      confirmar={activar ? "Activar" : "Desactivar"}
      peligroso={!activar}
      onConfirmar={() => void confirmar()}
      onCancelar={onCerrar}
    />
  );
}

function CambiarRolDialogo({ usuario, onCerrar }: { usuario: UsuarioDTO; onCerrar: () => void }) {
  const avisar = useToast();
  const editar = useEditarUsuario();
  const inicial = esPersonal(usuario.rol) ? usuario.rol : "SECRETARIA";
  const [rol, setRol] = useState<RolPersonal>(inicial);

  async function guardar(): Promise<void> {
    try {
      await editar.mutateAsync({ id: usuario.id, cambios: { rol } });
      avisar(`${usuario.nombres} ${usuario.apellidos} ahora es ${ETIQUETA_ROL[rol]}`);
      onCerrar();
    } catch (e) {
      avisar(mensajeDe(e, "No se pudo cambiar el rol"), "error");
    }
  }

  return (
    <Dialogo
      abierto
      onAbierto={(v) => {
        if (!v) onCerrar();
      }}
      titulo={`Cambiar el rol de ${usuario.nombres} ${usuario.apellidos}`}
      descripcion="El cambio cierra sus sesiones abiertas: verá su nuevo menú al volver a entrar."
    >
      <div className="mt-4 space-y-4">
        <SelectorRol rol={rol} onCambiar={setRol} />
        <div className="flex justify-end gap-2">
          <Button variante="contorno" onClick={onCerrar} type="button">
            Cancelar
          </Button>
          <Button
            variante="oscuro"
            disabled={editar.isPending || rol === usuario.rol}
            onClick={() => void guardar()}
            type="button"
          >
            Guardar rol
          </Button>
        </div>
      </div>
    </Dialogo>
  );
}

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function CambiarCorreoDialogo({
  usuario,
  onCerrar,
}: {
  usuario: UsuarioDTO;
  onCerrar: () => void;
}) {
  const avisar = useToast();
  const editar = useEditarUsuario();
  const [email, setEmail] = useState(usuario.email);
  const [error, setError] = useState<string | undefined>();
  const limpio = email.trim().toLowerCase();
  const recibeEnlace = usuario.activo && !usuario.tieneClave;

  async function guardar(): Promise<void> {
    if (!CORREO_RE.test(limpio)) {
      setError("Escribe un correo válido");
      return;
    }
    try {
      const u = await editar.mutateAsync({ id: usuario.id, cambios: { email: limpio } });
      avisar(
        recibeEnlace
          ? `Correo actualizado. Enviamos el enlace para crear su clave a ${u.email}`
          : `Correo actualizado: ${u.email}`,
      );
      onCerrar();
    } catch (e) {
      setError(mensajeDe(e, "No se pudo cambiar el correo"));
    }
  }

  return (
    <Dialogo
      abierto
      onAbierto={(v) => {
        if (!v) onCerrar();
      }}
      titulo={`Cambiar el correo de ${usuario.nombres} ${usuario.apellidos}`}
      descripcion="Los enlaces enviados al correo anterior dejan de servir."
    >
      <div className="mt-4 space-y-4">
        <Field
          etiqueta="Correo *"
          error={error}
          ayuda={
            recibeEnlace
              ? "Aquí llegará un nuevo enlace para crear su clave"
              : "Con este correo inicia sesión y recibe los avisos"
          }
        >
          <input
            aria-label="Correo"
            className={cn(controlClase, "h-10", error && "border-red-400")}
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(undefined);
            }}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variante="contorno" onClick={onCerrar} type="button">
            Cancelar
          </Button>
          <Button
            variante="oscuro"
            disabled={editar.isPending || limpio === usuario.email}
            onClick={() => void guardar()}
            type="button"
          >
            Guardar correo
          </Button>
        </div>
      </div>
    </Dialogo>
  );
}

function SelectorRol({
  rol,
  onCambiar,
  error,
}: {
  rol: RolPersonal;
  onCambiar: (r: RolPersonal) => void;
  error?: string | undefined;
}) {
  return (
    <Field etiqueta="Rol *" error={error} ayuda={AYUDA_ROL[rol]}>
      <select
        aria-label="Rol"
        className={cn(controlClase, "h-10")}
        value={rol}
        onChange={(e) => {
          const v = e.target.value;
          if (esPersonal(v)) onCambiar(v);
        }}
      >
        {ROLES_PERSONAL.map((r) => (
          <option key={r} value={r}>
            {ETIQUETA_ROL[r]}
          </option>
        ))}
      </select>
    </Field>
  );
}

type CamposAlta = Partial<
  Record<"dni" | "nombres" | "apellidoPaterno" | "apellidoMaterno" | "email" | "rol", string>
>;

const VACIO = { dni: "", nombres: "", apellidoPaterno: "", apellidoMaterno: "", email: "" };

/** Mismas reglas que el servidor (validarAltaPersonal), para avisar antes de enviar. */
function validarAlta(f: typeof VACIO): CamposAlta {
  const e: CamposAlta = {};
  if (!/^\d{8}$/.test(f.dni.trim())) e.dni = "El DNI tiene 8 dígitos";
  if (f.nombres.trim().length < 2) e.nombres = "Escribe los nombres";
  if (f.apellidoPaterno.trim().length < 2) e.apellidoPaterno = "Escribe el apellido paterno";
  if (!CORREO_RE.test(f.email.trim())) e.email = "Escribe un correo válido";
  return e;
}

function NuevoUsuarioDialogo({ onCerrar }: { onCerrar: () => void }) {
  const avisar = useToast();
  const crear = useCrearUsuario();
  const [f, setF] = useState(VACIO);
  const [rol, setRol] = useState<RolPersonal>("SECRETARIA");
  const [errores, setErrores] = useState<CamposAlta>({});

  const cambiar = (campo: keyof typeof VACIO, valor: string) => {
    setF({ ...f, [campo]: valor });
    setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  async function guardar(): Promise<void> {
    const locales = validarAlta(f);
    setErrores(locales);
    if (Object.keys(locales).length > 0) return;
    try {
      const u = await crear.mutateAsync({
        dni: f.dni.trim(),
        nombres: f.nombres,
        apellidoPaterno: f.apellidoPaterno,
        apellidoMaterno: f.apellidoMaterno,
        email: f.email,
        rol,
      });
      avisar(`Cuenta creada. Enviamos el enlace para crear su clave a ${u.email}`);
      onCerrar();
    } catch (e) {
      if (e instanceof ApiError) setErrores(e.campos as CamposAlta);
      avisar(mensajeDe(e, "No se pudo crear la cuenta"), "error");
    }
  }

  return (
    <Dialogo
      abierto
      onAbierto={(v) => {
        if (!v) onCerrar();
      }}
      titulo="Nuevo usuario del personal"
      descripcion="Recibirá en su correo un enlace (válido 72 horas) para crear su clave. Tesistas y asesores no se crean aquí: nacen en Mesa de Partes y en Asesores."
      ancho="max-w-2xl"
    >
      <div className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field etiqueta="DNI *" error={errores.dni}>
            <input
              aria-label="DNI"
              className={cn(controlClase, "h-10", errores.dni && "border-red-400")}
              inputMode="numeric"
              maxLength={8}
              value={f.dni}
              onChange={(e) => cambiar("dni", e.target.value.replace(/\D/g, ""))}
            />
          </Field>
          <Field etiqueta="Correo *" error={errores.email} ayuda="Aquí llega el enlace de acceso">
            <input
              aria-label="Correo"
              className={cn(controlClase, "h-10", errores.email && "border-red-400")}
              placeholder="nombre@unsa.edu.pe"
              type="email"
              value={f.email}
              onChange={(e) => cambiar("email", e.target.value)}
            />
          </Field>
          <Field etiqueta="Nombres *" error={errores.nombres}>
            <input
              aria-label="Nombres"
              className={cn(controlClase, "h-10", errores.nombres && "border-red-400")}
              value={f.nombres}
              onChange={(e) => cambiar("nombres", e.target.value)}
            />
          </Field>
          <Field
            etiqueta="Apellido paterno *"
            ayuda="Si es compuesto, escríbelo completo aquí."
            error={errores.apellidoPaterno}
          >
            <input
              aria-label="Apellido paterno"
              className={cn(controlClase, "h-10", errores.apellidoPaterno && "border-red-400")}
              value={f.apellidoPaterno}
              onChange={(e) => cambiar("apellidoPaterno", e.target.value)}
            />
          </Field>
          <Field etiqueta="Apellido materno" error={errores.apellidoMaterno}>
            <input
              aria-label="Apellido materno"
              className={cn(controlClase, "h-10", errores.apellidoMaterno && "border-red-400")}
              value={f.apellidoMaterno}
              onChange={(e) => cambiar("apellidoMaterno", e.target.value)}
            />
          </Field>
        </div>
        <SelectorRol rol={rol} onCambiar={setRol} error={errores.rol} />
        <div className="flex justify-end gap-2">
          <Button variante="contorno" onClick={onCerrar} type="button">
            Cancelar
          </Button>
          <Button
            variante="oscuro"
            disabled={crear.isPending}
            onClick={() => void guardar()}
            type="button"
          >
            Crear cuenta
          </Button>
        </div>
      </div>
    </Dialogo>
  );
}
