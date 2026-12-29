import "../config/cargar-env.js";
import { readFileSync } from "node:fs";
import { ClaveNuevaSchema, RolUsuarioSchema } from "@pis/contracts";
import { db, pool, usuarios } from "@pis/db";
import {
  type DatosPersonal,
  DomainError,
  fail,
  ok,
  type Result,
  validarAltaPersonal,
} from "@pis/domain";
import { eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { DrizzleUnitOfWork } from "../infra/db/unit-of-work.js";
import { hashearClave } from "../modules/auth/hash.js";
import { asignarRol } from "../modules/seguridad/roles.repository.js";
import { ROLES_RBAC } from "../modules/usuarios/use-cases/usuarios.use-cases.js";

/**
 * Crea cuentas de cualquier rol con una clave inicial común, sin enviar correos.
 * Los datos se leen de un JSON y la clave de CLAVE_INICIAL: el repositorio es
 * público y ninguno de los dos debe versionarse (`var/` está ignorado).
 *
 *   CLAVE_INICIAL='…' pnpm --filter @pis/api crear-cuentas <ruta absoluta.json> [--aplicar]
 *
 * Sin `--aplicar` solo informa. Todo o nada: con un dato inválido no se crea
 * ninguna. Una cuenta que ya existe se omite y conserva su clave.
 */
const CuentasSchema = z
  .array(
    z.object({
      dni: z.string(),
      nombres: z.string(),
      apellidoPaterno: z.string(),
      apellidoMaterno: z.string().default(""),
      email: z.string(),
      rol: RolUsuarioSchema,
    }),
  )
  .min(1);

type RolCuenta = z.infer<typeof RolUsuarioSchema>;
type Cuenta = DatosPersonal & { rol: RolCuenta };

/** Roles RBAC de cada tipo de cuenta (mismo mapa que el seed de seguridad). */
const ROLES_POR_CUENTA: Record<RolCuenta, readonly string[]> = {
  ...ROLES_RBAC,
  ASESOR: ["ASESOR"],
  JURADO: ["JURADO"],
  TESISTA: ["TESISTA"],
  INVITADO: ["INVITADO"],
};

/** Valida todas las filas; muestra cada error con el correo al que pertenece. */
function validar(filas: Cuenta[]): Cuenta[] | null {
  const cuentas: Cuenta[] = [];
  let validas = true;
  for (const fila of filas) {
    // El rol ya lo validó el esquema. La regla del dominio solo admite personal:
    // se usa con un rol fijo para normalizar el resto de los datos.
    const r = validarAltaPersonal({ ...fila, rol: "DECANO" });
    if (r.ok) {
      cuentas.push({ ...r.value, rol: fila.rol });
      continue;
    }
    validas = false;
    for (const e of r.error.errores) console.error(`✘ ${fila.email} · ${e.campo}: ${e.mensaje}`);
  }
  return validas ? cuentas : null;
}

async function crear(
  cuentas: Cuenta[],
  clave: string,
  aplicar: boolean,
): Promise<Result<number, DomainError>> {
  return new DrizzleUnitOfWork(db).run(async (tx): Promise<Result<number, DomainError>> => {
    let creadas = 0;
    for (const c of cuentas) {
      const existentes = await tx
        .select({ dni: usuarios.dni, email: usuarios.email })
        .from(usuarios)
        .where(or(eq(usuarios.dni, c.dni), sql`lower(${usuarios.email}) = ${c.email}`));
      if (existentes.some((e) => e.dni === c.dni && e.email.toLowerCase() === c.email)) {
        console.log(`• ${c.email}: ya existe, se omite`);
        continue;
      }
      if (existentes.length > 0)
        return fail(
          new DomainError("DATOS_DUPLICADOS", `${c.email}: su DNI o su correo es de otra cuenta`),
        );
      creadas++;
      if (!aplicar) {
        console.log(`• ${c.email}: se crearía como ${c.rol}`);
        continue;
      }
      const [creada] = await tx
        .insert(usuarios)
        .values({ ...c, activo: true, passwordHash: hashearClave(clave) })
        .returning({ id: usuarios.id });
      if (!creada) return fail(new DomainError("VALIDACION_FALLIDA", `${c.email}: no se creó`));
      for (const rol of ROLES_POR_CUENTA[c.rol]) {
        if (!(await asignarRol(tx, creada.id, rol)))
          return fail(
            new DomainError("REQUISITO_PENDIENTE", `Falta el rol ${rol}: ejecuta db:seed:base`),
          );
      }
    }
    return ok(creadas);
  });
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const aplicar = args.includes("--aplicar");
  const ruta = args.find((a) => !a.startsWith("--"));
  if (!ruta) {
    console.error("Uso: CLAVE_INICIAL='…' crear-cuentas <cuentas.json> [--aplicar]");
    return 1;
  }
  const clave = ClaveNuevaSchema.safeParse(process.env.CLAVE_INICIAL ?? "");
  if (!clave.success) {
    console.error(`✘ CLAVE_INICIAL: ${clave.error.issues[0]?.message}`);
    return 1;
  }
  const filas = CuentasSchema.safeParse(JSON.parse(readFileSync(ruta, "utf8")));
  if (!filas.success) {
    for (const i of filas.error.issues) console.error(`✘ ${i.path.join(".")}: ${i.message}`);
    return 1;
  }
  const cuentas = validar(filas.data);
  if (!cuentas) return 1;

  const destino = await db.execute<{ base: string }>(sql`select current_database() as base`);
  console.log(`Base: ${destino.rows[0]?.base} en ${servidor()}`);
  const r = await crear(cuentas, clave.data, aplicar);
  if (!r.ok) {
    console.error(`✘ ${r.error.message}. No se creó ninguna cuenta.`);
    return 1;
  }
  console.log(
    aplicar
      ? `✔ ${r.value} cuenta(s) creada(s)`
      : `Simulación: ${r.value} cuenta(s) por crear. Repite con --aplicar para crearlas.`,
  );
  return 0;
}

/** Servidor de DATABASE_URL, sin usuario ni clave. */
function servidor(): string {
  const url = process.env.DATABASE_URL;
  return url ? new URL(url).host : "localhost:5432";
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((err: unknown) => {
    console.error("No se pudieron crear las cuentas:", err);
    process.exitCode = 2;
  })
  .finally(() => pool.end());
