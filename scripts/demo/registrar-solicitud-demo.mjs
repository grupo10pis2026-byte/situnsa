#!/usr/bin/env node
/**
 * Registra una solicitud de DEMOSTRACIÓN en la Mesa de Partes (solo dev).
 *
 * Usa el endpoint público real (POST /api/v1/public/solicitudes), así que pasa
 * por las mismas validaciones que el wizard: programa oficial, correo
 * @unsa.edu.pe, documentos obligatorios de la modalidad TESIS y magic bytes
 * (PDF para los anexos, JPG para la fotografía). La solicitud queda NUEVA;
 * para aprobarla: abrirla en la web (pasa a EN_REVISION) → Aceptar → expediente SET.
 *
 * Uso (API levantada con `make dev`):
 *   node scripts/demo/registrar-solicitud-demo.mjs
 *   API_URL=http://localhost:3001 DEMO_DNI=71234569 DEMO_EMAIL=otro@unsa.edu.pe node scripts/demo/registrar-solicitud-demo.mjs
 *
 * Sin dependencias: los PDF de una página y la foto JPG se generan en memoria.
 */

import { createHash } from "node:crypto";

const API_URL = process.env.API_URL ?? "http://localhost:3001";
const DNI = process.env.DEMO_DNI ?? "71234568";
const EMAIL = process.env.DEMO_EMAIL ?? "lquispem@unsa.edu.pe";

const PROGRAMA = "SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS";

const datos = {
  modalidad: "TESIS",
  programa: PROGRAMA,
  titulo:
    "Sistema de gestión documental con cadena de custodia criptográfica para los procesos de titulación de la Segunda Especialidad FIPS",
  anioEgreso: 2025,
  cantidadTesistas: 1,
  participante1: {
    nombres: "Lucía Fernanda",
    apellidoPaterno: "Quispe",
    apellidoMaterno: "Mamani",
    dni: DNI,
    cui: "20251234",
    email: EMAIL,
    telefono: "987654321",
    nacionalidad: "Peruana",
    ciudad: "Arequipa",
    direccion: "Av. Independencia 1250, Cercado",
    departamento: "Arequipa",
    provincia: "Arequipa",
  },
  declaracionJurada: true,
};

