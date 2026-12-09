# CLAUDE.md — Guía completa para Claude Code

Este archivo documenta la aplicación Dominga para que cualquier sesión de Claude Code pueda entender el proyecto completo sin necesidad de preguntar.

---

## Qué hace esta aplicación y por qué existe

Dominga organiza **eventos pop-up de retail** en Guayaquil (Ecuador) donde varias marcas locales venden en consignación. Hasta ahora el flujo era manual: hojas de cálculo + WhatsApp. Con 11+ marcas y varias vendedoras atendiendo al mismo tiempo, el método manual generaba errores de stock y cálculos incorrectos de liquidación.

Esta app reemplaza ese flujo:
- Durante el evento, cada vendedora registra ventas desde su celular
- El stock se descuenta atómicamente (no se puede sobrevender aunque dos personas vendan el mismo ítem a la vez)
- Al cierre, la app calcula automáticamente cuánto le corresponde a cada marca y cuánto a Dominga

La dueña es **Doménica Cepeda** (`domenicacepedanogales@gmail.com`). La app está en producción en `https://dominga-app.vercel.app`.

---

## Modelo de negocio (fuente de verdad financiera)

Estas reglas determinan toda la lógica de cálculo. No inventar variantes.

### Reparto por venta

```
margen_dominga = pvp × (comision_dominga / 100)
margen_marca   = pvp × (1 - comision_dominga / 100)
```

- Si la marca **tiene IVA 15%**: el PVP ya lo incluye. Se desglosa `precio_base = pvp / 1.15`, `iva_unitario = pvp - precio_base`. El reparto sigue aplicándose sobre el PVP completo.
- Todos los valores monetarios se redondean a 2 decimales (`Math.round(n * 100) / 100`).
- **Órdenes de ingreso**: si la marca tiene IVA, el PVP se ingresa con el 15% incluido; si no tiene IVA, se ingresa sin IVA. Si la orden trae un IVA distinto al de la marca, la app no elige sola: al importar pregunta si se corrigen los precios (la marca queda como está) o si se cambia el IVA de la marca (en el espacio y la ficha) y se usan los precios de la orden (`lib/orden-ingreso.ts`). Los márgenes siempre se calculan con la regla de reparto; nunca se adoptan los de la orden.
- Defaults por evento: comisión 30%, fee $50, envío $0.

### Liquidación final por marca

```
balance_real      = total_margen_marca - fee_participacion (si no está pagado) - pago_envio
valor_a_transferir = max(0, balance_real)
```

- Si `estado = 'pagado'` → el fee ya fue cobrado de antemano, **no** se descuenta del balance.
- Si el balance es negativo, se muestra `$0.00` a transferir pero se registra el saldo deudor.
- Las boletas anuladas no cuentan en ningún cálculo.

### Promociones (desde `0011_promociones.sql`)

- Cada promo es de una marca y aplica a los productos que la marca indique (o a todos). Tipos: segunda unidad con X% (`segundo_descuento`), 2x1/3x2 (`nxm`), % de descuento (`porcentaje`) y precio por cantidad (`precio_cantidad`). Tienen nombre visible, fechas y días opcionales, encendido/apagado y `combinable` (mezclar productos distintos; el descuento va a los más baratos).
- El descuento se resta del PVP: `ventas.pvp` es lo cobrado por la línea y `ventas.descuento` lo descontado. Con descuento, `margen_dominga = round(cobrado × comision / 100, 2)` y `margen_marca = cobrado − margen_dominga`. Sin descuento se usa el cálculo de siempre.
- El IVA no cambia de regla: es informativo y va incluido en lo cobrado (el reporte por marca desglosa la base sobre el precio con descuento).
- El cálculo vive en `lib/promociones.ts` (centavos, cada unidad recibe como mucho una promo, primero la que más descuenta). Corre en el celular para mostrar el total y en `registrarBoleta` para validarlo: si no coincide en una venta en vivo pide confirmar de nuevo; en una venta guardada sin conexión se respeta lo cobrado y queda en el registro técnico. El RPC valida que el descuento esté entre 0 y el precio y que la promo sea de la marca del producto.

### Productos propios (desde `0013_productos_propios.sql`)

