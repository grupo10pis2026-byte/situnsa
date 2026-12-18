#!/usr/bin/env python3
"""Genera los PDF de docs/manuales/*.md (Markdown → HTML → PDF con Chromium de Playwright).

Uso: python3 docs/manuales/generar-pdf.py
"""

import html
import re
import subprocess
import sys
from pathlib import Path

import markdown

DIR = Path(__file__).resolve().parent
SALIDA = DIR / "pdf"
E2E = DIR.parent.parent / "e2e"

CSS = """
@page { size: A4; margin: 22mm 18mm 20mm 18mm; }
* { box-sizing: border-box; }
body { font-family: "Liberation Sans", Arial, sans-serif; font-size: 10.5pt;
       line-height: 1.5; color: #1f2933; }
.portada { height: 250mm; display: flex; flex-direction: column;
           justify-content: space-between; page-break-after: always; }
.portada .franja { background: #0f2a4a; color: #fff; padding: 18mm 14mm; }
.portada .inst { font-size: 10pt; letter-spacing: .08em; text-transform: uppercase;
                 color: #c7d3e3; margin: 0 0 8mm; }
.portada h1 { font-size: 28pt; margin: 0 0 4mm; border: 0; color: #fff; padding: 0; }
.portada .sis { font-size: 12pt; color: #e3eaf3; margin: 0; }
.portada .meta { font-size: 10pt; color: #52606d; border-top: 2px solid #0f2a4a;
                 padding-top: 4mm; }
.indice { page-break-after: always; }
.indice h2 { margin-top: 0; }
.indice ol { list-style: none; padding-left: 0; }
.indice li { margin: 1.5mm 0; }
.indice li li { padding-left: 6mm; font-size: 9.5pt; color: #3e4c59; }
.indice a { color: inherit; text-decoration: none; }
h1 { font-size: 20pt; color: #0f2a4a; border-bottom: 2px solid #0f2a4a;
     padding-bottom: 2mm; margin-top: 0; }
h2 { font-size: 14pt; color: #0f2a4a; margin-top: 8mm; page-break-after: avoid; }
h3 { font-size: 12pt; color: #1d3f66; margin-top: 6mm; page-break-after: avoid; }
h4 { font-size: 11pt; color: #1d3f66; margin-top: 5mm; page-break-after: avoid; }
p, li { orphans: 3; widows: 3; }
table { width: 100%; border-collapse: collapse; margin: 3mm 0 4mm; font-size: 9.5pt;
        page-break-inside: auto; }
tr { page-break-inside: avoid; }
th { background: #e8eef5; color: #0f2a4a; text-align: left; }
th, td { border: 1px solid #c5cfdb; padding: 1.6mm 2.2mm; vertical-align: top; }
code { font-family: "Liberation Mono", monospace; font-size: 9pt; background: #f1f4f8;
       padding: 0 1mm; border-radius: 2px; }
pre { background: #f1f4f8; border: 1px solid #d9e0e8; padding: 3mm; font-size: 8.5pt;
      line-height: 1.35; white-space: pre-wrap; page-break-inside: avoid; }
pre code { background: none; padding: 0; }
blockquote { margin: 3mm 0; padding: 2mm 4mm; background: #fff8e6;
             border-left: 4px solid #e0a100; color: #3e2e00; }
blockquote p { margin: 1mm 0; }
a { color: #1d4f91; }
figure { margin: 4mm 0 5mm; page-break-inside: avoid; text-align: center; }
figure img { max-width: 100%; max-height: 215mm; width: auto; height: auto;
             border: 1px solid #d9e0e8; border-radius: 3px; }
figcaption { font-size: 9pt; color: #52606d; margin-top: 2mm; font-style: italic; }
"""


def leer_front_matter(texto: str) -> tuple[dict[str, str], str]:
    """Separa el bloque --- clave: valor --- del cuerpo."""
    m = re.match(r"^---\n(.*?)\n---\n", texto, re.S)
    if not m:
        return {}, texto
    meta = {}
    for linea in m.group(1).splitlines():
        if ":" in linea:
            k, v = linea.split(":", 1)
            meta[k.strip()] = v.strip()
    return meta, texto[m.end():]


def indice(toc: list[dict]) -> str:
    """Índice con los h2 y h3 (el h1 es el título del manual)."""

    def items(nodos: list[dict], nivel: int) -> str:
        if not nodos:
            return ""
        partes = []
        for n in nodos:
            hijos = items(n["children"], nivel + 1) if nivel < 3 else ""
            partes.append(f'<li><a href="#{n["id"]}">{n["name"]}</a>{hijos}</li>')
        return "<ol>" + "".join(partes) + "</ol>"

    raiz = toc[0]["children"] if toc and toc[0]["level"] == 1 else toc
    return f'<section class="indice"><h2>Contenido</h2>{items(raiz, 2)}</section>'


