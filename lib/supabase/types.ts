// Generado con `mcp generate_typescript_types` desde el schema de Supabase.
// Regenerar tras cada migración: regenera con el MCP o `supabase gen types typescript`.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      boletas: {
        Row: {
          anulada_at: string | null
          anulada_por: string | null
          motivo_anulacion: string | null
          cliente: string
          cliente_direccion: string | null
          cliente_email: string | null
          cliente_identificacion: string | null
          cliente_razon_social: string | null
          cliente_telefono: string | null
          comprobante: string | null
          estado: string
          evento_id: string
          fecha: string
          id: string
          metodo_pago: string
          pide_factura: boolean
          registrado_por: string | null
          sin_conexion: boolean
          total_descuento: number
          total_dominga: number
          total_marca: number
          total_pvp: number
          verificada_at: string | null
          verificada_por: string | null
        }
        Insert: {
          anulada_at?: string | null
          anulada_por?: string | null
          motivo_anulacion?: string | null
          cliente?: string
          cliente_direccion?: string | null
          cliente_email?: string | null
          cliente_identificacion?: string | null
          cliente_razon_social?: string | null
          cliente_telefono?: string | null
          comprobante?: string | null
          estado?: string
          evento_id: string
          fecha?: string
          id?: string
          metodo_pago: string
          pide_factura?: boolean
          registrado_por?: string | null
          sin_conexion?: boolean
          total_descuento?: number
          total_dominga?: number
          total_marca?: number
          total_pvp?: number
          verificada_at?: string | null
          verificada_por?: string | null
        }
        Update: {
          anulada_at?: string | null
          anulada_por?: string | null
          motivo_anulacion?: string | null
          cliente?: string
          cliente_direccion?: string | null
          cliente_email?: string | null
          cliente_identificacion?: string | null
          cliente_razon_social?: string | null
          cliente_telefono?: string | null
          comprobante?: string | null
          estado?: string | null
          evento_id?: string
          fecha?: string
          id?: string
          metodo_pago?: string
          pide_factura?: boolean
          registrado_por?: string | null
          sin_conexion?: boolean
          total_descuento?: number
          total_dominga?: number
          total_marca?: number
          total_pvp?: number
          verificada_at?: string | null
          verificada_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "boletas_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boletas_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boletas_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boletas_verificada_por_fkey"
            columns: ["verificada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cierres_caja: {
        Row: {
          cerrado_at: string
          cerrado_por: string | null
          diferencia: number
          dia: string
          efectivo_contado: number
          efectivo_esperado: number
          evento_id: string
          fondo_inicial: number
          id: string
          nota: string | null
          num_anuladas: number
          num_boletas: number
          ventas_efectivo: number
          ventas_tarjeta: number
          ventas_transferencia: number
        }
        Insert: {
          cerrado_at?: string
          cerrado_por?: string | null
          diferencia: number
          dia: string
          efectivo_contado: number
          efectivo_esperado: number
          evento_id: string
          fondo_inicial?: number
          id?: string
          nota?: string | null
          num_anuladas: number
          num_boletas: number
          ventas_efectivo: number
          ventas_tarjeta: number
          ventas_transferencia: number
        }
        Update: {
          cerrado_at?: string
          cerrado_por?: string | null
          diferencia?: number
          dia?: string
          efectivo_contado?: number
          efectivo_esperado?: number
          evento_id?: string
          fondo_inicial?: number
          id?: string
          nota?: string | null
          num_anuladas?: number
          num_boletas?: number
          ventas_efectivo?: number
          ventas_tarjeta?: number
          ventas_transferencia?: number
        }
        Relationships: [
          {
            foreignKeyName: "cierres_caja_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cierres_caja_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
        ]
      }
      evento_colaboradores: {
        Row: {
          accepted_at: string | null
          evento_id: string
          invited_at: string
          profile_id: string
        }
        Insert: {
          accepted_at?: string | null
          evento_id: string
          invited_at?: string
          profile_id: string
        }
        Update: {
          accepted_at?: string | null
          evento_id?: string
          invited_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "evento_colaboradores_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evento_colaboradores_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos: {
        Row: {
          liquidado_fuera: boolean
          creado_por: string | null
          tipo: string
          created_at: string
          descripcion: string | null
          estado: string
          fecha_fin: string | null
          fecha_inicio: string
          id: string
          lugar: string | null
          nombre: string
          owner_id: string
        }
        Insert: {
          liquidado_fuera?: boolean
          creado_por?: string | null
          tipo?: string
          created_at?: string
          descripcion?: string | null
          estado?: string
          fecha_fin?: string | null
          fecha_inicio: string
          id?: string
          lugar?: string | null
          nombre: string
          owner_id: string
        }
        Update: {
          liquidado_fuera?: boolean
          creado_por?: string | null
          tipo?: string
          created_at?: string
          descripcion?: string | null
          estado?: string
          fecha_fin?: string | null
          fecha_inicio?: string
          id?: string
          lugar?: string | null
          nombre?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eventos_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expositores: {
        Row: {
          creado_por: string | null
          comision_dominga: number
          created_at: string
          estado: string
          evento_id: string
          fee_participacion: number
          id: string
          marca_id: string
          nombre: string
          notas: string | null
          pago_envio: number
          tiene_iva: boolean
        }
        Insert: {
          creado_por?: string | null
          comision_dominga?: number
          created_at?: string
          estado?: string
          evento_id: string
          fee_participacion?: number
          id?: string
          marca_id?: string
          nombre: string
          notas?: string | null
          pago_envio?: number
          tiene_iva?: boolean
        }
        Update: {
          creado_por?: string | null
          comision_dominga?: number
          created_at?: string
          estado?: string
          evento_id?: string
          fee_participacion?: number
          id?: string
          marca_id?: string
          nombre?: string
          notas?: string | null
          pago_envio?: number
          tiene_iva?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "expositores_marca_id_fkey"
            columns: ["marca_id"]
            isOneToOne: false
            referencedRelation: "marcas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expositores_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
        ]
      }
      categorias_gasto: {
        Row: {
          activa: boolean
          created_at: string
          id: string
          nombre: string
        }
        Insert: {
          activa?: boolean
          created_at?: string
          id?: string
          nombre: string
        }
        Update: {
          activa?: boolean
          created_at?: string
          id?: string
          nombre?: string
        }
        Relationships: [
        ]
      }
      gastos: {
        Row: {
          archivo: string | null
          categoria_id: string | null
          concepto: string
          creado_por: string | null
          created_at: string
          cuota_numero: number | null
          evento_id: string | null
          fecha: string
          gasto_fijo_id: string | null
          id: string
          mes: string | null
          monto: number
          monto_pagado: number
          nota: string | null
          producto_id: string | null
          saldo: number
        }
        Insert: {
          archivo?: string | null
          categoria_id?: string | null
          concepto: string
          creado_por?: string | null
          created_at?: string
          cuota_numero?: number | null
          evento_id?: string | null
          fecha?: string
          gasto_fijo_id?: string | null
          id?: string
          mes?: string | null
          monto: number
          monto_pagado?: number
          nota?: string | null
          producto_id?: string | null
        }
        Update: {
          archivo?: string | null
          categoria_id?: string | null
          concepto?: string
          creado_por?: string | null
          created_at?: string
          cuota_numero?: number | null
          evento_id?: string | null
          fecha?: string
          gasto_fijo_id?: string | null
          id?: string
          mes?: string | null
          monto?: number
          monto_pagado?: number
          nota?: string | null
          producto_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gastos_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_gasto"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_gasto_fijo_id_fkey"
            columns: ["gasto_fijo_id"]
            isOneToOne: false
            referencedRelation: "gastos_fijos"
            referencedColumns: ["id"]
          },
        ]
      }
      gastos_fijos: {
        Row: {
          activo: boolean
          categoria_id: string | null
          creado_por: string | null
          created_at: string
          cuotas_total: number | null
          desde_mes: string
          dia_pago: number
          id: string
          monto: number
          nombre: string
          notas: string | null
        }
        Insert: {
          activo?: boolean
          categoria_id?: string | null
          creado_por?: string | null
          created_at?: string
          cuotas_total?: number | null
          desde_mes: string
          dia_pago?: number
          id?: string
          monto: number
          nombre: string
          notas?: string | null
        }
        Update: {
          activo?: boolean
          categoria_id?: string | null
          creado_por?: string | null
          created_at?: string
          cuotas_total?: number | null
          desde_mes?: string
          dia_pago?: number
          id?: string
          monto?: number
          nombre?: string
          notas?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gastos_fijos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_gasto"
            referencedColumns: ["id"]
          },
        ]
      }
      gasto_pagos: {
        Row: {
          creado_por: string | null
          created_at: string
          cuenta: string | null
          fecha: string
          gasto_id: string
          id: string
          monto: number
        }
        Insert: {
          creado_por?: string | null
          created_at?: string
          cuenta?: string | null
          fecha: string
          gasto_id: string
          id?: string
          monto: number
        }
        Update: {
          creado_por?: string | null
          created_at?: string
          cuenta?: string | null
          fecha?: string
          gasto_id?: string
          id?: string
          monto?: number
        }
        Relationships: [
          {
            foreignKeyName: "gasto_pagos_gasto_id_fkey"
            columns: ["gasto_id"]
            isOneToOne: false
            referencedRelation: "gastos"
            referencedColumns: ["id"]
          },
        ]
      }
      liquidaciones: {
        Row: {
          acumulada_en: string | null
          comision_dominga: number
          creado_por: string | null
          created_at: string
          evento_id: string
          expositor_id: string
          factura_archivo: string | null
          factura_estado: string
          factura_fecha: string | null
          factura_numero: string | null
          id: string
          marca_id: string
          mes: string | null
          monto_final: number
          monto_pagado: number
          nota: string | null
          pago_estado: string
          periodo_fin: string
          periodo_inicio: string
          saldo_anterior: number
          tiene_iva: boolean
          tipo: string
          total_ajustes: number
          total_cargos: number
          total_cobrado: number
          total_descuento: number
          total_dominga: number
          total_iva: number
          total_lista: number
          total_marca: number
          unidades: number
        }
        Insert: {
          acumulada_en?: string | null
          comision_dominga: number
          creado_por?: string | null
          created_at?: string
          evento_id: string
          expositor_id: string
          factura_archivo?: string | null
          factura_estado?: string
          factura_fecha?: string | null
          factura_numero?: string | null
          id?: string
          marca_id: string
          mes?: string | null
          monto_final?: number
          monto_pagado?: number
          nota?: string | null
          pago_estado?: string
          periodo_fin: string
          periodo_inicio: string
          saldo_anterior?: number
          tiene_iva?: boolean
          tipo: string
          total_ajustes?: number
          total_cargos?: number
          total_cobrado?: number
          total_descuento?: number
          total_dominga?: number
          total_iva?: number
          total_lista?: number
          total_marca?: number
          unidades?: number
        }
        Update: {
          acumulada_en?: string | null
          comision_dominga?: number
          creado_por?: string | null
          created_at?: string
          evento_id?: string
          expositor_id?: string
          factura_archivo?: string | null
          factura_estado?: string
          factura_fecha?: string | null
          factura_numero?: string | null
          id?: string
          marca_id?: string
          mes?: string | null
          monto_final?: number
          monto_pagado?: number
          nota?: string | null
          pago_estado?: string
          periodo_fin?: string
          periodo_inicio?: string
          saldo_anterior?: number
          tiene_iva?: boolean
          tipo?: string
          total_ajustes?: number
          total_cargos?: number
          total_cobrado?: number
          total_descuento?: number
          total_dominga?: number
          total_iva?: number
          total_lista?: number
          total_marca?: number
          unidades?: number
        }
        Relationships: [
          {
            foreignKeyName: "liquidaciones_marca_id_fkey"
            columns: ["marca_id"]
            isOneToOne: false
            referencedRelation: "marcas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidaciones_expositor_id_fkey"
            columns: ["expositor_id"]
            isOneToOne: false
            referencedRelation: "expositores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidaciones_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidaciones_acumulada_en_fkey"
            columns: ["acumulada_en"]
            isOneToOne: false
            referencedRelation: "liquidaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_marca: {
        Row: {
          anulado_at: string | null
          anulado_por: string | null
          comprobante: string | null
          creado_por: string | null
          created_at: string
          fecha: string
          id: string
          marca_id: string
          metodo: string
          monto: number
          motivo_anulacion: string | null
          nota: string | null
        }
        Insert: {
          anulado_at?: string | null
          anulado_por?: string | null
          comprobante?: string | null
          creado_por?: string | null
          created_at?: string
          fecha: string
          id?: string
          marca_id: string
          metodo: string
          monto: number
          motivo_anulacion?: string | null
          nota?: string | null
        }
        Update: {
          anulado_at?: string | null
          anulado_por?: string | null
          comprobante?: string | null
          creado_por?: string | null
          created_at?: string
          fecha?: string
          id?: string
          marca_id?: string
          metodo?: string
          monto?: number
          motivo_anulacion?: string | null
          nota?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_marca_marca_id_fkey"
            columns: ["marca_id"]
            isOneToOne: false
            referencedRelation: "marcas"
            referencedColumns: ["id"]
          },
        ]
      }
      pago_aplicaciones: {
        Row: {
          id: string
          liquidacion_id: string
          monto: number
          pago_id: string
        }
        Insert: {
          id?: string
          liquidacion_id: string
          monto: number
          pago_id: string
        }
        Update: {
          id?: string
          liquidacion_id?: string
          monto?: number
          pago_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pago_aplicaciones_pago_id_fkey"
            columns: ["pago_id"]
            isOneToOne: false
            referencedRelation: "pagos_marca"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_aplicaciones_liquidacion_id_fkey"
            columns: ["liquidacion_id"]
            isOneToOne: false
            referencedRelation: "liquidaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      saldos_iniciales: {
        Row: {
          actualizado_por: string | null
          cuenta: string
          fecha: string
          monto: number
          updated_at: string
        }
        Insert: {
          actualizado_por?: string | null
          cuenta: string
          fecha: string
          monto?: number
          updated_at?: string
        }
        Update: {
          actualizado_por?: string | null
          cuenta?: string
          fecha?: string
          monto?: number
          updated_at?: string
        }
        Relationships: []
      }
      liquidacion_cargos: {
        Row: {
          concepto: string
          creado_por: string | null
          created_at: string
          descripcion: string
          id: string
          liquidacion_id: string
          monto: number
        }
        Insert: {
          concepto: string
          creado_por?: string | null
          created_at?: string
          descripcion: string
          id?: string
          liquidacion_id: string
          monto: number
        }
        Update: {
          concepto?: string
          creado_por?: string | null
          created_at?: string
          descripcion?: string
          id?: string
          liquidacion_id?: string
          monto?: number
        }
        Relationships: [
          {
            foreignKeyName: "liquidacion_cargos_liquidacion_id_fkey"
            columns: ["liquidacion_id"]
            isOneToOne: false
            referencedRelation: "liquidaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      liquidacion_ajustes: {
        Row: {
          creado_por: string | null
          created_at: string
          id: string
          liquidacion_id: string | null
          liquidacion_origen_id: string | null
          marca_id: string
          monto: number
          motivo: string
          venta_id: string | null
        }
        Insert: {
          creado_por?: string | null
          created_at?: string
          id?: string
          liquidacion_id?: string | null
          liquidacion_origen_id?: string | null
          marca_id: string
          monto: number
          motivo: string
          venta_id?: string | null
        }
        Update: {
          creado_por?: string | null
          created_at?: string
          id?: string
          liquidacion_id?: string | null
          liquidacion_origen_id?: string | null
          marca_id?: string
          monto?: number
          motivo?: string
          venta_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "liquidacion_ajustes_liquidacion_id_fkey"
            columns: ["liquidacion_id"]
            isOneToOne: false
            referencedRelation: "liquidaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidacion_ajustes_liquidacion_origen_id_fkey"
            columns: ["liquidacion_origen_id"]
            isOneToOne: false
            referencedRelation: "liquidaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidacion_ajustes_marca_id_fkey"
            columns: ["marca_id"]
            isOneToOne: false
            referencedRelation: "marcas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidacion_ajustes_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidacion_ajustes_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marcas: {
        Row: {
          es_dominga: boolean
          contacto: string | null
          created_at: string
          creado_por: string | null
          comision_dominga: number
          datos_bancarios: string | null
          email: string | null
          id: string
          nombre: string
          notas: string | null
          ruc: string | null
          telefono: string | null
          tiene_iva: boolean
        }
        Insert: {
          es_dominga?: boolean
          contacto?: string | null
          created_at?: string
          creado_por?: string | null
          comision_dominga?: number
          datos_bancarios?: string | null
          email?: string | null
          id?: string
          nombre: string
          notas?: string | null
          ruc?: string | null
          telefono?: string | null
          tiene_iva?: boolean
        }
        Update: {
          es_dominga?: boolean
          contacto?: string | null
          created_at?: string
          creado_por?: string | null
          comision_dominga?: number
          datos_bancarios?: string | null
          email?: string | null
          id?: string
          nombre?: string
          notas?: string | null
          ruc?: string | null
          telefono?: string | null
          tiene_iva?: boolean
        }
        Relationships: []
      }
      producto_costos: {
        Row: {
          cambiado_at: string
          cambiado_por: string | null
          costo_anterior: number | null
          costo_nuevo: number | null
          id: string
          producto_id: string
        }
        Insert: {
          cambiado_at?: string
          cambiado_por?: string | null
          costo_anterior?: number | null
          costo_nuevo?: number | null
          id?: string
          producto_id: string
        }
        Update: {
          cambiado_at?: string
          cambiado_por?: string | null
          costo_anterior?: number | null
          costo_nuevo?: number | null
          id?: string
          producto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "producto_costos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producto_costos_cambiado_por_fkey"
            columns: ["cambiado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      producto_precios: {
        Row: {
          cambiado_at: string
          cambiado_por: string | null
          id: string
          producto_id: string
          pvp_anterior: number
          pvp_nuevo: number
        }
        Insert: {
          cambiado_at?: string
          cambiado_por?: string | null
          id?: string
          producto_id: string
          pvp_anterior: number
          pvp_nuevo: number
        }
        Update: {
          cambiado_at?: string
          cambiado_por?: string | null
          id?: string
          producto_id?: string
          pvp_anterior?: number
          pvp_nuevo?: number
        }
        Relationships: [
          {
            foreignKeyName: "producto_precios_cambiado_por_fkey"
            columns: ["cambiado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producto_precios_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      productos: {
        Row: {
          costo_unitario: number | null
          creado_por: string | null
          cantidad: number
          codigo: string | null
          created_at: string
          descripcion: string
          expositor_id: string
          id: string
          iva_unitario: number | null
          margen_dominga: number | null
          margen_marca: number | null
          precio_base: number | null
          pvp: number
          vendidos: number
        }
        Insert: {
          costo_unitario?: number | null
          creado_por?: string | null
          cantidad?: number
          codigo?: string | null
          created_at?: string
          descripcion: string
          expositor_id: string
          id?: string
          iva_unitario?: number | null
          margen_dominga?: number | null
          margen_marca?: number | null
          precio_base?: number | null
          pvp: number
          vendidos?: number
        }
        Update: {
          costo_unitario?: number | null
          creado_por?: string | null
          cantidad?: number
          codigo?: string | null
          created_at?: string
          descripcion?: string
          expositor_id?: string
          id?: string
          iva_unitario?: number | null
          margen_dominga?: number | null
          margen_marca?: number | null
          precio_base?: number | null
          pvp?: number
          vendidos?: number
        }
        Relationships: [
          {
            foreignKeyName: "productos_expositor_id_fkey"
            columns: ["expositor_id"]
            isOneToOne: false
            referencedRelation: "expositores"
            referencedColumns: ["id"]
          },
        ]
      }
      promocion_productos: {
        Row: {
          producto_id: string
          promocion_id: string
        }
        Insert: {
          producto_id: string
          promocion_id: string
        }
        Update: {
          producto_id?: string
          promocion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promocion_productos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promocion_productos_promocion_id_fkey"
            columns: ["promocion_id"]
            isOneToOne: false
            referencedRelation: "promociones"
            referencedColumns: ["id"]
          },
        ]
      }
      promociones: {
        Row: {
          activa: boolean
          combinable: boolean
          created_at: string
          creado_por: string | null
          dias_semana: number[] | null
          expositor_id: string
          fecha_fin: string | null
          fecha_inicio: string | null
          id: string
          lleva: number | null
          nombre: string
          paga: number | null
          porcentaje: number | null
          precio: number | null
          tipo: string
          todos_los_productos: boolean
        }
        Insert: {
          activa?: boolean
          combinable?: boolean
          created_at?: string
          creado_por?: string | null
          dias_semana?: number[] | null
          expositor_id: string
          fecha_fin?: string | null
          fecha_inicio?: string | null
          id?: string
          lleva?: number | null
          nombre: string
          paga?: number | null
          porcentaje?: number | null
          precio?: number | null
          tipo: string
          todos_los_productos?: boolean
        }
        Update: {
          activa?: boolean
          combinable?: boolean
          created_at?: string
          creado_por?: string | null
          dias_semana?: number[] | null
          expositor_id?: string
          fecha_fin?: string | null
          fecha_inicio?: string | null
          id?: string
          lleva?: number | null
          nombre?: string
          paga?: number | null
          porcentaje?: number | null
          precio?: number | null
          tipo?: string
          todos_los_productos?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "promociones_expositor_id_fkey"
            columns: ["expositor_id"]
            isOneToOne: false
            referencedRelation: "expositores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          nombre: string
          rol: string
        }
        Insert: {
          created_at?: string
          email: string
          id: string
          nombre: string
          rol?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          nombre?: string
          rol?: string
        }
        Relationships: []
      }
      registro_errores: {
        Row: {
          created_at: string
          detalle: Json | null
          evento_id: string | null
          id: string
          mensaje: string
          origen: string
          ruta: string | null
          usuario_id: string | null
        }
        Insert: {
          created_at?: string
          detalle?: Json | null
          evento_id?: string | null
          id?: string
          mensaje: string
          origen: string
          ruta?: string | null
          usuario_id?: string | null
        }
        Update: {
          created_at?: string
          detalle?: Json | null
          evento_id?: string | null
          id?: string
          mensaje?: string
          origen?: string
          ruta?: string | null
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registro_errores_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_errores_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ventas: {
        Row: {
          liquidacion_id: string | null
          costo_unitario: number | null
          boleta_id: string
          cantidad: number
          created_at: string
          descripcion: string
          descuento: number
          evento_id: string
          expositor_id: string
          id: string
          margen_dominga: number
          margen_dominga_unitario: number
          margen_marca: number
          margen_marca_unitario: number
          producto_id: string
          promocion_id: string | null
          promocion_nombre: string | null
          pvp: number
          pvp_unitario: number
        }
        Insert: {
          liquidacion_id?: string | null
          costo_unitario?: number | null
          boleta_id: string
          cantidad?: number
          created_at?: string
          descripcion: string
          descuento?: number
          evento_id: string
          expositor_id: string
          id?: string
          margen_dominga: number
          margen_dominga_unitario: number
          margen_marca: number
          margen_marca_unitario: number
          producto_id: string
          promocion_id?: string | null
          promocion_nombre?: string | null
          pvp: number
          pvp_unitario: number
        }
        Update: {
          liquidacion_id?: string | null
          costo_unitario?: number | null
          boleta_id?: string
          cantidad?: number
          created_at?: string
          descripcion?: string
          descuento?: number
          evento_id?: string
          expositor_id?: string
          id?: string
          margen_dominga?: number
          margen_dominga_unitario?: number
          margen_marca?: number
          margen_marca_unitario?: number
          producto_id?: string
          promocion_id?: string | null
          promocion_nombre?: string | null
          pvp?: number
          pvp_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "ventas_boleta_id_fkey"
            columns: ["boleta_id"]
            isOneToOne: false
            referencedRelation: "boletas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_expositor_id_fkey"
            columns: ["expositor_id"]
            isOneToOne: false
            referencedRelation: "expositores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_promocion_id_fkey"
            columns: ["promocion_id"]
            isOneToOne: false
            referencedRelation: "promociones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      liquidacion_marca: {
        Row: {
          balance_real: number | null
          comision_dominga: number | null
          estado: string | null
          evento_id: string | null
          expositor_id: string | null
          fee_participacion: number | null
          nombre: string | null
          pago_envio: number | null
          tiene_iva: boolean | null
          total_descuento: number | null
          total_margen_dominga: number | null
          total_margen_marca: number | null
          total_ventas: number | null
          valor_a_transferir: number | null
        }
        Relationships: []
      }
      ventas_con_datos_facturacion: {
        Row: {
          boleta_id: string | null
          cliente_direccion: string | null
          cliente_email: string | null
          cliente_identificacion: string | null
          cliente_razon_social: string | null
          cliente_telefono: string | null
          evento_id: string | null
          fecha: string | null
          items: Json | null
          metodo_pago: string | null
          total_pvp: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      anular_boleta: {
        Args: { p_boleta_id: string; p_motivo?: string }
        Returns: undefined
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_collaborator_of: { Args: { p_evento_id: string }; Returns: boolean }
      is_member: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_owner_of: { Args: { p_evento_id: string }; Returns: boolean }
      registrar_boleta: {
        Args: {
          p_cliente: string | null
          p_cliente_direccion: string | null
          p_cliente_email: string | null
          p_cliente_identificacion: string | null
          p_cliente_razon_social: string | null
          p_cliente_telefono: string | null
          p_evento_id: string
          p_items: Json
          p_metodo_pago: string
          p_pide_factura: boolean
          p_comprobante?: string | null
          p_id?: string | null
          p_fecha?: string | null
        }
        Returns: string
      }
      cerrar_evento: {
        Args: { p_evento_id: string }
        Returns: number
      }
      cerrar_mes_vitrina: {
        Args: { p_evento_id: string; p_mes: string }
        Returns: number
      }
      deshacer_corte: {
        Args: { p_liquidacion_id: string }
        Returns: undefined
      }
      registrar_pago_marca: {
        Args: {
          p_marca_id: string
          p_fecha: string
          p_monto: number
          p_metodo: string
          p_comprobante: string
          p_nota: string
          p_aplicaciones: Json
        }
        Returns: string
      }
      anular_pago_marca: {
        Args: { p_pago_id: string; p_motivo: string }
        Returns: undefined
      }
      generar_gastos_fijos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      agregar_ajuste: {
        Args: { p_liquidacion_id: string; p_monto: number; p_motivo: string }
        Returns: string
      }
      unir_marcas: {
        Args: { p_origen: string; p_destino: string }
        Returns: undefined
      }
      normalizar_nombre: {
        Args: { p: string }
        Returns: string
      }
      verificar_transferencia: {
        Args: { p_boleta_id: string; p_verificada: boolean; p_comprobante?: string | null }
        Returns: undefined
      }
      cerrar_caja: {
        Args: {
          p_evento_id: string
          p_dia: string
          p_fondo_inicial: number
          p_efectivo_contado: number
          p_nota?: string | null
        }
        Returns: string
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

// Aliases convenientes
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"]
export type Insert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"]
export type Update<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"]
export type Views<T extends keyof Database["public"]["Views"]> =
  Database["public"]["Views"][T]["Row"]
