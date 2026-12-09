"use client";

import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { X } from "lucide-react";
import { Tables } from "@/lib/supabase/types";
import { createProducto, createProductoPropio } from "@/app/actions/productos";
import { calcularMargenes } from "@/lib/calculos";
import { margenPropio, textoMargen } from "@/lib/productos-propios";
import { formatMoney, cn } from "@/lib/utils";

const schema = z.object({
  descripcion: z.string().min(1, "La descripción es requerida"),
  codigo: z.string().optional(),
  pvp: z.number({ invalid_type_error: "Ingresa un número" }).positive("Debe ser mayor a 0"),
  cantidad: z.number({ invalid_type_error: "Ingresa un número" }).int().min(0),
});

type FormValues = z.infer<typeof schema>;

export type ExpositorInventario = Pick<Tables<"expositores">, "id" | "nombre" | "comision_dominga" | "tiene_iva"> & {
  /** Participación de Dominga: sus productos son propios */
  propio: boolean;
};

interface Props {
  /** Marca desde la que se abrió; null = producto propio directo */
  expositor: ExpositorInventario | null;
  eventoId: string;
  onClose: () => void;
}

export function ProductoFormModal({ expositor, eventoId, onClose }: Props) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [propio, setPropio] = useState(!expositor || expositor.propio);
  const [costo, setCosto] = useState("");
  const [costoError, setCostoError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const puedeElegir = !!expositor && !expositor.propio;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { descripcion: "", codigo: "", pvp: 0, cantidad: 1 },
  });

  const pvpValue = useWatch({ control, name: "pvp" });
  const costoNum = costo.trim() === "" ? null : Number(costo.replace(",", "."));
  const margenes =
    !propio && expositor && pvpValue > 0
      ? calcularMargenes(pvpValue, expositor.comision_dominga, expositor.tiene_iva)
      : null;
  const margen = propio && costoNum != null && !isNaN(costoNum) ? margenPropio(pvpValue, costoNum) : null;

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function handleBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    if (e.target === dialogRef.current) onClose();
  }

  async function onSubmit(values: FormValues) {
    setServerError(null);
    setCostoError(null);
    if (propio && costoNum != null && (isNaN(costoNum) || costoNum < 0)) {
      setCostoError("Ingresa un costo válido o déjalo vacío");
      return;
    }
    const result = propio
      ? await createProductoPropio(eventoId, { ...values, costo_unitario: costoNum })
      : await createProducto(expositor!.id, eventoId, values);
    if ("error" in result) {
      setServerError(result.error ?? "Error inesperado");
    } else {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClick={handleBackdropClick}
      onClose={onClose}
      aria-labelledby="producto-form-titulo"
      className="modal max-w-lg"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-line">
        <div>
          <h2 id="producto-form-titulo" className="text-lg">
            {propio ? "Nuevo producto propio" : "Nuevo producto"}
          </h2>
          <p className="text-xs text-ink-muted">{propio ? "Dominga" : expositor?.nombre}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="btn-icon -mr-2 shrink-0">
          <X size={20} />
        </button>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-4 px-5 py-4 overflow-y-auto"
      >
        {puedeElegir && (
          <fieldset>
            <legend className="label mb-1">Tipo</legend>
            <div className="grid grid-cols-2 gap-2">
              {[
                { valor: false, titulo: "Consignación", desc: expositor.nombre },
                { valor: true, titulo: "Propio", desc: "De Dominga" },
              ].map((op) => (
                <label
                  key={op.titulo}
                  className={cn(
                    "flex flex-col justify-center min-h-touch rounded-lg border px-3 py-2 cursor-pointer",
                    propio === op.valor ? "border-rose-700 bg-rose-50" : "border-line bg-white"
                  )}
                >
                  <input
                    type="radio"
                    name="tipo-producto"
                    className="sr-only"
                    checked={propio === op.valor}
                    onChange={() => setPropio(op.valor)}
                  />
                  <span className="text-sm font-medium">{op.titulo}</span>
                  <span className="text-xs text-ink-muted truncate">{op.desc}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div>
          <label className="label" htmlFor="f-descripcion">Descripción / nombre del producto</label>
          <input
            id="f-descripcion"
            {...register("descripcion")}
            className={cn("input mt-1", errors.descripcion && "ring-2 ring-rose-400")}
            placeholder={propio ? "Ej: Llavero sapito" : "Ej: Collar de plata tejido"}
            autoFocus
          />
          {errors.descripcion && (
            <p className="text-xs text-rose-700 mt-1" role="alert">{errors.descripcion.message}</p>
          )}
        </div>

        <div>
          <label className="label" htmlFor="f-codigo">Código SKU (opcional)</label>
          <input
            id="f-codigo"
            {...register("codigo")}
            className="input mt-1"
            placeholder="Ej: COL-001"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="f-pvp">{propio ? "Precio de venta ($)" : "PVP ($)"}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              id="f-pvp"
              {...register("pvp", { valueAsNumber: true })}
              className={cn("input mt-1", errors.pvp && "ring-2 ring-rose-400")}
              placeholder="0.00"
            />
            {errors.pvp && (
              <p className="text-xs text-rose-700 mt-1" role="alert">{errors.pvp.message}</p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="f-cantidad">Cantidad en stock</label>
            <input
              type="number"
              min="0"
              id="f-cantidad"
              {...register("cantidad", { valueAsNumber: true })}
              className={cn("input mt-1", errors.cantidad && "ring-2 ring-rose-400")}
              placeholder="1"
            />
          </div>
          {propio && (
            <div className="col-span-2">
              <label className="label" htmlFor="f-costo">Costo unitario ($)</label>
              <input
                id="f-costo"
                inputMode="decimal"
                value={costo}
                onChange={(e) => setCosto(e.target.value)}
                className={cn("input mt-1", costoError && "ring-2 ring-rose-400")}
                placeholder="Lo que cuesta hacerlo o mandarlo a hacer"
              />
              {costoError ? (
                <p className="text-xs text-rose-700 mt-1" role="alert">{costoError}</p>
              ) : (
                <p className="text-xs text-ink-muted mt-1">Si no lo sabes aún, puedes agregarlo después.</p>
              )}
            </div>
          )}
        </div>

        {margen && (
          <div className="rounded-lg bg-cream-100 p-3 text-sm flex justify-between font-medium">
            <span>Ganancia por unidad</span>
            <span className={cn(margen.monto < 0 ? "text-rose-700" : "text-emerald-800")}>
              {textoMargen(margen)}
            </span>
          </div>
        )}

        {margenes && expositor && (
          <div className="rounded-lg bg-cream-100 p-3 text-sm space-y-1">
            <p className="label text-xs mb-2">Preview de márgenes</p>
            {expositor.tiene_iva && (
              <div className="flex justify-between text-ink-muted">
                <span>Precio base (sin IVA)</span>
                <span>{formatMoney(margenes.precioBase)}</span>
              </div>
            )}
            {expositor.tiene_iva && (
              <div className="flex justify-between text-ink-muted">
                <span>IVA 15%</span>
                <span>{formatMoney(margenes.ivaUnitario)}</span>
              </div>
            )}
            <div className="flex justify-between font-medium text-rose-700">
              <span>Margen Dominga ({expositor.comision_dominga}%)</span>
              <span>{formatMoney(margenes.margenDominga)}</span>
            </div>
            <div className="flex justify-between font-medium">
              <span>Margen marca</span>
              <span>{formatMoney(margenes.margenMarca)}</span>
            </div>
          </div>
        )}

        {serverError && (
          <p className="alert-error" role="alert">{serverError}</p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancelar
          </button>
          <button type="submit" disabled={isSubmitting} className="btn-primary">
            {isSubmitting ? "Guardando…" : "Agregar producto"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