def a_html(md_path: Path, meta_extra: dict[str, str] | None = None) -> str:
    meta, cuerpo = leer_front_matter(md_path.read_text(encoding="utf-8"))
    meta = {**(meta_extra or {}), **meta}
    conv = markdown.Markdown(extensions=["tables", "fenced_code", "toc", "sane_lists"])
    contenido = conv.convert(cuerpo)
    # Casillas de verificación de las listas
    contenido = contenido.replace("<li>[ ] ", "<li>☐ ").replace("<li>[x] ", "<li>☑ ")
    # Imágenes relativas al manual: el HTML se genera en otra carpeta.
    contenido = re.sub(
        r'src="(?!https?:|file:|data:)([^"]+)"',
        lambda m: f'src="{(md_path.parent / m.group(1)).resolve().as_uri()}"',
        contenido,
    )
    # Párrafo que solo contiene una imagen → figura con su texto alternativo como pie.
    contenido = re.sub(
        r'<p><img alt="([^"]*)" src="([^"]+)" ?/?></p>',
        r'<figure><img alt="\1" src="\2"><figcaption>\1</figcaption></figure>',
        contenido,
    )
    titulo = html.escape(meta.get("titulo", md_path.stem))
    portada = f"""
<section class="portada">
  <div class="franja">
    <p class="inst">Universidad Nacional de San Agustín de Arequipa<br>
       Facultad de Ingeniería de Producción y Servicios</p>
    <h1>{titulo}</h1>
    <p class="sis">{html.escape(meta.get("sistema", ""))}</p>
  </div>
  <div class="meta">Versión {html.escape(meta.get("version", ""))} ·
       {html.escape(meta.get("fecha", ""))}</div>
</section>"""
    return f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>{titulo}</title>
<style>{CSS}</style></head>
<body>{portada}{indice(conv.toc_tokens)}{contenido}</body></html>"""


# Documentos que viven fuera de esta carpeta (su Markdown sigue siendo la fuente
# única): nombre del PDF y datos de portada, porque no llevan front matter.
EXTERNOS = [
    (
        DIR.parent / "04-operations" / "despliegue-ubuntu.md",
        "06-manual-despliegue-ubuntu",
        {
            "titulo": "Manual de despliegue en Ubuntu Server",
            "sistema": "SITUNSA · Sistema de Titulación de Segunda Especialidad (FIPS – UNSA)",
            "version": "1.2",
            "fecha": "2026-12-18",
        },
    ),
]


SCRIPT_NODE = r"""
const { createRequire } = require("module");
const { chromium } = createRequire(process.env.E2E_PKG)("@playwright/test");
(async () => {
  const [, , ...pares] = process.argv;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (let i = 0; i < pares.length; i += 3) {
    const [html, pdf, titulo] = [pares[i], pares[i + 1], pares[i + 2]];
    await page.goto("file://" + html, { waitUntil: "load" });
    await page.pdf({
      path: pdf, format: "A4", printBackground: true, displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `<div style="font-size:8px;width:100%;padding:0 18mm;color:#7b8794;
        display:flex;justify-content:space-between;font-family:Arial">
        <span>SITUNSA · ${titulo}</span>
        <span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      margin: { top: "22mm", bottom: "20mm", left: "18mm", right: "18mm" },
    });
    console.log("PDF:", pdf);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
"""


def main() -> int:
    SALIDA.mkdir(exist_ok=True)
    tmp = SALIDA / ".html"
    tmp.mkdir(exist_ok=True)
    args: list[str] = []
    for md in sorted(DIR.glob("0*.md")):
        meta, _ = leer_front_matter(md.read_text(encoding="utf-8"))
        h = tmp / f"{md.stem}.html"
        h.write_text(a_html(md), encoding="utf-8")
        args += [str(h), str(SALIDA / f"{md.stem}.pdf"), meta.get("titulo", md.stem)]
    for md, nombre, meta in EXTERNOS:
        h = tmp / f"{nombre}.html"
        h.write_text(a_html(md, meta), encoding="utf-8")
        args += [str(h), str(SALIDA / f"{nombre}.pdf"), meta["titulo"]]
    script = tmp / "imprimir.cjs"
    script.write_text(SCRIPT_NODE, encoding="utf-8")
    # Se ejecuta desde e2e/ para resolver el paquete playwright del workspace.
    r = subprocess.run(["node", str(script), *args], cwd=E2E,
                       env={**__import__("os").environ, "E2E_PKG": str(E2E / "package.json")})
    for f in tmp.iterdir():
        f.unlink()
    tmp.rmdir()
    return r.returncode


if __name__ == "__main__":
    sys.exit(main())
