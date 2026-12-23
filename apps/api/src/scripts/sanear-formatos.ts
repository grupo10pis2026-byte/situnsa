import "../config/cargar-env.js";
import { pool } from "@pis/db";
import { SanearFormatosUseCase } from "../modules/formatos/use-cases/sanear-formatos/sanear-formatos.use-case.js";

/**
 * Lleva a las normas los formatos subidos en «Gestión de formatos». Sin
 * argumentos solo informa; con `--aplicar` crea la versión corregida y la deja
 * activa (la anterior queda en el historial).
 *   dev:  pnpm --filter @pis/api sanear-formatos [--aplicar]
 *   prod: bash deploy/servidor/sanear-formatos.sh [--aplicar]
 * Código de salida: 0 correcto; 1 hubo errores; 2 no se pudo ejecutar o el
 * argumento no es válido; 3 (solo al informar) hay formatos por sanear.
 */
async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== "--aplicar")) {
    console.error("Uso: sanear-formatos [--aplicar]");
    return 2;
  }
  const informe = await new SanearFormatosUseCase().execute({ aplicar: args.length > 0 });
  const MARCA = { CUMPLE: "✔", PENDIENTE: "●", SANEADO: "✔", ERROR: "✘" } as const;
  for (const f of informe) {
    const version = f.versionNueva ? `v${f.version} → v${f.versionNueva}` : `v${f.version}`;
    console.log(
      `${MARCA[f.estado]} ${f.estado.padEnd(9)} ${f.nombre} [${f.tipo}, ${f.variante} tesista(s), ${version}]`,
    );
    for (const c of f.cambios) console.log(`      - ${c}`);
    for (const r of f.revisar) console.log(`      ! Revisar a mano: ${r}`);
    if (f.tieneBase)
      console.log(
        "      i Hay plantilla base corregida: compárela y valore «Volver a la plantilla base»",
      );
    if (f.error) console.log(`      ERROR: ${f.error}`);
  }
  const contar = (e: keyof typeof MARCA) => informe.filter((f) => f.estado === e).length;
  console.log(
    `\n${informe.length} formato(s) subido(s): ${contar("CUMPLE")} cumplen, ${contar("PENDIENTE")} por sanear, ${contar("SANEADO")} saneados, ${contar("ERROR")} con error.`,
  );
  if (contar("ERROR") > 0) return 1;
  return contar("PENDIENTE") > 0 ? 3 : 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((err: unknown) => {
    console.error("No se pudo sanear los formatos:", err);
    process.exitCode = 2;
  })
  .finally(() => pool.end());
