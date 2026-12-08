import { formatDate } from "@/lib/utils";

export function rangoFechas(tipo: string, inicio: string, fin: string | null): string {
  if (tipo === "vitrina" || !fin) return `Permanente desde ${formatDate(inicio)}`;
  return `${formatDate(inicio)} – ${formatDate(fin)}`;
}
