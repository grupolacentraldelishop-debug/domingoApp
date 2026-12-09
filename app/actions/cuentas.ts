"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/registro";

const SaldoSchema = z.object({
  cuenta: z.enum(["banco", "efectivo"]),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha"),
  monto: z.number({ invalid_type_error: "Ingresa el saldo" }).min(-10000000).max(10000000),
});

export async function guardarSaldoInicial(values: z.input<typeof SaldoSchema>) {
  const parsed = SaldoSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el saldo." };
  const supabase = createClient();
  const { error } = await supabase
    .from("saldos_iniciales")
    .update({ fecha: parsed.data.fecha, monto: parsed.data.monto, updated_at: new Date().toISOString() })
    .eq("cuenta", parsed.data.cuenta);
  if (error) return fallo("guardar saldo inicial", error, { detalle: { cuenta: parsed.data.cuenta } });
  revalidatePath("/cuentas");
  return { success: true };
}
