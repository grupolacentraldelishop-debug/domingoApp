"use server";

import { fallo, registrarError } from "@/lib/registro";
import { esErrorDeRed } from "@/lib/errores";

import Anthropic from "@anthropic-ai/sdk";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { descripcionProducto, esValido, leerOrdenIngreso, precioSegunIva, type FilaIngreso, type LecturaOrden } from "@/lib/orden-ingreso";

export interface ParsedProducto extends FilaIngreso {
  valido: boolean;
}

export interface ParseResultado extends Omit<LecturaOrden, "productos"> {
  productos: ParsedProducto[];
}

interface ExpositorData {
  nombre: string;
  tiene_iva: boolean;
  comision_dominga: number;
}

const IMAGENES: Record<string, "image/png" | "image/jpeg" | "image/webp" | "image/gif"> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

function buildPrompt(expositor: ExpositorData, notasUsuario: string): string {
  const ivaLabel = expositor.tiene_iva ? "Con IVA 15% incluido en el PVP" : "Sin IVA";
  return `Eres un asistente para la aplicación Dominga que gestiona pop-ups de marcas en Ecuador.

Marca: "${expositor.nombre}" | IVA: ${ivaLabel} | Comisión Dominga: ${expositor.comision_dominga}%${notasUsuario ? `\nNotas del usuario: "${notasUsuario}"` : ""}

Analiza este documento de ingreso de inventario y registra los productos con la herramienta ${TOOL_NAME}, en el mismo orden en que aparecen. En "notas" deja un breve resumen de qué se encontró y cualquier discrepancia con la marca.

Reglas importantes:
- nombre es el nombre del producto (columna "Nombre" en la orden de Dominga)
- detalle es la descripción: color, talla, material (columna "foto/descripción"); cadena vacía si no hay
- pvp es el precio final al público en dólares tal como figura en el documento (número positivo). No sumes ni quites IVA: si hay columna "PVP + IVA" usa esa; si solo hay precios sin IVA, usa esos
- En precios_con_iva indica si los pvp que registraste incluyen IVA (true), no lo incluyen (false) o no se puede saber (null). La app compara esto con el IVA de la marca y le pregunta a la usuaria qué hacer si no coinciden
- Si no puedes determinar el pvp con certeza, usa null y menciona el producto en advertencias
- Ignora filas de ejemplo y de totales
- Detecta si algún nombre de marca en el documento no coincide con "${expositor.nombre}" y advierte
- Si no se especifica cantidad, usa 1
- Incluye todos los productos encontrados aunque tengan datos incompletos
- El campo "codigo" es opcional (SKU, referencia); usa null si no existe`;
}

// Una herramienta con input_schema hace que la API entregue el JSON ya parseado;
// pedir JSON en texto libre fallaba con inventarios largos (respuesta cortada a la mitad)
const TOOL_NAME = "registrar_inventario";

const registrarInventarioTool: Anthropic.Tool = {
  name: TOOL_NAME,
  description: "Registra los productos extraídos del documento de ingreso de inventario.",
  input_schema: {
    type: "object",
    properties: {
      productos: {
        type: "array",
        items: {
          type: "object",
          properties: {
            codigo: { type: ["string", "null"], description: "SKU o referencia; null si no existe" },
            nombre: { type: "string", description: "Nombre del producto" },
            detalle: { type: "string", description: "Color, talla, material u otra descripción; vacío si no hay" },
            pvp: { type: ["number", "null"], description: "Precio final al público en dólares" },
            cantidad: { type: "number" },
          },
          required: ["codigo", "nombre", "detalle", "pvp", "cantidad"],
        },
      },
      precios_con_iva: { type: ["boolean", "null"], description: "Si los pvp registrados incluyen IVA" },
      advertencias: { type: "array", items: { type: "string" } },
      notas: { type: "string" },
    },
    required: ["productos", "precios_con_iva", "advertencias", "notas"],
  },
};