- Son los productos de la ficha de marca con `es_dominga` ("Dominga"). Su participación en cada espacio tiene comisión 100%, sin fee ni envío (trigger `expositores_dominga`), así que todo lo cobrado es de Dominga y no se liquida a nadie.
- `productos.costo_unitario` es opcional. Cada venta guarda el costo de ese momento en `ventas.costo_unitario` (trigger `ventas_guardar_costo`); las ventas anteriores a la fase E no tienen costo.
- Ganancia = cobrado − costo × cantidad, solo sobre ventas con costo (`lib/productos-propios.ts`). En Reportes, "Utilidad neta" resta también el costo de los propios vendidos.
- En Inventario se crean con "Producto propio" o eligiendo el tipo "Propio" en el formulario; si Dominga no está en el espacio, `createProductoPropio` la suma.

### Cortes y liquidaciones (desde `0014_liquidaciones.sql`)

- Un corte congela lo vendido por una marca en un período y genera una fila en `liquidaciones` (totales copiados, no recalculados después). Cada venta incluida queda con `ventas.liquidacion_id`; el trigger `proteger_venta_liquidada` impide editarla o moverla a otro corte.
- **Pop-up**: `cerrar_evento(evento)` corta las ventas de las marcas del pop-up (no las de la Vitrina vendidas ahí) y deja el evento `cerrado`. Descuenta el stand (`fee_participacion`, solo en el primer corte y si `estado <> 'pagado'`) y el envío. Si llegan ventas después, volver a llamarlo crea un corte complementario.
- **Vitrina**: `cerrar_mes_vitrina(evento, 'AAAA-MM')` corta las ventas hasta fin de mes (incluye lo vendido en pop-ups) y descuenta el fee mensual una vez por mes. El primer mes es diciembre 2026.
- Los pop-ups con `eventos.liquidado_fuera` (Pop-Up #4, Fuerza Natural, Cuenca) se pagaron fuera de la app y no se cortan. Los productos propios (`es_dominga`) no generan liquidación.
- `monto_final = total_marca − cargos + ajustes + saldo_anterior`. Si sale negativo queda `acumulado` y se resta en el siguiente corte de la marca. `pago_estado` se calcula solo; a mano solo se cambia entre `pendiente` y `acumulado` (acumular un monto positivo para pagarlo después).
- Correcciones después del corte: `agregar_ajuste` (entra en la misma liquidación si aún es editable, si no queda pendiente para el siguiente corte). Anular una boleta ya cortada crea un ajuste de −margen_marca automático. `deshacer_corte` borra la liquidación si no tiene pagos ni se sumó a otra.
- Facturas de la marca: estado, número, fecha y archivo en el bucket privado `facturas` (solo admins, URL firmada).
- `lib/liquidaciones.ts` replica el cálculo para la vista previa (`previsualizarCorte`) y arma el reporte; `lib/liquidacion-pdf.ts` genera el PDF para la marca (import dinámico).

### Pagos a marcas (desde `0015_pagos_marca.sql`)

- Un pago (`pagos_marca`: fecha, monto, método transferencia/efectivo, comprobante, nota) se reparte entre una o varias liquidaciones de la misma marca (`pago_aplicaciones`). Se registra con `registrar_pago_marca`, que exige que el reparto sume el monto y que ninguna liquidación reciba más de lo que le falta.
- `liquidaciones.monto_pagado` y `pago_estado` (`parcial` / `pagado`) se recalculan con cada pago. Una liquidación con pagos ya no es editable: descuentos y ajustes nuevos van al siguiente corte.
- Los pagos no se borran: `anular_pago_marca` los marca como anulados con motivo y devuelve lo pagado a pendiente. Una liquidación con pagos (aunque estén anulados) no se puede deshacer.
- La app propone el reparto de lo más antiguo a lo más nuevo (`lib/pagos.ts`), o primero la liquidación desde la que se abrió ("Registrar pago" en su detalle lleva a `/marcas/[id]?pagar=<liquidación>`).

### Gastos (desde `0016_gastos.sql` y `0017_gastos_saldo.sql`)

- `gastos` corresponde a la Vitrina/Dominga en general (`evento_id` y `producto_id` nulos), a un evento (`evento_id`) o a un producto propio (`producto_id`). Tiene categoría (`categorias_gasto`, editables y ocultables), nota y foto de la factura/recibo (bucket privado `gastos`).
- Los pagos van en `gasto_pagos` (fecha, monto, cuenta `banco`/`efectivo`) y aceptan pagos parciales; un trigger mantiene `gastos.monto_pagado` y no deja pagar de más. `saldo` (columna generada) = lo que falta. Los gastos anteriores a la fase D quedaron pagados con cuenta sin especificar.
- Gastos fijos (`gastos_fijos`): monto, día de pago, categoría, mes de inicio y, si son cuotas, cuántas. `generar_gastos_fijos()` crea el gasto de cada mes que falte (no repite: índice único por fijo y mes) y se llama al abrir `/gastos`. Las cuotas se numeran y paran al llegar al total. Los fijos no se borran: se pausan.
- Cargados: Pago a Vicky $50, Verificación de Instagram $10 y Cuota mensual $500 (14 cuotas), todos el día 1 desde diciembre 2026.
- Las cuentas son dos: banco y efectivo (los pagos a marcas usan transferencia = banco, efectivo = efectivo).

### Cuentas (desde `0018_saldos_iniciales.sql`)

- `/cuentas` ("¿Cómo están las cuentas?", solo admins) se calcula en vivo con `lib/cuentas.ts`; no guarda totales.
- **Debería haber** en cada cuenta = saldo de partida (`saldos_iniciales`: fecha y monto por cuenta, editable) + ventas cobradas − pagos a marcas − gastos pagados, desde esa fecha. Efectivo va a efectivo; tarjeta y transferencia al banco (las transferencias solo cuando están verificadas). Pagos a marcas: transferencia = banco.
- **Les debes a las marcas** = liquidaciones sin pagar (incluye acumuladas) + margen de ventas que todavía no entran en un corte + ajustes pendientes. No cuenta productos propios ni pop-ups `liquidado_fuera`.
- **Te deben** = marcas con saldo a favor de Dominga + transferencias de clientes sin verificar.
- **Dinero realmente tuyo** = debería haber − les debes a las marcas − gastos pendientes.

### Réplica TypeScript

`lib/calculos.ts` replica esta lógica para previews en formularios. La fuente de verdad es la base de datos (triggers). Si hay divergencia, gana la DB.

---

## Stack y versiones

| Capa | Tecnología | Versión |
|---|---|---|
| Framework | Next.js (App Router) | 14.2.30 |
| Lenguaje | TypeScript | 5.6.x, estricto |
| Estilos | TailwindCSS | 3.4.x |
| DB / Auth / Realtime | Supabase (PostgreSQL + RLS) | `@supabase/ssr` 0.10.x |
| IA (bulk import) | Anthropic Claude API | `anthropic` SDK, `@anthropic-ai/sdk` |
| Parseo archivos | xlsx + papaparse | — |
| PDF | jspdf + jspdf-autotable | 4.x / 5.x |
| Forms | react-hook-form + zod | — |
| Iconos | lucide-react | 0.460.x |
| Runtime | Bun | 1.x |
| PWA | next-pwa | 5.6.x |
| Deploy | Vercel | — |
| Test | Bun test | — |

---

## Estructura de carpetas

```
/
├── app/
│   ├── (auth)/              # Rutas públicas: login y signup
│   │   ├── login/
│   │   │   ├── page.tsx         # Server Component wrapper con <Suspense>
│   │   │   └── LoginClient.tsx  # Client Component con la UI real
│   │   └── signup/
│   │       └── page.tsx
│   ├── (app)/               # Rutas protegidas (requieren sesión)
│   │   ├── layout.tsx           # Header + EventoSelector
│   │   └── eventos/
│   │       ├── page.tsx         # Lista de eventos del owner
│   │       ├── nuevo/page.tsx   # Crear evento
│   │       └── [id]/
│   │           ├── layout.tsx       # Nav por tabs del evento
│   │           ├── page.tsx         # Dashboard/resumen del evento
│   │           ├── expositores/     # Módulo Marcas
│   │           ├── inventario/      # Módulo Inventario
│   │           ├── promociones/     # Promociones por marca (solo admins; se abre desde Marcas)
│           ├── ventas/          # Módulo Ventas
│   │           ├── reportes/        # Módulo Reportes + Liquidación
│   │           └── cortes/          # Cerrar evento / mes de Vitrina y lista de liquidaciones (solo admins; se abre desde Reportes)
│   ├── actions/             # Server Actions (lógica de escritura)
│   │   ├── auth.ts          ├── eventos.ts  ├── expositores.ts
│   │   ├── productos.ts     ├── ventas.ts   ├── gastos.ts
│   │   └── importar.ts          # Bulk import con IA (Claude API)
│   ├── auth/callback/       # Route handler para magic links
│   └── globals.css
├── components/
│   ├── ui/                  # Header, EventoNav, EventoSelector
│   ├── eventos/             # EventoForm
│   ├── expositores/         # ExpositorCard, ExpositorFormModal, ExpositoresClient
│   ├── inventario/          # InventarioClient, ProductoCard, ProductoDetalleModal (ficha), ProductoFormModal, BulkImportModal
│   ├── ventas/              # BoletaBuilder, BoletasHistory, BoletaDetalleModal, TransferenciaVerificacion, ExportVentasExcel
│   ├── caja/                # CierreCaja, DescargasCaja
│   ├── promociones/         # PromocionesClient, PromocionFormModal, PromoTag
│   ├── liquidaciones/       # CortesClient, LiquidacionDetalle (ajustes, factura, PDF), EstadoChips
│   ├── pagos/               # PagosMarca: registrar pago con reparto, historial, anular y avisar por WhatsApp
│   ├── gastos/              # GastoForm, GastoFila (pagar, pagos, archivo), GastosFijos, Categorias, mapear (select + vista)
│   └── reportes/            # LiquidacionCard, GastosPanel, ExportCSV, ReporteMarcaAcciones, VentasMarcaModal
├── lib/
│   ├── calculos.ts          # Réplica TS de triggers financieros (solo para UI)
│   ├── reporte-marca.ts     # Arma el reporte por marca: ventas agrupadas + inventario sobrante
│   ├── reporte-marca-archivos.ts # Genera PDF (jspdf) y Excel (xlsx) del reporte; se importa dinámicamente
│   ├── errores.ts           # mensajeAmigable(): traduce errores de Postgres/red a mensajes claros
│   ├── registro.ts          # registrarError() y fallo(): guardan el detalle técnico en registro_errores (solo servidor)
│   ├── cola-ventas.ts       # Ventas guardadas en el celular (localStorage) cuando no hay conexión
│   ├── sincronizar-ventas.ts # Reenvía la cola con el mismo id de boleta (no duplica)
│   ├── caja.ts              # Día en hora de Ecuador, resumen del día por método/vendedora/marca y cuadre de caja
│   ├── promociones.ts       # Motor de promociones (vigencia, descuentos por unidad, textos)
│   ├── marcas.ts            # normalizarNombre() (igual a la función SQL) y posiblesDuplicados()
│   ├── productos-propios.ts # Margen (precio − costo) y ganancia por producto propio
│   ├── liquidaciones.ts     # Meses cerrables, vista previa del corte y datos del reporte para la marca
│   ├── liquidacion-pdf.ts   # PDF de la liquidación (jspdf); se importa dinámicamente
│   ├── pagos.ts             # Reparto propuesto de un pago entre liquidaciones y textos del desglose
│   ├── gastos.ts            # Estado y saldo de un gasto, avance de cuotas, meses
│   ├── cuentas.ts           # Debería haber por cuenta, deuda por marca, cobrado por método
│   ├── orden-ingreso.ts     # Lee la orden de ingreso (Excel/CSV) sin IA; nombre + detalle → descripción
│   ├── excel.ts             # descargarExcel(): arma y baja un .xlsx con import dinámico de xlsx
│   ├── boletas.ts           # Select, tipos y mapeo de boletas con detalle; marcas vendibles en un espacio; motivos de anulación
│   ├── utils.ts             # Helpers genéricos (cn, formatMoney, formatDate, formatDateTime en 24 h)
│   └── supabase/
│       ├── client.ts        # createBrowserClient (Client Components)
│       ├── server.ts        # createServerClient (Server Components / Actions)
│       ├── middleware.ts    # updateSession para refrescar cookies
│       └── types.ts         # Tipos auto-generados de Supabase (no editar a mano)
├── supabase/
│   ├── migrations/
│   │   ├── 0001_init.sql              # Schema completo, triggers, RPC, vistas, RLS
│   │   ├── 0002_fix_liquidacion_fee_pagado.sql
│   │   ├── 0003_boleta_estado_anulacion.sql
│   │   ├── 0004_facturacion_excluir_anuladas.sql
│   │   ├── 0005_vistas_security_invoker.sql   # Las vistas aplican el RLS de quien consulta
│   │   ├── 0006_equipo_espacios_auditoria.sql # Roles admin/vendedora/pendiente, Vitrina, registro de quién
│   │   ├── 0007_perfiles_visibles_equipo.sql  # Admins y vendedoras ven los nombres del resto del equipo
│   │   ├── 0008_caja_transferencias.sql       # Comprobante y verificación de transferencias, cierres_caja
│   │   ├── 0009_transferencias_pasadas_verificadas.sql # Marca como verificadas las transferencias anteriores a dic 2026
│   │   ├── 0010_errores_reintentos.sql        # registrar_boleta idempotente (p_id, p_fecha), boletas.sin_conexion, registro_errores
│   │   ├── 0011_promociones.sql               # promociones, promocion_productos, ventas.descuento/promocion_id, liquidacion_marca.total_descuento
│   │   ├── 0012_marcas.sql                    # marcas (una ficha por marca real), expositores.marca_id, unir_marcas()
│   │   ├── 0013_productos_propios.sql         # marcas.es_dominga, productos.costo_unitario, producto_costos, ventas.costo_unitario
│   │   ├── 0014_liquidaciones.sql             # liquidaciones, cargos, ajustes, ventas.liquidacion_id, cerrar_evento, cerrar_mes_vitrina, bucket facturas
│   │   ├── 0015_pagos_marca.sql               # pagos_marca, pago_aplicaciones, registrar_pago_marca, anular_pago_marca
│   │   ├── 0016_gastos.sql                    # categorias_gasto, gastos_fijos, gasto_pagos, gastos ampliado, generar_gastos_fijos, bucket gastos
│   │   ├── 0017_gastos_saldo.sql              # gastos.saldo (lo que falta pagar)
│   │   └── 0018_saldos_iniciales.sql          # Saldo de partida del banco y del efectivo
│   └── seed.sql             # Pop-Up #4 + 11 marcas iniciales (idempotente)
├── __tests__/
│   ├── calculos.test.ts     # 100% cobertura de lib/calculos.ts con bun test
│   └── reporte-marca.test.ts
├── public/
│   ├── manifest.json        # PWA manifest
│   ├── icon-192.png / icon-512.png / apple-touch-icon.png / favicon-32.png  # "D" rosa sobre bordó
│   └── brand/               # logo-horizontal.png (header) y logo-vertical.png (login), en bordó
├── assets/
│   └── Dominga Manual de Marca.pdf
├── middleware.ts            # Protección de rutas vía Supabase session
└── next.config.mjs          # Config Next.js + next-pwa
```

---

## Variables de entorno requeridas

Nunca commitear valores. Crear `.env.local` con estas claves:

```bash
NEXT_PUBLIC_SUPABASE_URL=         # URL del proyecto Supabase (pública)
NEXT_PUBLIC_SUPABASE_ANON_KEY=    # Anon key de Supabase (pública, se expone al cliente)
SUPABASE_SERVICE_ROLE_KEY=        # Service role key (PRIVADA, solo server-side)
ANTHROPIC_API_KEY=                # API key de Anthropic para bulk import
```

El proyecto Supabase en producción es `snmhninlktyooswnuihi`.

---

## Comandos para correr en local

```bash
bun install          # instalar dependencias
bun run dev          # servidor de desarrollo en localhost:3000
bun run build        # build de producción
bun run typecheck    # verificar TypeScript sin emitir
bun run lint         # ESLint
bun test             # tests unitarios (calculos.test.ts)
```

---

## Base de datos — schema resumido

Tablas principales (todas con RLS activado):

| Tabla | Propósito |
|---|---|
| `profiles` | Extiende `auth.users`. Tiene `rol: 'owner' | 'colaborador'`. |
| `eventos` | Cada pop-up. `owner_id` FK a profiles. Estados: `planeacion / en_curso / cerrado`. |
| `evento_colaboradores` | Vendedoras invitadas a un evento (relación M:M). |
| `marcas` | Ficha única de cada marca real (contacto, RUC, datos bancarios, comisión e IVA por defecto). `es_dominga` marca la ficha de productos propios (solo una). |
| `producto_costos` | Historial de cambios de costo de productos propios (lo llena un trigger). |
| `expositores` | Participación de una marca en un espacio (`marca_id`). Tiene `tiene_iva`, `comision_dominga`, `fee_participacion`, `pago_envio`, `estado`. |
| `productos` | SKUs de una marca. Columnas calculadas por trigger: `precio_base`, `iva_unitario`, `margen_marca`, `margen_dominga`. Constraint: `vendidos <= cantidad`. |
| `boletas` | Cabecera de una venta. Tiene `metodo_pago`, `pide_factura`, datos del cliente para factura, `estado: 'registrada' | 'anulada'`. |
| `ventas` | Líneas de una boleta. Cachea `margen_marca` y `margen_dominga` al momento de la venta. `pvp` es lo cobrado; `descuento`, `promocion_id` y `promocion_nombre` guardan la promo aplicada. |
| `promociones` / `promocion_productos` | Promos de una marca y los productos a los que aplican. |
| `gastos` | Gastos generales, de un evento o de un producto propio (solo admins). Ver sección Gastos. |
| `gastos_fijos` / `gasto_pagos` / `categorias_gasto` | Gastos que se repiten cada mes, pagos (parciales) de cada gasto con su cuenta, y categorías. |
| `liquidaciones` | Un corte por marca y período (pop-up o mes de Vitrina): totales, cargos, ajustes, saldo anterior, monto final, estado de pago y factura. Solo admins; se crean con RPC. |
| `liquidacion_cargos` / `liquidacion_ajustes` | Descuentos a la marca (stand, fee, envío, otro) y correcciones con motivo. |
| `pagos_marca` / `pago_aplicaciones` | Pagos a marcas y cuánto de cada pago va a cada liquidación. Solo admins; se escriben con RPC. |

Vistas: `liquidacion_marca`, `ventas_con_datos_facturacion`.

RPC transaccional: `registrar_boleta(p_evento_id, p_metodo_pago, ...)` — registra la boleta y todas sus líneas en una sola transacción, verificando y decrementando stock atómicamente. Si falta stock en cualquier ítem, hace rollback completo.

---

## Decisiones de arquitectura

### 1. Lógica financiera en DB (triggers), no en el cliente
Los triggers en PostgreSQL calculan `margen_marca`, `margen_dominga`, `precio_base`, `iva_unitario` al insertar/actualizar productos. Esto garantiza que los números son correctos sin importar quién usa la app o desde qué dispositivo. La réplica en `lib/calculos.ts` solo sirve para mostrar previews en formularios.

### 2. RPC transaccional para ventas (`registrar_boleta`)
Las mutaciones de ventas nunca se hacen como múltiples llamadas desde el cliente. Un solo RPC en PostgreSQL bloquea los productos, verifica stock y registra todo. Esto evita overselling cuando hay dos vendedoras actuando sobre el mismo SKU simultáneamente.

### 3. Server Components por defecto
Solo se usan Client Components donde hay estado de React, hooks o suscripciones Realtime. Todo lo demás es Server Component para reducir JS al cliente y mantener el bundle pequeño en móvil.

### 4. `<Suspense>` en la página de login
`LoginClient.tsx` usa `useSearchParams()`. Next.js 14 requiere que cualquier Client Component que use `useSearchParams` esté envuelto en `<Suspense>` dentro de un Server Component padre, o fallará el prerendering en build. `page.tsx` es el Server Component wrapper; `LoginClient.tsx` tiene toda la lógica.

### 5. Roles, espacios y RLS
Roles en `profiles.rol` (desde `0006_equipo_espacios_auditoria.sql`):
- **admin**: ve y administra todos los espacios, marcas, inventario, reportes, gastos y el equipo (`/equipo`).
- **vendedora**: ve todos los espacios, vende y anula en cualquiera y ve Reportes. No edita marcas ni inventario y no ve gastos.
- **pendiente**: cuenta recién creada; no ve nada hasta que una admin le asigna rol. Es el default de `handle_new_user`.
- `is_owner_of(evento)` = es admin; `is_collaborator_of(evento)` = es admin o vendedora. Se conservaron esos nombres para no reescribir las políticas de `0001_init.sql`. `evento_colaboradores` ya no se usa.
- El trigger `proteger_rol` impide que alguien que no es admin cambie roles y que el equipo se quede sin admins.
- En la app: `getPerfil()` (`lib/perfil.ts`, cacheado por request) y `lib/roles.ts` (sin código de servidor, usable en Client Components).

Espacios de venta: la tabla sigue llamándose `eventos`, con `tipo` = `evento` (temporal, `fecha_fin` obligatoria) o `vitrina` (permanente, `fecha_fin` nula). Cada espacio tiene su propio inventario. En un Evento se pueden vender productos de la Vitrina: la boleta y las ventas quedan con el `evento_id` donde se vendió, y el stock y la liquidación son de la marca de la Vitrina (`liquidacion_marca` agrupa por expositor). Por eso Reportes filtra el detalle por `expositores.evento_id` y no por `ventas.evento_id`.

Registro de quién: `boletas.registrado_por`, `boletas.anulada_por/anulada_at/motivo_anulacion`, `creado_por` en eventos/expositores/productos/gastos, y `producto_precios` (historial de cambios de PVP, lo llena un trigger). Las boletas tienen dos relaciones con `profiles`: al embeber hay que nombrarla (`profiles!boletas_registrado_por_fkey(nombre)`).

### 6. Tipos Supabase (`lib/supabase/types.ts`)
Generados con `supabase gen types typescript`. **No editar a mano.** Al hacer cambios al schema, regenerar con:
```bash
bunx supabase gen types typescript --project-id snmhninlktyooswnuihi > lib/supabase/types.ts
```

### 7. `typedRoutes` desactivado
`experimental.typedRoutes` fue desactivado en `next.config.mjs` porque genera errores `RouteImpl<string>` con rutas dinámicas construidas programáticamente (e.g., `` `/eventos/${id}/expositores` ``).

---

## Convenciones del código

- **TypeScript estricto**: `strict: true` + `noUncheckedIndexedAccess: true`. Sin `any`.
- **Sin comentarios obvios**: solo comentar el "por qué" cuando no es evidente (workarounds, invariantes ocultas). No explicar qué hace el código si los nombres ya lo dicen.
- **Código en inglés, comentarios en español**.
- **Sin emojis** en producción. Lucide React para iconografía.
- **Sin gradientes**. Paleta del Manual de Marca en `tailwind.config.ts`: `rose-*` va del rosa de marca (#FD9BB8) al bordó (#7F2D38), `cream-*` es el beige (`cream-300` = beige oficial #DDC8C0), `peri-*` es el periwinkle (#6677DA = `peri-500`) y `brand.*` tiene el resto de colores oficiales. Uso: bordó para botones principales, montos negativos y errores; periwinkle para links, etiquetas informativas, íconos, pestaña activa, opciones elegidas y barras de avance (como texto solo `peri-700/800`); beige para el fondo (`cream-100`), el encabezado (`cream-300`) y la barra del evento (`cream-200`). Tipografías Hepta Slab (títulos) + Work Sans (texto), ambas del manual y con licencia libre.
- **Accesibilidad**: texto con contraste AA (>= 4.5:1; no usar `rose-300/400` ni `brand.*` claros como color de texto), controles táctiles de 44px (`.btn`, `.btn-icon`, `min-h-touch`), etiquetas asociadas a su campo (`htmlFor`/`id`), modales con la clase `.modal` (fondo sólido + overlay) y `onClose` para que Escape cierre bien.
- **Validación Zod** para cualquier input externo. Los schemas viven en `lib/validations.ts`.
- **`cn()`** de `lib/utils.ts` para concatenar clases de Tailwind condicionalmente.
- **Server Actions** en `app/actions/`. Siempre `"use server"`. Devuelven `{ error: string }` en caso de fallo, nunca lanzan excepciones al cliente.
- **Sin librerías de componentes pesadas** (no shadcn, no MUI). Solo componentes propios en `components/ui/`.

---

## Estado del proyecto

### Terminado y en producción
- Auth completo (magic link + contraseña)
- Gestión de eventos, marcas, inventario
- Módulo de ventas con protección de stock concurrente
- Reportes y liquidación por marca
- Reporte por marca descargable en PDF y Excel: ventas agrupadas por producto (con desglose de IVA informativo si la marca tiene IVA) e inventario sobrante para devolver
- Importar inventario: la "Orden de ingreso" en Excel/CSV se lee directo con `lib/orden-ingreso.ts` (mismas columnas, orden y fila TOTAL que el Excel, sin IA). PDF, fotos y tablas con otro formato se leen con Claude (`app/actions/importar.ts`). La página de inventario tiene `maxDuration = 60`, las Server Actions aceptan hasta 4 MB (`next.config.mjs`), las fotos se achican en el celular y el modal corta a los 75 s con mensaje y "Reintentar"
- Anulación de boletas con devolución de stock, motivo obligatorio, quién y cuándo; vista "Ventas anuladas" (`/eventos/[id]/ventas/anuladas`)
- Historial de cambios de precio por producto (ficha del producto, tabla `producto_precios`)
- Caja (`/eventos/[id]/caja`): resumen por día, cierre de caja con fondo inicial y diferencia (RPC `cerrar_caja`, tabla `cierres_caja`), verificación de transferencias con n.º de comprobante (RPC `verificar_transferencia`)
- Historial de ventas con filtros (día, método, vendedora, marca, estado, transferencias) y Excel por línea (`/eventos/[id]/ventas/historial`)
- Excel de cierres, transferencias y datos de facturación
- Ventas sin conexión: si el servidor no responde en 15 s o no hay internet, la venta se guarda en el celular y `SincronizadorVentas` (en el layout) la reenvía sola. Cada boleta lleva un id generado en el celular, así que reintentar no duplica. Las que el servidor rechaza (p. ej. sin stock) quedan "por revisar"
- Mensajes de error claros (`lib/errores.ts`) y registro técnico para admins en `/equipo/registro`; las Server Actions usan `fallo()`/`registrarError()` en vez de devolver `error.message`
- Historial y detalle de boletas
- Fichas de marca (`/marcas`, solo admins): una por marca con todos sus espacios, ventas por espacio y por mes en la Vitrina, datos de contacto/banco y unión de fichas duplicadas (`unir_marcas`). Al sumar una marca a un espacio, el trigger `asignar_marca` la conecta a la ficha con el mismo nombre normalizado o crea una nueva. Al vender en un pop-up, cada producto muestra si es del Pop-up o de la Vitrina
- Promociones por marca o producto (`/eventos/[id]/promociones`): se aplican solas al armar la venta, se muestran en inventario, ficha, búsqueda y carrito, y quedan guardadas por línea (promo y descuento). Reportes, Caja (resumen por marca) y Excel muestran los descuentos
- Cortes y liquidaciones (`/eventos/[id]/cortes`, `/liquidaciones/[id]`): cerrar un pop-up o un mes de Vitrina con vista previa, descuentos y ajustes, saldo negativo que pasa al siguiente corte, factura de la marca con archivo, PDF para la marca (descargar o compartir por WhatsApp) y lista de liquidaciones en la ficha de la marca
- Pagos a marcas (ficha de la marca): un pago cubre una o varias liquidaciones con reparto propuesto y editable, pagos parciales, historial con desglose, anulación con motivo y aviso por WhatsApp
- Gastos (`/gastos`, solo admins): por pagar, gastos del mes con total por categoría, pagos parciales con cuenta (banco/efectivo), foto del recibo, gastos fijos que se generan solos cada mes (con avance de cuotas) y categorías editables. Cada evento registra sus gastos en Reportes
- ¿Cómo están las cuentas? (`/cuentas`): debería haber en banco y efectivo con el cálculo explicado, lo que se les debe a las marcas, gastos pendientes, lo que te deben, dinero realmente tuyo y lo cobrado por método en cada mes
- En el celular, Cuentas, Marcas, Gastos, Equipo y Cerrar sesión están en el menú del encabezado
- PWA instalable
- Deploy en Vercel + Supabase cloud

### Pendiente / no implementado
- **Variables de entorno en Preview de Vercel**: solo están configuradas Production y Development. Preview requiere especificar un branch de git.

### Problemas conocidos / cosas frágiles
- **Duplicados en `expositores`**: el seed puede crear duplicados si se corre más de una vez sin chequear primero (aunque tiene protección `WHERE NOT EXISTS`). La app no previene agregar dos marcas con el mismo nombre en el mismo evento.
- **`lib/supabase/types.ts` puede quedar desactualizado**: si se aplican migraciones nuevas sin regenerar los tipos, TypeScript empieza a dar errores crípticos. Siempre regenerar después de una migración.
- **Realtime solo en ventas**: el stock se actualiza en tiempo real únicamente en la vista de Ventas. En Inventario y Reportes hay que refrescar manualmente para ver cambios de otras sesiones.
- **Rate limit de correos en Supabase plan free**: 3–4 correos por hora. Si se prueba con muchos correos en desarrollo, se alcanza rápido. Recomendado: desactivar confirmación de correo en Supabase → Auth → Providers → Email → "Confirm email: OFF".
