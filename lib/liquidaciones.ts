// Liquidaciones (cortes) por marca. La fuente de verdad es la base
// (generar_liquidacion); aquí solo se replica para la vista previa y los textos.

import { formatMoney } from "./utils";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** "-$15,00" en vez de "$-15,00" (con guion normal: la fuente del PDF no tiene "−") */
export function dinero(n: number): string {
  return n < 0 ? `-${formatMoney(-n)}` : formatMoney(n);
}

export const PRIMER_MES_VITRINA = "2026-12";

export const ESTADO_PAGO: Record<string, string> = {
  pendiente: "Por pagar",
  parcial: "Pago parcial",
  pagado: "Pagado",
  acumulado: "Acumulado al siguiente",
};

export const ESTADO_FACTURA: Record<string, string> = {
  pendiente: "Factura pendiente",
  recibida: "Factura recibida",
  no_aplica: "Sin factura",
};

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "2026-12" → "diciembre 2026" */
export function nombreMes(mes: string): string {
  const [a, m] = mes.split("-");
  return `${MESES[Number(m) - 1] ?? mes} ${a}`;
}

/** Meses que se pueden cerrar: desde el primer corte hasta el mes de hoy, del más reciente al más antiguo */
export function mesesCerrables(hoy: string): string[] {
  const fin = hoy.slice(0, 7);
  const lista: string[] = [];
  let [a, m] = PRIMER_MES_VITRINA.split("-").map(Number) as [number, number];
  for (let i = 0; i < 240; i++) {
    const mes = `${a}-${String(m).padStart(2, "0")}`;
    if (mes > fin) break;
    lista.push(mes);
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return lista.reverse();
}

/** El mes ya terminó (en hora de Ecuador) */
export function mesTerminado(mes: string, hoy: string): boolean {
  return hoy.slice(0, 7) > mes;
}

const FMT_DIA = new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", timeZone: "UTC" });
const FMT_DIA_ANIO = new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function periodoTexto(l: { tipo: string; mes: string | null; periodo_inicio: string; periodo_fin: string }): string {
  if (l.tipo === "mes_vitrina" && l.mes) return `Vitrina · ${nombreMes(l.mes)}`;
  const ini = new Date(`${l.periodo_inicio}T12:00:00Z`);
  const fin = new Date(`${l.periodo_fin}T12:00:00Z`);
  return l.periodo_inicio === l.periodo_fin
    ? `Pop-up · ${FMT_DIA_ANIO.format(ini)}`
    : `Pop-up · ${FMT_DIA.format(ini)} – ${FMT_DIA_ANIO.format(fin)}`;
}

// ---------------------------------------------------------------------
// Vista previa del corte
// ---------------------------------------------------------------------

export interface ParticipacionCorte {
  id: string;
  nombre: string;
  marcaId: string;
  esDominga: boolean;
  /** "pagado" = el stand ya se cobró aparte */
  estado: string;
  fee: number;
  envio: number;
  /** Ya tiene un corte antes (en el pop-up) o en ese mes (Vitrina): no se repiten stand ni fee */
  yaCortada: boolean;
}

export interface VentaPendiente {
  expositor_id: string;
  cantidad: number;
  pvp: number;
  descuento: number;
  margen_marca: number;
  margen_dominga: number;
}

export interface CorteMarca {
  expositorId: string;
  nombre: string;
  ventas: number;
  unidades: number;
  cobrado: number;
  marca: number;
  dominga: number;
  cargos: number;
  ajustes: number;
  saldoAnterior: number;
  final: number;
}

/**
 * Lo que generaría cerrar el pop-up o el mes. `ajustesPendientes` y `saldoAcumulado`
 * son por marca y entran en la primera participación de esa marca, como en la base.
 */
export function previsualizarCorte(
  tipo: "evento" | "mes_vitrina",
  participaciones: ParticipacionCorte[],
  ventas: VentaPendiente[],
  ajustesPendientes: Map<string, number>,
  saldoAcumulado: Map<string, number>
): CorteMarca[] {
  const ajustes = new Map(ajustesPendientes);
  const saldos = new Map(saldoAcumulado);
  const resultado: CorteMarca[] = [];

  for (const x of participaciones) {
    if (x.esDominga) continue;
    const propias = ventas.filter((v) => v.expositor_id === x.id);
    let cargos = 0;
    if (!x.yaCortada) {
      if (tipo === "evento") {
        if (x.estado !== "pagado") cargos += x.fee;
        cargos += x.envio;
      } else {
        cargos += x.fee;
      }
    }
    const tieneAjustes = ajustes.has(x.marcaId);
    const tieneSaldo = saldos.has(x.marcaId);
    if (propias.length === 0 && cargos === 0 && !tieneAjustes && !tieneSaldo) continue;

    const suma = (f: (v: VentaPendiente) => number) => r2(propias.reduce((s, v) => s + f(v), 0));
    const marca = suma((v) => v.margen_marca);
    const aj = r2(ajustes.get(x.marcaId) ?? 0);
    const saldo = r2(saldos.get(x.marcaId) ?? 0);
    ajustes.delete(x.marcaId);
    saldos.delete(x.marcaId);
    const final = r2(marca - cargos + aj + saldo);
    // Un saldo negativo queda acumulado y lo absorbe la siguiente participación de la marca
    if (final < 0) saldos.set(x.marcaId, final);

    resultado.push({
      expositorId: x.id,
      nombre: x.nombre,
      ventas: propias.length,
      unidades: propias.reduce((s, v) => s + v.cantidad, 0),
      cobrado: suma((v) => v.pvp),
      marca,
      dominga: suma((v) => v.margen_dominga),
      cargos: r2(cargos),
      ajustes: aj,
      saldoAnterior: saldo,
      final,
    });
  }
  return resultado;
}

// ---------------------------------------------------------------------
// Reporte para la marca
// ---------------------------------------------------------------------

export interface LineaLiquidacion {
  fecha: string;
  descripcion: string;
  cantidad: number;
  /** Precio de lista de la línea (unitario × cantidad) */
  lista: number;
  descuento: number;
  cobrado: number;
  /** Espacio donde se vendió, si no es el del corte (Vitrina vendida en un pop-up) */
  vendidoEn: string | null;
}

export interface DatosLiquidacion {
  marca: string;
  espacio: string;
  periodo: string;
  fechaCorte: string;
  tieneIva: boolean;
  comision: number;
  lineas: LineaLiquidacion[];
  totales: { lista: number; descuento: number; cobrado: number; dominga: number; marca: number; iva: number };
  cargos: { descripcion: string; monto: number }[];
  ajustes: { motivo: string; monto: number }[];
  saldoAnterior: number;
  montoFinal: number;
}

function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function nombreArchivoLiquidacion(d: DatosLiquidacion): string {
  return `liquidacion-${slug(d.marca)}-${slug(d.periodo)}.pdf`;
}

export function filasResumen(d: DatosLiquidacion): Array<[string, number]> {
  const filas: Array<[string, number]> = [];
  if (d.totales.descuento > 0) {
    filas.push(["Ventas a precio normal", d.totales.lista]);
    filas.push(["Descuentos por promociones", -d.totales.descuento]);
  }
  filas.push(["Total cobrado", d.totales.cobrado]);
  filas.push([`Comisión Dominga (${d.comision}%)`, -d.totales.dominga]);
  filas.push(["Para la marca", d.totales.marca]);
  for (const c of d.cargos) filas.push([c.descripcion, -c.monto]);
  for (const a of d.ajustes) filas.push([`Ajuste: ${a.motivo}`, a.monto]);
  if (d.saldoAnterior !== 0) filas.push(["Saldo de cortes anteriores", d.saldoAnterior]);
  return filas;
}

/** Mensaje corto para acompañar el PDF por WhatsApp */
export function textoWhatsApp(d: DatosLiquidacion): string {
  const unidades = d.lineas.reduce((s, l) => s + l.cantidad, 0);
  const monto =
    d.montoFinal < 0
      ? `queda un saldo de ${formatMoney(-d.montoFinal)} a favor de Dominga, que se descuenta en el siguiente corte`
      : `el monto a pagarte es ${formatMoney(d.montoFinal)}`;
  return `Hola ${d.marca}, te comparto la liquidación de ${d.periodo}: vendiste ${unidades} ${
    unidades === 1 ? "pieza" : "piezas"
  } por ${formatMoney(d.totales.cobrado)} y ${monto}. ¡Gracias!`;
}
