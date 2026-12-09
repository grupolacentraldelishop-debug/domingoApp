"use client";

import { useState, useRef } from "react";
import { Trash2, ChevronDown, ChevronUp, FileText } from "lucide-react";
import { Tables } from "@/lib/supabase/types";
import { formatMoney, cn } from "@/lib/utils";
import { updateProductoField, deleteProducto } from "@/app/actions/productos";
import { ProductoDetalleModal } from "./ProductoDetalleModal";
import { PromoTag } from "@/components/promociones/PromoTag";
import { promoVigente, type Promo } from "@/lib/promociones";
import { margenPropio, textoMargen } from "@/lib/productos-propios";

type Producto = Tables<"productos">;
type Expositor = Pick<Tables<"expositores">, "nombre" | "comision_dominga" | "tiene_iva"> & { propio?: boolean };

interface Props {
  producto: Producto;
  eventoId: string;
  expositor: Expositor | null;
  promos: Promo[];
}

type EditableField = "descripcion" | "codigo" | "pvp" | "cantidad" | "costo_unitario";

export function ProductoCard({ producto, eventoId, expositor, promos }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [fichaAbierta, setFichaAbierta] = useState(false);
  const [saving, setSaving] = useState<EditableField | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function saveField(field: EditableField, value: string) {
    const original = String(producto[field] ?? "");
    if (value === original) return;
    setSaving(field);
    setSaveError(null);
    const result = await updateProductoField(producto.id, eventoId, field, value);
    setSaving(null);
    if ("error" in result) setSaveError(result.error ?? "Error al guardar");
  }

  async function handleDelete() {
    setDeleteError(null);
    if (!confirm(`¿Eliminar "${producto.descripcion}"?`)) return;
    setDeleting(true);
    const result = await deleteProducto(producto.id, eventoId);
    setDeleting(false);
    if ("error" in result) setDeleteError(result.error ?? "Error al eliminar");
  }

  const disponibles = producto.cantidad - producto.vendidos;
  const propio = !!expositor?.propio;
  const margen = propio ? margenPropio(producto.pvp, producto.costo_unitario) : null;

  return (
    <div className={cn("card text-sm", saving && "opacity-60")}>
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <InlineField
            value={producto.descripcion}
            onSave={(v) => saveField("descripcion", v)}
            className="font-medium text-base"
            placeholder="Descripción"
          />
          {producto.codigo && (
            <p className="text-xs text-ink-muted mt-0.5">{producto.codigo}</p>
          )}
          {promos.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {promos.map((p) => (
                <PromoTag
                  key={p.id}
                  texto={p.nombre}
                  apagada={!promoVigente(p)}
                />
              ))}
            </div>
          )}
        </div>
        <div className="flex -mr-2 -mt-2 shrink-0">
          <button
            onClick={() => setFichaAbierta(true)}
            className="btn-icon"
            aria-label={`Ver ficha de ${producto.descripcion}`}
            title="Ver ficha"
          >
            <FileText size={18} />
          </button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="btn-icon text-rose-700 hover:bg-rose-50 hover:text-rose-800"
            aria-label={`Eliminar ${producto.descripcion}`}
            title="Eliminar"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-3">
        <div>
          <p className="text-xs text-ink-subtle">PVP</p>
          <InlineField
            value={String(producto.pvp)}
            onSave={(v) => saveField("pvp", v)}
            placeholder="PVP"
            type="number"
            prefix="$"
            className="font-semibold"
          />
        </div>
        <div>
          <p className="text-xs text-ink-subtle">Stock</p>
          <InlineField
            value={String(producto.cantidad)}
            onSave={(v) => saveField("cantidad", v)}
            placeholder="Stock"
            type="number"
            className="font-semibold"
          />
        </div>
        <div>
          <p className="text-xs text-ink-subtle">Disponibles</p>
          <p
            className={cn(
              "font-semibold min-h-touch flex items-center",
              disponibles === 0 && "text-rose-700",
              disponibles > 0 && disponibles < 3 && "text-amber-700"
            )}
          >
            {disponibles}
          </p>
        </div>
      </div>

      {propio && (
        <div className="grid grid-cols-3 gap-2 mt-2 pt-2 border-t border-line">
          <div>
            <p className="text-xs text-ink-subtle">Costo</p>
            <InlineField
              value={producto.costo_unitario == null ? "" : String(producto.costo_unitario)}
              onSave={(v) => saveField("costo_unitario", v)}
              placeholder="Agregar"
              type="number"
              prefix={producto.costo_unitario == null ? undefined : "$"}
              className="font-semibold"
            />
          </div>
          <div className="col-span-2">
            <p className="text-xs text-ink-subtle">Ganancia por unidad</p>
            <p
              className={cn(
                "font-semibold min-h-touch flex items-center",
                margen && margen.monto < 0 ? "text-rose-700" : "text-emerald-800"
              )}
            >
              {margen ? textoMargen(margen) : (
                <span className="text-ink-muted font-normal text-xs">Falta el costo</span>
              )}
            </p>
          </div>
        </div>
      )}

      {!propio && producto.margen_marca != null && (
        <>
          <button
            onClick={() => setExpanded((x) => !x)}
            aria-expanded={expanded}
            className="flex items-center gap-1 min-h-touch -mb-2 text-sm text-ink-muted hover:text-ink"
          >
            {expanded ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
            {expanded ? "Ocultar márgenes" : "Ver márgenes"}
          </button>

          {expanded && (
            <div className="mt-2 pt-2 border-t border-line space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-ink-subtle">Margen Dominga</span>
                <span className="font-medium text-rose-700">
                  {formatMoney(producto.margen_dominga)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-subtle">Margen marca</span>
                <span className="font-medium">{formatMoney(producto.margen_marca)}</span>
              </div>
              {producto.iva_unitario != null && producto.iva_unitario > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-subtle">IVA</span>
                  <span>{formatMoney(producto.iva_unitario)}</span>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {saveError && (
        <p className="text-xs text-rose-700 mt-2" role="alert">{saveError}</p>
      )}
      {deleteError && (
        <p className="text-xs text-rose-700 mt-2" role="alert">{deleteError}</p>
      )}

      {fichaAbierta && (
        <ProductoDetalleModal
          producto={producto}
          expositor={expositor}
          promos={promos}
          onClose={() => setFichaAbierta(false)}
        />
      )}
    </div>
  );
}

function InlineField({
  value,
  onSave,
  type = "text",
  prefix,
  className,
  placeholder,
}: {
  value: string;
  onSave: (v: string) => void;
  type?: "text" | "number";
  prefix?: string;
  className?: string;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  function startEdit() {
    setDraft(value);
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 0);
  }

  function commit() {
    setEditing(false);
    onSave(draft);
  }

  if (editing) {
    return (
      <div className="flex items-center gap-0.5">
        {prefix && <span className="text-ink-subtle">{prefix}</span>}
        <input
          ref={inputRef}
          type={type}
          step={type === "number" ? "0.01" : undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          aria-label={placeholder ?? "Editar valor"}
          className="w-full min-h-touch text-base bg-cream-100 rounded px-2 focus:outline-none focus:ring-2 focus:ring-rose-700"
          autoFocus
        />
      </div>
    );
  }

  return (
    <button
      onClick={startEdit}
      className={cn(
        "text-left min-h-touch hover:bg-cream-100 rounded px-1 -mx-1 transition-colors",
        className
      )}
      title="Toca para editar"
    >
      {prefix && <span className="text-ink-subtle mr-0.5">{prefix}</span>}
      {value || <span className="text-ink-subtle italic">{placeholder}</span>}
    </button>
  );
}
