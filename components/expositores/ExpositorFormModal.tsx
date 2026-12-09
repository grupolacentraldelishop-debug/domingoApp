"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { X } from "lucide-react";
import { Tables } from "@/lib/supabase/types";
import { createExpositor, updateExpositor } from "@/app/actions/expositores";
import { cn } from "@/lib/utils";
import { normalizarNombre } from "@/lib/marcas";

export type MarcaExistente = { id: string; nombre: string; tiene_iva: boolean; comision_dominga: number };

const schema = z.object({
  nombre: z.string().min(1, "El nombre es requerido"),
  tiene_iva: z.boolean(),
  comision_dominga: z.number({ invalid_type_error: "Ingresa un número" }).min(0).max(100),
  fee_participacion: z.number({ invalid_type_error: "Ingresa un número" }).min(0),
  pago_envio: z.number({ invalid_type_error: "Ingresa un número" }).min(0),
  estado: z.enum(["pendiente", "confirmado", "pagado"]),
  notas: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  eventoId: string;
  expositor?: Tables<"expositores">;
  /** Fichas de marca existentes, para conectar la nueva participación con la suya */
  marcas: MarcaExistente[];
  marcasEnEspacio: string[];
  onClose: () => void;
}

export function ExpositorFormModal({ eventoId, expositor, marcas, marcasEnEspacio, onClose }: Props) {
  const [serverError, setServerError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isEdit = !!expositor;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: expositor
      ? {
          nombre: expositor.nombre,
          tiene_iva: expositor.tiene_iva,
          comision_dominga: expositor.comision_dominga,
          fee_participacion: expositor.fee_participacion,
          pago_envio: expositor.pago_envio,
          estado: expositor.estado as "pendiente" | "confirmado" | "pagado",
          notas: expositor.notas ?? "",
        }
      : {
          nombre: "",
          tiene_iva: false,
          comision_dominga: 30,
          fee_participacion: 0,
          pago_envio: 0,
          estado: "pendiente",
          notas: "",
        },
  });

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const nombre = watch("nombre");
  const clave = normalizarNombre(nombre ?? "");
  const marcaExistente = !isEdit && clave ? marcas.find((m) => normalizarNombre(m.nombre) === clave) : undefined;
  const yaEnEspacio = !!marcaExistente && marcasEnEspacio.includes(marcaExistente.id);

  // Al reconocer una marca que ya tiene ficha, propone su comisión e IVA
  // (sin pisar lo que la admin ya cambió a mano)
  useEffect(() => {
    if (!marcaExistente) return;
    if (!dirtyFields.comision_dominga) setValue("comision_dominga", marcaExistente.comision_dominga);
    if (!dirtyFields.tiene_iva) setValue("tiene_iva", marcaExistente.tiene_iva);
  }, [marcaExistente?.id]);

  function handleBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    if (e.target === dialogRef.current) onClose();
  }

  async function onSubmit(values: FormValues) {
    setServerError(null);
    const result = isEdit
      ? await updateExpositor(expositor.id, eventoId, values)
      : await createExpositor(eventoId, values);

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
      aria-labelledby="expositor-form-titulo"
      className="modal max-w-lg"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-line">
        <h2 id="expositor-form-titulo" className="text-lg">{isEdit ? "Editar marca" : "Nueva marca"}</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="btn-icon -mr-2 shrink-0">
          <X size={20} />
        </button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 px-5 py-4 overflow-y-auto">
        <div>
          <label className="label" htmlFor="f-nombre">Nombre de la marca</label>
          <input
            id="f-nombre"
            {...register("nombre")}
            className={cn("input mt-1", errors.nombre && "ring-2 ring-rose-400")}
            placeholder="Ej: Taller Raíces"
            list={isEdit ? undefined : "marcas-existentes"}
            autoComplete="off"
            autoFocus
          />
          {!isEdit && (
            <datalist id="marcas-existentes">
              {marcas.map((m) => (
                <option key={m.id} value={m.nombre} />
              ))}
            </datalist>
          )}
          {marcaExistente && !yaEnEspacio && (
            <p className="text-xs text-emerald-800 mt-1">
              Se conecta a la ficha de «{marcaExistente.nombre}», con todo lo que ya vendió en otros espacios.
            </p>
          )}
          {yaEnEspacio && (
            <p className="text-xs text-amber-800 mt-1" role="alert">
              «{marcaExistente.nombre}» ya está en este espacio.
            </p>
          )}
          {errors.nombre && <p className="text-xs text-rose-700 mt-1" role="alert">{errors.nombre.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="f-comision_dominga">Comisión Dominga (%)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              id="f-comision_dominga"
              {...register("comision_dominga", { valueAsNumber: true })}
              className={cn("input mt-1", errors.comision_dominga && "ring-2 ring-rose-400")}
              placeholder="30"
            />
            {errors.comision_dominga && (
              <p className="text-xs text-rose-700 mt-1" role="alert">{errors.comision_dominga.message}</p>
            )}
          </div>

          <div>
            <label className="label" htmlFor="f-estado">Estado</label>
            <select id="f-estado" {...register("estado")} className="input mt-1">
              <option value="pendiente">Pendiente</option>
              <option value="confirmado">Confirmada</option>
              <option value="pagado">Fee pagado</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="f-fee_participacion">Fee de participación ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              id="f-fee_participacion"
              {...register("fee_participacion", { valueAsNumber: true })}
              className={cn("input mt-1", errors.fee_participacion && "ring-2 ring-rose-400")}
              placeholder="0.00"
            />
          </div>

          <div>
            <label className="label" htmlFor="f-pago_envio">Pago de envío ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              id="f-pago_envio"
              {...register("pago_envio", { valueAsNumber: true })}
              className={cn("input mt-1", errors.pago_envio && "ring-2 ring-rose-400")}
              placeholder="0.00"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 min-h-touch">
          <input
            type="checkbox"
            id="tiene_iva"
            {...register("tiene_iva")}
            className="h-5 w-5 rounded border-line-strong accent-rose-700"
          />
          <label htmlFor="tiene_iva" className="text-sm text-ink cursor-pointer py-2">
            La marca factura con IVA 15%
          </label>
        </div>

        <div>
          <label className="label" htmlFor="f-notas">Notas internas (opcional)</label>
          <textarea
            id="f-notas"
            {...register("notas")}
            rows={2}
            className="input mt-1 h-auto py-2 resize-none"
            placeholder="Observaciones, acuerdos especiales..."
          />
        </div>

        {serverError && (
          <p className="alert-error" role="alert">{serverError}</p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancelar
          </button>
          <button type="submit" disabled={isSubmitting} className="btn-primary">
            {isSubmitting ? "Guardando…" : isEdit ? "Guardar cambios" : "Agregar marca"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