const respuestaSchema = z.object({
  productos: z.array(
    z.object({
      codigo: z.string().nullish(),
      nombre: z.string().nullish(),
      detalle: z.string().nullish(),
      descripcion: z.string().nullish(),
      pvp: z.number().nullish(),
      cantidad: z.number().nullish(),
    })
  ),
  precios_con_iva: z.boolean().nullish(),
  advertencias: z.array(z.string()).nullish(),
  notas: z.string().nullish(),
});

function conValidez(l: LecturaOrden): ParseResultado {
  return { ...l, productos: l.productos.map((p) => ({ ...p, valido: esValido(p) })) };
}

function normalizarRespuesta(input: unknown, expositor: ExpositorData): ParseResultado | { error: string } {
  const parsed = respuestaSchema.safeParse(input);
  if (!parsed.success) return { error: "La respuesta de Claude no tiene el formato esperado. Intenta de nuevo." };

  // Si no se sabe si los precios traen IVA, se asume que siguen el IVA de la marca
  const ordenConIva = parsed.data.precios_con_iva ?? expositor.tiene_iva;
  return conValidez({
    productos: parsed.data.productos.map((p) => {
      const precio = p.pvp != null && p.pvp > 0 ? Math.round(p.pvp * 100) / 100 : null;
      return {
        codigo: p.codigo ?? null,
        nombre: p.nombre ?? p.descripcion ?? "",
        detalle: p.detalle ?? "",
        cantidad: p.cantidad != null && p.cantidad > 0 ? Math.round(p.cantidad) : 1,
        ...precioSegunIva(
          ordenConIva ? { conIva: precio, sinIva: null } : { conIva: null, sinIva: precio },
          ordenConIva,
          expositor.tiene_iva
        ),
      };
    }),
    advertencias: parsed.data.advertencias ?? [],
    notas: parsed.data.notas ?? "",
    conflictoIva: ordenConIva !== expositor.tiene_iva ? { ordenConIva } : null,
  });
}

/** Filas de la primera hoja (Excel) o del CSV, tal como están */
async function leerTabla(archivo: File, extension: string): Promise<unknown[][]> {
  if (extension === "csv") {
    const result = Papa.parse<unknown[]>(await archivo.text(), { skipEmptyLines: true });
    return result.data;
  }
  const workbook = XLSX.read(await archivo.arrayBuffer(), { type: "array" });
  const sheetName = workbook.SheetNames[0];
  const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
  if (!sheet) throw new Error("El archivo Excel no tiene hojas");
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, defval: null });
}

