export interface PagoGasto {
  id: string;
  fecha: string;
  monto: number;
  cuenta: string | null;
}

export interface GastoVista {
  id: string;
  concepto: string;
  monto: number;
  montoPagado: number;
  fecha: string;
  categoria: string | null;
  /** "General", nombre del evento o del producto propio */
  ambito: string;
  eventoId: string | null;
  esFijo: boolean;
  cuota: { numero: number; total: number } | null;
  archivo: string | null;
  nota: string | null;
  pagos: PagoGasto[];
}

export interface Opcion {
  id: string;
  nombre: string;
}

/** Fecha sin hora (AAAA-MM-DD) en UTC, para que no se corra un día en Ecuador */
export const fechaCorta = (d: string) =>
  new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
