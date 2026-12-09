"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { guardarPromocion, type PromocionFormValues } from "@/app/actions/promociones";
import {
  DIAS_SEMANA,
  TIPOS_PROMO,
  aplicarPromociones,
  describirPromo,
  type Promo,
  type TipoPromo,
} from "@/lib/promociones";
import { cn, formatMoney } from "@/lib/utils";

export interface MarcaConProductos {
  id: string;
  nombre: string;
  productos: { id: string; descripcion: string; codigo: string | null; pvp: number }[];
}

interface Props {
  eventoId: string;
  marcas: MarcaConProductos[];
  promo?: Promo;
  onClose: () => void;
}

const numero = (s: string) => {
  const n = Number(s.replace(",", "."));
  return s.trim() === "" || Number.isNaN(n) ? null : n;
};

export function PromocionFormModal({ eventoId, marcas, promo, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [expositorId, setExpositorId] = useState(promo?.expositorId ?? marcas[0]?.id ?? "");
  const [nombre, setNombre] = useState(promo?.nombre ?? "");
  const [tipo, setTipo] = useState<TipoPromo>(promo?.tipo ?? "segundo_descuento");
  const [porcentaje, setPorcentaje] = useState(String(promo?.porcentaje ?? 50));
  const [lleva, setLleva] = useState(String(promo?.lleva ?? (promo?.tipo === "precio_cantidad" ? 3 : 2)));
  const [paga, setPaga] = useState(String(promo?.paga ?? 1));
  const [precio, setPrecio] = useState(promo?.precio != null ? String(promo.precio) : "");
  const [todos, setTodos] = useState(promo?.todosLosProductos ?? false);
  const [seleccion, setSeleccion] = useState<Set<string>>(() => new Set(promo?.productoIds ?? []));
  const [combinable, setCombinable] = useState(promo?.combinable ?? true);
  const [activa, setActiva] = useState(promo?.activa ?? true);
  const [fechaInicio, setFechaInicio] = useState(promo?.fechaInicio ?? "");
  const [fechaFin, setFechaFin] = useState(promo?.fechaFin ?? "");
  const [dias, setDias] = useState<Set<number>>(() => new Set(promo?.diasSemana ?? []));
  const [busqueda, setBusqueda] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const marca = marcas.find((m) => m.id === expositorId);
  const productos = marca?.productos ?? [];
  const filtrados = busqueda.trim()
    ? productos.filter((p) =>
        `${p.descripcion} ${p.codigo ?? ""}`.toLowerCase().includes(busqueda.trim().toLowerCase())
      )
    : productos;

  const borrador: Promo = {
    id: promo?.id ?? "borrador",
    expositorId,
    nombre: nombre.trim(),
    tipo,
    porcentaje: numero(porcentaje),
    lleva: numero(lleva),
    paga: numero(paga),
    precio: numero(precio),
    todosLosProductos: todos,
    combinable,
    activa: true,
    fechaInicio: null,
    fechaFin: null,
    diasSemana: null,
    productoIds: Array.from(seleccion),
  };
  const mecanica = describirPromo(borrador);

  // Ejemplo con el precio de un producto elegido, para ver el efecto antes de guardar
  const ejemplo = (() => {
    const base = todos ? productos[0] : productos.find((p) => seleccion.has(p.id));
    if (!base) return null;
    const cantidad = tipo === "porcentaje" ? 1 : tipo === "segundo_descuento" ? 2 : (numero(lleva) ?? 2);
    const r = aplicarPromociones(
      [{ productoId: base.id, expositorId, pvp: base.pvp, cantidad }],
      [{ ...borrador, todosLosProductos: true }]
    );
    return { base, cantidad, r };
  })();

  function alternar<T>(set: Set<T>, valor: T) {
    const next = new Set(set);
    if (next.has(valor)) next.delete(valor);
    else next.add(valor);
    return next;
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const valores: PromocionFormValues = {
      expositor_id: expositorId,
      nombre: nombre.trim() || mecanica,
      tipo,
      porcentaje: numero(porcentaje),
      lleva: numero(lleva),
      paga: numero(paga),
      precio: numero(precio),
      todos_los_productos: todos,
      combinable,
      activa,
      fecha_inicio: fechaInicio || null,
      fecha_fin: fechaFin || null,
      dias_semana: dias.size > 0 ? Array.from(dias) : null,
      producto_ids: todos ? [] : Array.from(seleccion),
    };
    setGuardando(true);
    const res = await guardarPromocion(eventoId, valores, promo?.id);
    setGuardando(false);
    if ("error" in res) setError(res.error ?? "No se pudo guardar.");
    else onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      onClose={onClose}
      aria-labelledby="promo-form-titulo"
      className="modal max-w-lg"
    >
      <div className="modal-header">
        <h2 id="promo-form-titulo" className="text-lg">{promo ? "Editar promoción" : "Nueva promoción"}</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="btn-icon -mr-2 -mt-2 shrink-0">
          <X size={20} />
        </button>
      </div>

      <form onSubmit={guardar} className="flex flex-col flex-1 min-h-0">
        <div className="modal-body space-y-5">
          <div>
            <label className="label" htmlFor="p-marca">Marca</label>
            <select
              id="p-marca"
              value={expositorId}
              onChange={(e) => {
                setExpositorId(e.target.value);
                setSeleccion(new Set());
              }}
              disabled={!!promo}
              className="input mt-1"
            >
              {marcas.map((m) => (
                <option key={m.id} value={m.id}>{m.nombre}</option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="label mb-2">Tipo de promoción</legend>
            <div className="grid grid-cols-2 gap-2">
              {TIPOS_PROMO.map((t) => (
                <label
                  key={t.value}
                  className={cn(
                    "flex flex-col gap-0.5 rounded border px-3 py-2.5 cursor-pointer min-h-touch",
                    tipo === t.value ? "border-peri-600 bg-peri-50 ring-1 ring-peri-600" : "border-line-strong bg-white"
                  )}
                >
                  <input
                    type="radio"
                    name="tipo"
                    value={t.value}
                    checked={tipo === t.value}
                    onChange={() => {
                      setTipo(t.value);
                      if (t.value === "precio_cantidad" && numero(lleva) === 2) setLleva("3");
                    }}
                    className="sr-only"
                  />
                  <span className="text-sm font-medium leading-tight">{t.label}</span>
                  <span className="text-xs text-ink-muted">{t.ejemplo}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {(tipo === "segundo_descuento" || tipo === "porcentaje") && (
            <div>
              <label className="label" htmlFor="p-pct">
                {tipo === "segundo_descuento" ? "Descuento de la segunda unidad (%)" : "Descuento (%)"}
              </label>
              <div className="flex flex-wrap gap-2 mt-1">
                <input
                  id="p-pct"
                  inputMode="decimal"
                  value={porcentaje}
                  onChange={(e) => setPorcentaje(e.target.value)}
                  className="input w-24"
                />
                {(tipo === "segundo_descuento" ? [50, 100] : [10, 15, 20, 30]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPorcentaje(String(n))}
                    aria-pressed={numero(porcentaje) === n}
                    className={numero(porcentaje) === n ? "btn-primary" : "btn-secondary"}
                  >
                    {n === 100 && tipo === "segundo_descuento" ? "Gratis" : `${n}%`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tipo === "nxm" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="p-lleva">Lleva</label>
                <input id="p-lleva" inputMode="numeric" value={lleva} onChange={(e) => setLleva(e.target.value)} className="input mt-1" />
              </div>
              <div>
                <label className="label" htmlFor="p-paga">Paga</label>
                <input id="p-paga" inputMode="numeric" value={paga} onChange={(e) => setPaga(e.target.value)} className="input mt-1" />
              </div>
            </div>
          )}

          {tipo === "precio_cantidad" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="p-cant">Cantidad</label>
                <input id="p-cant" inputMode="numeric" value={lleva} onChange={(e) => setLleva(e.target.value)} className="input mt-1" />
              </div>
              <div>
                <label className="label" htmlFor="p-precio">Precio del combo ($)</label>
                <input
                  id="p-precio"
                  inputMode="decimal"
                  value={precio}
                  onChange={(e) => setPrecio(e.target.value)}
                  className="input mt-1"
                  placeholder="20.00"
                />
              </div>
            </div>
          )}

          <div>
            <label className="label" htmlFor="p-nombre">Nombre visible</label>
            <input
              id="p-nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={80}
              className="input mt-1"
              placeholder={mecanica}
            />
            <p className="text-xs text-ink-muted mt-1">
              Lo ven las vendedoras. Si lo dejas vacío se usa «{mecanica}».
            </p>
          </div>

          <fieldset>
            <legend className="label mb-1">Productos</legend>
            <label className="flex items-center gap-3 min-h-touch cursor-pointer">
              <input
                type="checkbox"
                checked={todos}
                onChange={(e) => setTodos(e.target.checked)}
                className="h-5 w-5 rounded border-line-strong accent-rose-700"
              />
              <span className="text-sm">Todos los productos de la marca</span>
            </label>
            {!todos && (
              <div className="mt-1 rounded border border-line">
                {productos.length > 8 && (
                  <div className="relative border-b border-line">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-subtle" aria-hidden />
                    <input
                      type="search"
                      aria-label="Buscar producto de la marca"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      className="input border-0 rounded-b-none pl-9"
                      placeholder="Buscar producto"
                    />
                  </div>
                )}
                <div className="max-h-56 overflow-y-auto divide-y divide-line">
                  {productos.length === 0 ? (
                    <p className="text-sm text-ink-muted p-3">Esta marca aún no tiene productos.</p>
                  ) : filtrados.length === 0 ? (
                    <p className="text-sm text-ink-muted p-3">Sin resultados</p>
                  ) : (
                    filtrados.map((p) => (
                      <label key={p.id} className="flex items-center gap-3 min-h-touch px-3 py-1.5 cursor-pointer hover:bg-cream-50">
                        <input
                          type="checkbox"
                          checked={seleccion.has(p.id)}
                          onChange={() => setSeleccion((s) => alternar(s, p.id))}
                          className="h-5 w-5 shrink-0 rounded border-line-strong accent-rose-700"
                        />
                        <span className="flex-1 min-w-0 text-sm break-words">{p.descripcion}</span>
                        <span className="text-sm text-ink-muted tabular-nums">{formatMoney(p.pvp)}</span>
                      </label>
                    ))
                  )}
                </div>
                <p className="text-xs text-ink-muted px-3 py-2 border-t border-line bg-cream-50">
                  {seleccion.size} {seleccion.size === 1 ? "producto elegido" : "productos elegidos"}
                </p>
              </div>
            )}
          </fieldset>

          {tipo !== "porcentaje" && (
            <div>
              <label className="flex items-start gap-3 min-h-touch cursor-pointer py-2">
                <input
                  type="checkbox"
                  checked={combinable}
                  onChange={(e) => setCombinable(e.target.checked)}
                  className="h-5 w-5 mt-0.5 shrink-0 rounded border-line-strong accent-rose-700"
                />
                <span className="text-sm">
                  Se pueden combinar productos distintos
                  <span className="block text-xs text-ink-muted mt-0.5">
                    {combinable
                      ? "Ej.: una blusa y un top cuentan juntos. El descuento va a los más baratos."
                      : "Solo cuenta si llevan varias unidades del mismo producto."}
                  </span>
                </span>
              </label>
            </div>
          )}

          <fieldset className="space-y-3">
            <legend className="label mb-1">Vigencia <span className="font-normal">(opcional)</span></legend>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-ink-muted" htmlFor="p-desde">Desde</label>
                <input id="p-desde" type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} className="input mt-1" />
              </div>
              <div>
                <label className="text-xs text-ink-muted" htmlFor="p-hasta">Hasta</label>
                <input id="p-hasta" type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} className="input mt-1" />
              </div>
            </div>
            <div>
              <p className="text-xs text-ink-muted mb-1" id="p-dias">Solo estos días (si no eliges, aplica todos los días)</p>
              <div className="grid grid-cols-7 gap-1" role="group" aria-labelledby="p-dias">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={dias.has(d)}
                    onClick={() => setDias((s) => alternar(s, d))}
                    className={cn("px-0 text-xs", dias.has(d) ? "btn-primary" : "btn-secondary")}
                  >
                    {DIAS_SEMANA[d]}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>

          <label className="flex items-center gap-3 min-h-touch cursor-pointer">
            <input
              type="checkbox"
              checked={activa}
              onChange={(e) => setActiva(e.target.checked)}
              className="h-5 w-5 rounded border-line-strong accent-rose-700"
            />
            <span className="text-sm">Promoción activa</span>
          </label>

          {ejemplo && ejemplo.r.totalDescuento > 0 && (
            <p className="text-sm bg-cream-100 rounded px-3 py-2">
              Ejemplo: {ejemplo.cantidad} × {ejemplo.base.descripcion} ({formatMoney(ejemplo.base.pvp)} c/u) se cobra{" "}
              <strong>{formatMoney(ejemplo.r.total)}</strong> en vez de {formatMoney(ejemplo.r.totalLista)}.
            </p>
          )}

          {error && <p className="alert-error" role="alert">{error}</p>}
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
          <button type="submit" disabled={guardando || marcas.length === 0} className="btn-primary">
            {guardando ? "Guardando…" : promo ? "Guardar cambios" : "Crear promoción"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
