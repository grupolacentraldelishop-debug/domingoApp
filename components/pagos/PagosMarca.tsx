"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, MessageCircle, Plus, X } from "lucide-react";
import { anularPagoMarca, registrarPagoMarca } from "@/app/actions/pagos";
import {
  METODO_PAGO_MARCA,
  proponerReparto,
  sumaReparto,
  textoDesglose,
  textoPagoWhatsApp,
  type LiquidacionPorPagar,
} from "@/lib/pagos";
import { cn, formatMoney } from "@/lib/utils";

export interface PagoHistorial {
  id: string;
  fecha: string;
  monto: number;
  metodo: string;
  comprobante: string | null;
  nota: string | null;
  anulado: boolean;
  motivoAnulacion: string | null;
  lineas: { liquidacionId: string; periodo: string; monto: number }[];
}

interface Props {
  marca: { id: string; nombre: string; telefono: string | null };
  pendientes: LiquidacionPorPagar[];
  pagos: PagoHistorial[];
  hoy: string;
  /** Liquidación que se abrió con "Registrar pago" desde su detalle */
  pagarPrimero: string | null;
}

function numeroWhatsApp(tel: string | null): string {
  const d = (tel ?? "").replace(/\D/g, "");
  if (d.startsWith("593")) return d;
  if (d.startsWith("0") && d.length === 10) return `593${d.slice(1)}`;
  return d;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

// Fecha sin hora (AAAA-MM-DD): en UTC para que no se corra un día en Ecuador
const fechaCorta = (d: string) =>
  new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${d}T12:00:00Z`)
  );

export function PagosMarca({ marca, pendientes, pagos, hoy, pagarPrimero }: Props) {
  const totalPendiente = r2(pendientes.reduce((s, l) => s + l.saldo, 0));
  const [abierto, setAbierto] = useState(pagarPrimero !== null && pendientes.some((l) => l.id === pagarPrimero));

  return (
    <section aria-labelledby="pagos-titulo" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pagos-titulo" className="text-lg">
          Pagos <span className="text-sm font-sans text-ink-muted">({pagos.filter((p) => !p.anulado).length})</span>
        </h2>
        {totalPendiente > 0 && !abierto && (
          <button className="btn-primary" onClick={() => setAbierto(true)}>
            <Plus size={16} aria-hidden />
            Registrar pago
          </button>
        )}
      </div>

      {abierto && (
        <PagoForm
          marca={marca}
          pendientes={pendientes}
          hoy={hoy}
          pagarPrimero={pagarPrimero}
          onClose={() => setAbierto(false)}
        />
      )}

      {pagos.length === 0 ? (
        <p className="text-sm text-ink-muted">Todavía no hay pagos registrados a esta marca.</p>
      ) : (
        <ul className="card p-0 divide-y divide-line">
          {pagos.map((p) => (
            <PagoItem key={p.id} pago={p} marca={marca} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PagoForm({
  marca,
  pendientes,
  hoy,
  pagarPrimero,
  onClose,
}: {
  marca: Props["marca"];
  pendientes: LiquidacionPorPagar[];
  hoy: string;
  pagarPrimero: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const inicial = pagarPrimero
    ? pendientes.find((l) => l.id === pagarPrimero)?.saldo ?? 0
    : r2(pendientes.reduce((s, l) => s + l.saldo, 0));
  const [monto, setMonto] = useState(inicial.toFixed(2));
  const [fecha, setFecha] = useState(hoy);
  const [metodo, setMetodo] = useState<"transferencia" | "efectivo">("transferencia");
  const [comprobante, setComprobante] = useState("");
  const [nota, setNota] = useState("");
  const [reparto, setReparto] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const montoNum = Number(monto.replace(",", "."));
  // Al cambiar el monto, la app vuelve a proponer el reparto (se puede ajustar a mano)
  useEffect(() => {
    const p = proponerReparto(isNaN(montoNum) ? 0 : montoNum, pendientes, pagarPrimero ?? undefined);
    setReparto(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ? v.toFixed(2) : ""])));
  }, [montoNum, pendientes, pagarPrimero]);

  const repartoNum = useMemo(
    () => Object.fromEntries(Object.entries(reparto).map(([k, v]) => [k, Number(v.replace(",", ".")) || 0])),
    [reparto]
  );
  const repartido = sumaReparto(repartoNum);
  const cuadra = !isNaN(montoNum) && Math.round(repartido * 100) === Math.round(montoNum * 100);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (isNaN(montoNum) || montoNum <= 0) return setError("Ingresa el monto del pago");
    const excedida = pendientes.find((l) => (repartoNum[l.id] ?? 0) > l.saldo + 0.001);
    if (excedida) return setError(`A ${excedida.periodo} le faltan solo ${formatMoney(excedida.saldo)}`);
    if (!cuadra) return setError(`El reparto suma ${formatMoney(repartido)} y el pago es de ${formatMoney(montoNum)}`);
    setGuardando(true);
    const res = await registrarPagoMarca({
      marcaId: marca.id,
      fecha,
      monto: montoNum,
      metodo,
      comprobante,
      nota,
      aplicaciones: pendientes.map((l) => ({ liquidacionId: l.id, monto: repartoNum[l.id] ?? 0 })),
    });
    setGuardando(false);
    if ("error" in res) return setError(res.error ?? "No se pudo registrar el pago.");
    onClose();
    router.replace(`/marcas/${marca.id}`, { scroll: false });
    router.refresh();
  }

  return (
    <form onSubmit={guardar} className="card space-y-4 border-rose-200">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">Registrar pago a {marca.nombre}</p>
          <p className="text-xs text-ink-muted">Se le debe {formatMoney(pendientes.reduce((s, l) => s + l.saldo, 0))}</p>
        </div>
        <button type="button" className="btn-icon" aria-label="Cerrar" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="pago-monto">Monto ($)</label>
          <input
            id="pago-monto"
            inputMode="decimal"
            className="input mt-1"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="pago-fecha">Fecha</label>
          <input
            id="pago-fecha"
            type="date"
            max={hoy}
            className="input mt-1"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Método">
        {(["transferencia", "efectivo"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={metodo === m}
            onClick={() => setMetodo(m)}
            className={cn(
              "min-h-touch rounded-lg border text-sm font-medium",
              metodo === m ? "border-rose-700 bg-rose-50 text-rose-800" : "border-line bg-white"
            )}
          >
            {METODO_PAGO_MARCA[m]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="pago-comp">N.º de comprobante</label>
          <input
            id="pago-comp"
            className="input mt-1"
            maxLength={60}
            value={comprobante}
            onChange={(e) => setComprobante(e.target.value)}
            placeholder="Opcional"
          />
        </div>
        <div>
          <label className="label" htmlFor="pago-nota">Nota</label>
          <input
            id="pago-nota"
            className="input mt-1"
            maxLength={500}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Opcional"
          />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Qué cubre este pago</legend>
        <p className="text-xs text-ink-muted">Se propone pagar primero lo más antiguo. Puedes cambiar los montos.</p>
        <ul className="divide-y divide-line border-y border-line">
          {pendientes.map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-2">
              <div className="flex-1 min-w-0">
                <label htmlFor={`rep-${l.id}`} className="text-sm font-medium break-words">{l.periodo}</label>
                <p className="text-xs text-ink-muted">Falta {formatMoney(l.saldo)}</p>
              </div>
              <input
                id={`rep-${l.id}`}
                inputMode="decimal"
                className="input w-28 text-right tabular-nums"
                value={reparto[l.id] ?? ""}
                placeholder="0.00"
                onChange={(e) => setReparto((r) => ({ ...r, [l.id]: e.target.value }))}
              />
            </li>
          ))}
        </ul>
        <p className={cn("text-sm text-right tabular-nums", cuadra ? "text-ink-muted" : "text-rose-700 font-medium")}>
          Repartido {formatMoney(repartido)} de {formatMoney(isNaN(montoNum) ? 0 : montoNum)}
        </p>
      </fieldset>

      {error && <p className="alert-error" role="alert">{error}</p>}

      <div className="flex gap-2 justify-end">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={guardando}>
          {guardando ? "Guardando…" : "Registrar pago"}
        </button>
      </div>
    </form>
  );
}

function PagoItem({ pago, marca }: { pago: PagoHistorial; marca: Props["marca"] }) {
  const router = useRouter();
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function anular() {
    setError(null);
    setOcupado(true);
    const res = await anularPagoMarca(pago.id, marca.id, motivo);
    setOcupado(false);
    if ("error" in res) return setError(res.error ?? "No se pudo anular.");
    setAnulando(false);
    router.refresh();
  }

  function avisar() {
    const texto = textoPagoWhatsApp(marca.nombre, pago, pago.lineas);
    window.open(`https://wa.me/${numeroWhatsApp(marca.telefono)}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  }

  return (
    <li className={cn("px-4 py-3 space-y-1", pago.anulado && "opacity-70")}>
      <div className="flex justify-between gap-3">
        <div className="min-w-0">
          <p className={cn("font-medium tabular-nums", pago.anulado && "line-through")}>{formatMoney(pago.monto)}</p>
          <p className="text-xs text-ink-muted">
            {fechaCorta(pago.fecha)} · {METODO_PAGO_MARCA[pago.metodo] ?? pago.metodo}
            {pago.comprobante && ` · comp. ${pago.comprobante}`}
          </p>
        </div>
        {!pago.anulado && (
          <div className="flex shrink-0">
            <button className="btn-icon" aria-label="Avisar a la marca por WhatsApp" title="Avisar por WhatsApp" onClick={avisar}>
              <MessageCircle size={18} />
            </button>
            <button
              className="btn-icon text-rose-700"
              aria-label="Anular pago"
              title="Anular pago"
              onClick={() => setAnulando((a) => !a)}
              aria-expanded={anulando}
            >
              <Ban size={18} />
            </button>
          </div>
        )}
      </div>
      <p className="text-sm break-words">{textoDesglose(pago.lineas)}</p>
      {pago.nota && <p className="text-xs text-ink-muted italic">{pago.nota}</p>}
      {pago.anulado && (
        <p className="text-xs text-rose-700">Anulado{pago.motivoAnulacion ? `: ${pago.motivoAnulacion}` : ""}</p>
      )}
      {anulando && (
        <div className="rounded-lg bg-cream-100 p-3 space-y-2">
          <label className="label" htmlFor={`motivo-${pago.id}`}>Motivo de la anulación</label>
          <input
            id={`motivo-${pago.id}`}
            className="input"
            maxLength={300}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej: Se registró dos veces"
          />
          <p className="text-xs text-ink-muted">Lo pagado vuelve a quedar pendiente en sus liquidaciones. El pago queda en el historial como anulado.</p>
          {error && <p className="text-xs text-rose-700" role="alert">{error}</p>}
          <div className="flex gap-2 justify-end">
            <button className="btn-secondary" onClick={() => setAnulando(false)}>Cancelar</button>
            <button className="btn-danger" onClick={anular} disabled={ocupado}>
              {ocupado ? "Anulando…" : "Anular pago"}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