/** PDF mínimo válido (una página, Helvetica) con un título y líneas de texto ASCII. */
function crearPdf(titulo, lineas) {
  let contenido = `BT /F1 16 Tf 60 780 Td (${titulo}) Tj ET\n`;
  let y = 740;
  for (const linea of lineas) {
    contenido += `BT /F1 11 Tf 60 ${y} Td (${linea}) Tj ET\n`;
    y -= 18;
  }
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${contenido.length} >>\nstream\n${contenido}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let salida = "%PDF-1.4\n";
  const offsets = [];
  objetos.forEach((obj, i) => {
    offsets.push(salida.length);
    salida += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = salida.length;
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) salida += `${String(o).padStart(10, "0")} 00000 n \n`;
  salida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(salida, "latin1");
}

// Silueta genérica 90x120 (JPG, ~1 KB).
const FOTO_JPG_BASE64 =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAB4AFoDASIAAhEBAxEB/8QAGwABAAIDAQEAAAAAAAAAAAAAAAUGAQQHAwL/xAA3EAACAQICBAsHBAMAAAAAAAAAAQIDBAURBjFBURIWISJCYWRxkaPiExQjUoGh0TJiscGC4fD/xAAXAQEBAQEAAAAAAAAAAAAAAAAAAgED/8QAGhEBAQEBAQEBAAAAAAAAAAAAAAERAhIxUf/aAAwDAQACEQMRAD8AuwAOiAAAAAAAAAAAAAAAAAAisaxiGG01CCU7ia5sXqS3sfRJVatOjBzq1IwiulJ5I0Z45hkJcF3cW/2xbXikUm5uq93V9pc1ZVJdezuWw8S/KfTotvfWl08re4p1HuUuXwNg5km0002mtTRYcF0gqU5xt7+bnTfJGq9ce/ejLyTpbAYMkqAAAAAHxVqRo0Z1ZvKMIuTfUjnd3czu7qpcVf1VHn3bkXbH5yhgly463FL6NpMoZfCegAFpAABc9F713OHujN5zt2o/47P7X0JoqOh85K/rw6LpZvvTX5Zbjl19XPgADGgAA17+g7mwr0FlnODSz37Puc6aabTTTWtM6aVPSTCJU6s762jnTly1Ipfpe/uK5qbFeAB0SAG1h1hWxC5VGiuTpSeqK3gT2h9u1TuLmS5JNQj9OV/0WU8bS3p2ltTt6SyhBZLr6z2OVu10gADAAAAwZAELfaN2dzJzoN2838qzj4fgi56KXal8O4oSjvlmn/DLcDfVZkVq20UgpJ3Vy5L5YRy+7J+2taFpSVK3pxpwWxbe/eewFtrcAAYAAAAADBBYlpLQt26dnFV6i6efMX5I/SHGpV5zs7WWVKLynJdN7u7+SALnP6m1v3OM4hcvOdzOK+Wm+CvsaMpznLhTnKT3t5mAUlsUb+8oNOldVY5bFN5eBMWOlFem1G9pqrH54rKXhqf2K+Bkbro9rdULyiqtvUU4dWx7nuPY55h1/Xw+4VWi+TpReqSL3ZXdK9tYXFF82Wx609qZzsxUutgAGNCK0ivnZYbJU3lVrcyLWtLa/wDt5KlP0trOeI06OfNp088utv8A0jeZtZfiCAB1QAAAAABN6L3zt773ab+HX5F1S2eOrwIQ+qVSVKrCpB5ShJST60ZZrY6WD5hJThGcdUkmj6OSwgsS0ed/fVLn3vgcPLm+zzyyWWvMA2XBq8Uu3+T6hxS7f5PqAHqsyHFLt/k+ocUu3+T6gB6pkOKXb/J9Q4pdv8n1AD1TIcUu3+T6hxS7f5PqAHqmRYrak6FtSouXCdOCjwsss8llmeoBjX//2Q==";

const comun = [
  `Solicitante: Lucia Fernanda Quispe Mamani - DNI ${DNI}`,
  "Programa: Segunda Especialidad en Ingenieria de Sistemas",
  "Documento de DEMOSTRACION generado para SITUNSA",
];

// Nombre de campo: archivo_<TIPO>_<ORDEN_PARTICIPANTE> (igual que el wizard público).
const adjuntos = [
  [
    "ANEXO_17",
    "anexo17.pdf",
    crearPdf("ANEXO 17 - Solicitud de inscripcion de plan de tesis", comun),
  ],
  ["ANEXO_18", "anexo18.pdf", crearPdf("ANEXO 18 - Declaracion jurada de originalidad", comun)],
  [
    "PAGO_TRAMITE",
    "pago.pdf",
    crearPdf("Comprobante de pago por derecho de tramite", [
      ...comun,
      "Recibo N. 000123-2026 - Monto: S/ 150.00",
    ]),
  ],
  [
    "PLAN_TESIS",
    "plan.pdf",
    crearPdf("PLAN DE TESIS", [
      ...comun,
      "Titulo: Sistema de gestion documental con cadena de custodia",
      "para procesos de titulacion en la Segunda Especialidad FIPS",
    ]),
  ],
  ["FOTO_ESTUDIANTE", "foto.jpg", Buffer.from(FOTO_JPG_BASE64, "base64")],
];

const form = new FormData();
form.append("datos", JSON.stringify(datos));
for (const [tipo, nombre, bytes] of adjuntos) {
  const mime = nombre.endsWith(".jpg") ? "image/jpeg" : "application/pdf";
  form.append(`archivo_${tipo}_1`, new Blob([bytes], { type: mime }), nombre);
}

// Comprobación anti-robots: SHA-256(reto:n) con `dificultad` bits en cero.
const { reto, dificultad } = await (await fetch(`${API_URL}/api/v1/public/reto`)).json();
let n = 0;
while (
  createHash("sha256").update(`${reto}:${n}`).digest().readUInt32BE(0) >>> (32 - dificultad) !==
  0
)
  n++;

const res = await fetch(`${API_URL}/api/v1/public/solicitudes`, {
  method: "POST",
  headers: { "x-reto": reto, "x-reto-solucion": String(n) },
  body: form,
});
const cuerpo = await res.text();
if (!res.ok) {
  console.error(`Error ${res.status}: ${cuerpo}`);
  process.exit(1);
}
console.log(`Solicitud de demostración registrada: ${cuerpo}`);
