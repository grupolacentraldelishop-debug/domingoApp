"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Merge, Pencil, X } from "lucide-react";
import { actualizarMarca, unirMarcas } from "@/app/actions/marcas";
import type { Tables } from "@/lib/supabase/types";

type Marca = Tables<"marcas">;

export function MarcaAcciones({ marca, otras }: { marca: Marca; otras: { id: string; nombre: string }[] }) {
  const [editando, setEditando] = useState(false);
  const [uniendo, setUniendo] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary flex-1 sm:flex-none" onClick={() => setEditando(true)}>
          <Pencil size={16} aria-hidden />
          Editar datos
        </button>
        <button className="btn-secondary flex-1 sm:flex-none" onClick={() => setUniendo((u) => !u)} aria-expanded={uniendo}>
          <Merge size={16} aria-hidden />
          Unir con otra ficha
        </button>
      </div>
      {uniendo && <UnirPanel marca={marca} otras={otras} onCerrar={() => setUniendo(false)} />}
      {editando && <MarcaFormModal marca={marca} onClose={() => setEditando(false)} />}
    </div>
  );
}

function UnirPanel({
  marca,
  otras,
  onCerrar,
}: {
  marca: Marca;
  otras: { id: string; nombre: string }[];
  onCerrar: () => void;
}) {
  const [otraId, setOtraId] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const otra = otras.find((o) => o.id === otraId);

  async function unir() {
    if (!otra) return;
    setError(null);
    setGuardando(true);
    const res = await unirMarcas(otra.id, marca.id);
    setGuardando(false);
    if ("error" in res) setError(res.error ?? "No se pudo unir.");
    else {
      setOtraId("");
      onCerrar();
    }
  }

  return (
    <div className="card space-y-3">
      <div>
        <label className="label" htmlFor="unir-otra">Ficha que se une a «{marca.nombre}»</label>
        <select id="unir-otra" value={otraId} onChange={(e) => setOtraId(e.target.value)} className="input mt-1">
          <option value="">Elige una marca</option>
          {otras.map((o) => (
            <option key={o.id} value={o.id}>{o.nombre}</option>
          ))}
        </select>
      </div>
      {otra && (
        <p className="text-sm">
          Los espacios de «{otra.nombre}» pasan a esta ficha y «{otra.nombre}» desaparece de la lista. Las ventas y los
          nombres usados en cada espacio no cambian.
        </p>
      )}
      {error && <p className="alert-error" role="alert">{error}</p>}
      <div className="flex gap-2 justify-end">
        <button className="btn-secondary" onClick={onCerrar} disabled={guardando}>Cancelar</button>
        <button className="btn-primary" onClick={unir} disabled={!otra || guardando}>
          {guardando ? "Uniendo…" : "Unir"}
        </button>
      </div>
    </div>
  );
}

function MarcaFormModal({ marca, onClose }: { marca: Marca; onClose: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [valores, setValores] = useState({
    nombre: marca.nombre,
    contacto: marca.contacto ?? "",
    telefono: marca.telefono ?? "",
    email: marca.email ?? "",
    ruc: marca.ruc ?? "",
    datos_bancarios: marca.datos_bancarios ?? "",
    tiene_iva: marca.tiene_iva,
    comision_dominga: String(marca.comision_dominga),
    notas: marca.notas ?? "",
  });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const campo = (k: keyof typeof valores) => ({
    value: valores[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValores((v) => ({ ...v, [k]: e.target.value })),
  });

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setGuardando(true);
    const res = await actualizarMarca(marca.id, {
      ...valores,
      comision_dominga: Number(valores.comision_dominga.replace(",", ".")),
    });
    setGuardando(false);
    if ("error" in res) setError(res.error ?? "No se pudo guardar.");
    else {
      onClose();
      router.refresh();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      onClose={onClose}
      aria-labelledby="marca-form-titulo"
      className="modal max-w-lg"
    >
      <div className="modal-header">
        <h2 id="marca-form-titulo" className="text-lg">Datos de la marca</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="btn-icon -mr-2 -mt-2 shrink-0">
          <X size={20} />
        </button>
      </div>
      <form onSubmit={guardar} className="flex flex-col flex-1 min-h-0">
        <div className="modal-body space-y-4">
          <div>
            <label className="label" htmlFor="m-nombre">Nombre</label>
            <input id="m-nombre" {...campo("nombre")} maxLength={100} className="input mt-1" required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="m-contacto">Persona de contacto</label>
              <input id="m-contacto" {...campo("contacto")} maxLength={100} className="input mt-1" />
            </div>
            <div>
              <label className="label" htmlFor="m-telefono">WhatsApp / teléfono</label>
              <input id="m-telefono" type="tel" {...campo("telefono")} maxLength={30} className="input mt-1" />
            </div>
            <div>
              <label className="label" htmlFor="m-email">Correo</label>
              <input id="m-email" type="email" {...campo("email")} maxLength={120} className="input mt-1" />
            </div>
            <div>
              <label className="label" htmlFor="m-ruc">RUC / cédula</label>
              <input id="m-ruc" inputMode="numeric" {...campo("ruc")} maxLength={20} className="input mt-1" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="m-banco">Datos para transferir</label>
            <textarea
              id="m-banco"
              {...campo("datos_bancarios")}
              rows={3}
              maxLength={300}
              className="input mt-1 h-auto py-2"
              placeholder="Banco, tipo y número de cuenta, titular"
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="label">Para nuevos espacios</legend>
            <div>
              <label className="text-xs text-ink-muted" htmlFor="m-comision">Comisión Dominga (%)</label>
              <input id="m-comision" inputMode="decimal" {...campo("comision_dominga")} className="input mt-1 w-28" />
            </div>
            <label className="flex items-center gap-3 min-h-touch cursor-pointer">
              <input
                type="checkbox"
                checked={valores.tiene_iva}
                onChange={(e) => setValores((v) => ({ ...v, tiene_iva: e.target.checked }))}
                className="h-5 w-5 rounded border-line-strong accent-rose-700"
              />
              <span className="text-sm">Factura con IVA 15%</span>
            </label>
            <p className="text-xs text-ink-muted">No cambia la comisión ni el IVA de los espacios donde ya está.</p>
          </fieldset>
          <div>
            <label className="label" htmlFor="m-notas">Notas</label>
            <textarea id="m-notas" {...campo("notas")} rows={2} maxLength={500} className="input mt-1 h-auto py-2" />
          </div>
          {error && <p className="alert-error" role="alert">{error}</p>}
        </div>
        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
          <button type="submit" disabled={guardando} className="btn-primary">
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
