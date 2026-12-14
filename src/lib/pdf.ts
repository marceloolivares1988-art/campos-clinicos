import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

/**
 * PDF simple, tamaño carta, con encabezado, párrafos y tablas. Lleva al pie la
 * constancia de quién lo generó y cuándo (la firma acordada: usuario, fecha y hora).
 */
export async function crearPdf(o: { titulo: string; prestador: string; firma: string; bloques: ({ p: string } | { tabla: string[][]; anchos: number[] })[] }) {
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 50;
  let page: PDFPage, y = 0;
  const nueva = () => {
    page = doc.addPage([W, H]); y = H - M;
    page.drawText(o.prestador, { x: M, y, size: 9, font: f, color: rgb(0.36, 0.4, 0.47) }); y -= 22;
  };
  const lineas = (t: string, font: PDFFont, size: number, ancho: number) => {
    const out: string[] = [];
    for (const par of t.split("\n")) {
      let l = "";
      for (const w of par.split(" ")) { const p = l ? `${l} ${w}` : w; if (font.widthOfTextAtSize(p, size) > ancho && l) { out.push(l); l = w; } else l = p; }
      out.push(l);
    }
    return out;
  };
  const espacio = (h: number) => { if (y - h < M + 30) nueva(); };
  nueva();
  for (const l of lineas(o.titulo, fb, 16, W - 2 * M)) { page!.drawText(l, { x: M, y, size: 16, font: fb }); y -= 20; }
  y -= 6;
  for (const b of o.bloques) {
    if ("p" in b) {
      for (const l of lineas(b.p, f, 10, W - 2 * M)) { espacio(14); page!.drawText(l, { x: M, y, size: 10, font: f }); y -= 14; }
      y -= 6;
    } else {
      const total = b.anchos.reduce((a, c) => a + c, 0), ws = b.anchos.map((a) => (a / total) * (W - 2 * M));
      for (const [i, fila] of b.tabla.entries()) {
        const celdas = fila.map((c, j) => lineas(c, i === 0 ? fb : f, 9, ws[j] - 6));
        const h = Math.max(...celdas.map((c) => c.length)) * 12 + 6;
        espacio(h);
        if (i === 0) page!.drawRectangle({ x: M, y: y - h + 9, width: W - 2 * M, height: h, color: rgb(0.95, 0.96, 0.98) });
        let x = M;
        celdas.forEach((c, j) => { c.forEach((l, k) => page!.drawText(l, { x: x + 3, y: y - k * 12, size: 9, font: i === 0 ? fb : f })); x += ws[j]; });
        y -= h;
        page!.drawLine({ start: { x: M, y: y + 9 }, end: { x: W - M, y: y + 9 }, thickness: 0.4, color: rgb(0.85, 0.87, 0.9) });
      }
      y -= 10;
    }
  }
  const pags = doc.getPages();
  pags.forEach((p, i) => {
    lineas(o.firma, f, 8, W - 2 * M - 90).forEach((l, k) => p.drawText(l, { x: M, y: 38 - k * 10, size: 8, font: f, color: rgb(0.36, 0.4, 0.47) }));
    p.drawText(`Página ${i + 1} de ${pags.length}`, { x: W - M - 60, y: 38, size: 8, font: f, color: rgb(0.36, 0.4, 0.47) });
  });
  return Buffer.from(await doc.save());
}
