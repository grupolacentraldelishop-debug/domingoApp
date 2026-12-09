// Reporte de una liquidación para mandarle a la marca. Solo lleva datos de esa
// marca. Se importa dinámicamente (jsPDF pesa).
import { jsPDF } from "jspdf";
import { autoTable, type CellHookData } from "jspdf-autotable";
import { dinero, filasResumen, type DatosLiquidacion } from "./liquidaciones";

// Bordó y crema del Manual de Marca
const BORDO: [number, number, number] = [127, 45, 56];
const CREMA: [number, number, number] = [250, 242, 232];

const fechaCorta = (iso: string) =>
  new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" }).format(new Date(iso));

async function logoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch("/brand/logo-horizontal.png");
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const lector = new FileReader();
      lector.onload = () => resolve(typeof lector.result === "string" ? lector.result : null);
      lector.onerror = () => resolve(null);
      lector.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function crearPdfLiquidacion(d: DatosLiquidacion): Promise<jsPDF> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const ancho = doc.internal.pageSize.getWidth();
  let y = margin;
  const seguirDesde = (data: { cursor: { y: number } | null }) => {
    y = data.cursor?.y ?? y;
  };

  const logo = await logoDataUrl();
  if (logo) doc.addImage(logo, "PNG", margin, y, 130, 21);
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(110);
  doc.text(`Corte del ${new Date(d.fechaCorte).toLocaleDateString("es-EC")}`, ancho - margin, y + 14, { align: "right" });
  y += 48;

  doc.setTextColor(...BORDO).setFont("helvetica", "bold").setFontSize(18).text(d.marca, margin, y);
  y += 18;
  doc.setTextColor(70).setFont("helvetica", "normal").setFontSize(10);
  doc.text(d.periodo.startsWith("Vitrina") ? d.periodo : `${d.espacio} · ${d.periodo.replace("Pop-up · ", "")}`, margin, y);
  y += 14;
  doc.text(d.tieneIva ? "Precios con IVA 15% incluido" : "Marca sin IVA", margin, y);
  doc.setTextColor(0);
  y += 20;

  // Monto a pagar destacado
  doc.setFillColor(...CREMA).roundedRect(margin, y, ancho - margin * 2, 46, 6, 6, "F");
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(70);
  doc.text(d.montoFinal < 0 ? "Saldo a favor de Dominga" : "Monto a pagar a la marca", margin + 14, y + 19);
  doc.setFont("helvetica", "bold").setFontSize(20).setTextColor(...BORDO);
  doc.text(dinero(Math.abs(d.montoFinal)), ancho - margin - 14, y + 30, { align: "right" });
  doc.setTextColor(0);
  y += 64;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    tableWidth: 300,
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 3 },
    body: filasResumen(d).map(([label, valor]) => [label, dinero(valor)]),
    columnStyles: { 1: { halign: "right" } },
    didDrawPage: seguirDesde,
  });

  y += 24;
  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(...BORDO).text("Detalle de ventas", margin, y);
  doc.setTextColor(0);
  y += 8;

  const conDescuento = d.totales.descuento > 0;
  const alinearDerecha = (columnas: number[]) => (data: CellHookData) => {
    if (columnas.includes(data.column.index)) data.cell.styles.halign = "right";
  };
  const numericas = conDescuento ? [2, 3, 4, 5] : [2, 3];

  if (d.lineas.length === 0) {
    doc.setFont("helvetica", "normal").setFontSize(9).text("Sin ventas en este período.", margin, y + 12);
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: BORDO, textColor: 255 },
      footStyles: { fillColor: CREMA, textColor: 0, fontStyle: "bold" },
      showFoot: "lastPage",
      head: [["Fecha", "Producto", "Cant.", "Precio", ...(conDescuento ? ["Descuento", "Cobrado"] : [])]],
      body: d.lineas.map((l) => [
        fechaCorta(l.fecha),
        l.vendidoEn ? `${l.descripcion}\nVendido en ${l.vendidoEn}` : l.descripcion,
        String(l.cantidad),
        dinero(l.lista),
        ...(conDescuento ? [l.descuento > 0 ? dinero(-l.descuento) : "-", dinero(l.cobrado)] : []),
      ]),
      foot: [
        [
          "",
          "Total",
          String(d.lineas.reduce((s, l) => s + l.cantidad, 0)),
          dinero(d.totales.lista),
          ...(conDescuento ? [dinero(-d.totales.descuento), dinero(d.totales.cobrado)] : []),
        ],
      ],
      didParseCell: alinearDerecha(numericas),
      didDrawPage: seguirDesde,
    });
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(130);
    doc.text("Dominga · Guayaquil", margin, doc.internal.pageSize.getHeight() - 20);
    doc.text(`${i} / ${paginas}`, ancho - margin, doc.internal.pageSize.getHeight() - 20, { align: "right" });
  }
  return doc;
}