export async function parsearIngreso(
  formData: FormData,
  expositor: ExpositorData,
  notasUsuario: string
): Promise<ParseResultado | { error: string }> {
  const archivo = formData.get("archivo") as File | null;
  if (!archivo) return { error: "No se recibió ningún archivo" };

  const extension = archivo.name.toLowerCase().split(".").pop() ?? "";
  const imagen = IMAGENES[extension];
  const tabla = extension === "csv" || extension === "xlsx" || extension === "xls";
  if (!imagen && !tabla && extension !== "pdf") {
    return { error: "Ese tipo de archivo no se puede leer. Sube un Excel, CSV, PDF o una foto (JPG o PNG)." };
  }

  try {
    let filas: unknown[][] | null = null;
    if (tabla) {
      filas = await leerTabla(archivo, extension);
      // La orden de ingreso de Dominga se lee directo: es exacto y no depende de la IA
      const directo = leerOrdenIngreso(filas, {
        nombre: expositor.nombre,
        tieneIva: expositor.tiene_iva,
        comision: expositor.comision_dominga,
      });
      if (directo && directo.productos.length > 0) return conValidez(directo);
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return { error: "ANTHROPIC_API_KEY no configurada en el servidor" };
    // Por debajo del límite de la función en Vercel, para poder avisar en vez de cortarse
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 0 });
    const prompt = buildPrompt(expositor, notasUsuario);

    let content: Anthropic.MessageParam["content"];
    if (filas) {
      const csv = filas.map((r) => r.map((v) => (v == null ? "" : String(v).replace(/[\r\n]+/g, " "))).join(" | ")).join("\n");
      content = `${prompt}\n\nContenido del documento (una fila por línea, columnas separadas por |):\n${csv}`;
    } else {
      const data = Buffer.from(await archivo.arrayBuffer()).toString("base64");
      content = [
        imagen
          ? { type: "image", source: { type: "base64", media_type: imagen, data } }
          : { type: "document", source: { type: "base64", media_type: "application/pdf", data } },
        { type: "text", text: prompt },
      ];
    }

    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 16000,
      tools: [registrarInventarioTool],
      tool_choice: { type: "tool", name: TOOL_NAME },
      messages: [{ role: "user", content }],
    });

    if (response.stop_reason === "max_tokens") {
      return {
        error:
          "El documento tiene demasiados productos para procesarlo de una sola vez. Divídelo en partes más pequeñas e inténtalo de nuevo.",
      };
    }

    const toolUse = response.content.find((b) => b.type === "tool_use");
    if (!toolUse) return { error: "No se pudieron extraer productos del documento. Intenta de nuevo." };
    return normalizarRespuesta(toolUse.input, expositor);
  } catch (err) {
    await registrarError("leer documento con IA", err, { detalle: { archivo: extension, kb: Math.round(archivo.size / 1024) } });
    if (err instanceof Anthropic.APIConnectionTimeoutError) {
      return { error: "El documento se demoró demasiado en leerse. Si es un PDF largo, divídelo en partes; si es una orden en Excel, súbela en Excel en vez de PDF." };
    }
    return {
      error: esErrorDeRed(err)
        ? "No hay conexión para leer el documento. Revisa el internet e intenta de nuevo."
        : "No se pudo leer el documento. Intenta de nuevo o prueba con otro formato (Excel, CSV, PDF o foto).",
    };
  }
}

/**
 * Crea los productos de la orden. Si la admin decidió que la marca tiene otro IVA que el
 * configurado (ivaNuevo), primero lo cambia en este espacio y en la ficha de la marca.
 */
export async function bulkCreateProductos(
  items: Omit<ParsedProducto, "valido">[],
  expositorId: string,
  eventoId: string,
  ivaNuevo?: boolean
): Promise<{ creados: number } | { error: string }> {
  const validos = items.filter(esValido);
  if (validos.length === 0) return { error: "No hay productos para importar" };

  const supabase = createClient();

  if (typeof ivaNuevo === "boolean") {
    const { data: expositor, error: errExp } = await supabase
      .from("expositores")
      .update({ tiene_iva: ivaNuevo })
      .eq("id", expositorId)
      .select("marca_id")
      .single();
    if (errExp) return fallo("cambiar IVA de la marca al importar", errExp, { eventoId, detalle: { expositorId, ivaNuevo } });
    const { error: errMarca } = await supabase.from("marcas").update({ tiene_iva: ivaNuevo }).eq("id", expositor.marca_id);
    if (errMarca) return fallo("cambiar IVA de la ficha al importar", errMarca, { eventoId, detalle: { marcaId: expositor.marca_id, ivaNuevo } });
  }

  const rows = validos.map((p) => ({
    expositor_id: expositorId,
    descripcion: descripcionProducto(p),
    codigo: p.codigo?.trim() || null,
    pvp: p.pvp!,
    cantidad: Math.max(1, Math.round(p.cantidad)),
  }));

  const { error } = await supabase.from("productos").insert(rows);
  if (error) return fallo("importar productos", error, { eventoId, detalle: { filas: rows.length } });

  revalidatePath(`/eventos/${eventoId}/inventario`);
  if (typeof ivaNuevo === "boolean") revalidatePath(`/eventos/${eventoId}/expositores`);
  return { creados: rows.length };
}
