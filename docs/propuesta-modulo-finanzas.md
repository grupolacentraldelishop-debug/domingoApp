# Propuesta: modelo de datos del módulo de finanzas

Estado: **borrador para aprobar**. No se ha creado ninguna migración.

---

## 1. Cómo está hoy

**Espacios** (tabla `eventos`). Hay 4, todos pop-ups y todos todavía en estado "planeación":

| Pop-up | Fechas | Marcas | Productos | Vendido |
|---|---|---|---|---|
| Pop-Up #4 Herencias y Reliquias | 8–9 may | 13 | 2 | $118 |
| Fuerza Natural | 6–8 jun | 16 | 81 | $692.50 |
| Pop up #6 Cuenca | 31 oct – 3 nov | 19 | 351 | $4,827.30 |
| Pop up #7 Navidad Tropical | 11–13 dic | 4 | 0 | — |

- **La Vitrina todavía no existe en la app.** La app ya sabe manejarla (tipo "vitrina", sin fecha de fin, y desde un pop-up se pueden vender sus productos), pero nadie la ha creado ni cargado.
- **Marcas** (`expositores`): hoy una marca es una fila *por espacio*. Si Titipots estuvo en 3 pop-ups, hay 3 fichas de Titipots, cada una con su comisión, IVA, fee y estado. No existe una ficha única por marca.
- **Comisión:** se guarda por marca y por espacio. Hoy hay 30% en casi todas, pero también 25% (Sacada de Fá, La Mica), 40% (Constantino, Severo en un evento), 10% (Domenica Cepeda) y 100% ("Mercadería de Dominga", "Dominga Tienda").
- **Productos:** pertenecen a una marca de un espacio. Tienen PVP, stock, vendidos y el reparto calculado. No tienen costo ni tipo (consignación/propio).
- **Ventas:** cada boleta queda en el espacio donde se vendió; cada línea guarda lo cobrado, el descuento, la promo y el reparto marca/Dominga de ese momento.
- **Liquidación:** hoy es una *vista calculada* (no se guarda): suma todas las ventas de la marca en el espacio, resta fee no pagado y envío. No hay cortes, no hay estados de factura ni de pago, no hay pagos registrados.
- **Gastos:** una tabla simple por pop-up (concepto, monto, fecha). Hay 4 gastos en Fuerza Natural ($236). No hay categorías, gastos fijos, ni estado pagado/pendiente.
- **Usuarios:** 2 cuentas, ambas admin.
- **Archivos:** no hay almacenamiento configurado todavía (se necesita para fotos de facturas y recibos).

### Lo que encontré en los datos

- **"Dominga Vitrina"** (Cuenca, 44 productos, $1,180.30 vendidos) y **"Vitrina Dominga"** (Fuerza Natural, 8 productos, $90.50) son "marcas" que en realidad juntan productos de muchas marcas reales (APIE, Ecualotería, Vitú, Libretas Monte, Go bag, Botaniste, Cháchara, Sai, Tulip…) más productos tuyos (stickers, fundas, tarot). Así se llevaban productos de vitrina a los pop-ups antes de que la app lo soportara.
- **Productos propios** hoy viven en marcas con comisión 100%: "Mercadería de Dominga" (Fuerza Natural) y "Dominga Tienda" (Pop-Up #4). "Domenica Cepeda" tiene 10% (Maneki, prints de metal).
- **Posibles duplicados** (mismo negocio, nombre distinto):
  - "Gorki" y "Gorki - Sebastián Molina"
  - "Sacada de Fa", "Sacada de Fá" y "Sacada de Fá - Estefanía Vela"
  - "Poli lunar" / "Poli Lunar", "Severo editorial" / "Severo Editorial", "Subte Editorial" (con espacio al final)
  - "Dominga Vitrina" / "Vitrina Dominga" / "Dominga Tienda" / "Mercadería de Dominga" (todas son de Dominga)

---

## 2. Modelo propuesto, en simple

### Marcas: una sola ficha por marca

- **`marcas`** (nueva): una fila por marca real. Nombre, contacto (WhatsApp, correo), RUC, datos para transferir, si factura con IVA, comisión por defecto (30%), notas. Un indicador **"es Dominga"** para la marca de productos propios.
- **`expositores`** se queda como **"participación de una marca en un espacio"**, con un nuevo campo `marca_id`. Ahí siguen la comisión, el IVA y el fee *de ese espacio*, por si cambian de un evento a otro.
- Al crear las marcas, uno los nombres iguales ("Poli lunar" = "Poli Lunar") y te muestro la lista de dudosos para que tú decidas. **No se borra ninguna fila**, solo se conectan a su ficha.

### Productos propios (Fase E)

- `productos` gana **`tipo`** (consignación / propio) y **`costo_unitario`**.
- Los propios pertenecen a la marca "Dominga" (comisión 100%: todo lo cobrado es tuyo, nada se liquida).
- **`producto_costos`** (nueva): historial de cambios de costo, igual que el de precios.
- Cada línea de venta guarda el **costo de ese momento** (`ventas.costo_unitario`), para que la ganancia no cambie si después cambia el costo de un lote nuevo.

### Liquidaciones (cortes) — Fase B

- **`liquidaciones`** (nueva): una por marca y período.
  - Qué es: marca, espacio (vitrina o pop-up), tipo (`evento` o `mes_vitrina`), período (mes o fechas del evento).
  - Números guardados al hacer el corte: vendido a precio normal, descuentos, total cobrado, comisión Dominga, parte de la marca, IVA informativo, cargos a la marca, saldo acumulado de antes y **monto final**.
  - Factura: pendiente / recibida, número, fecha, archivo o foto.
  - Pago: pendiente / parcial / pagado / acumulado al siguiente.
- **`ventas.liquidacion_id`** (columna nueva): cada línea de venta apunta a **una sola** liquidación. Es una sola columna, así que es físicamente imposible que una venta quede en dos. Además, la base valida que la venta se asigne a la liquidación del **espacio de origen del producto**:
  - Producto de vitrina vendido en el pop-up → solo puede ir a la liquidación del **mes de la vitrina** (con la nota "vendido en el pop-up X").
  - Producto del pop-up → solo a la liquidación de ese pop-up.
  - Prueba automática que intenta meter una venta en dos cortes y verifica que se rechaza.
- **Ventas cerradas:** cuando una venta ya está en un corte, la base no deja anularla ni editarla. Si hay que corregir, se registra un **ajuste**.
- **`liquidacion_ajustes`** (nueva): monto (+ o −), motivo, quién y cuándo, venta relacionada. Entra en la siguiente liquidación de esa marca.
- **`liquidacion_cargos`** (nueva): descuentos a la marca dentro del corte (fee mensual, stand, envío…), según lo que respondas en la pregunta 3.
- **Acumulado al siguiente:** la liquidación queda marcada como "acumulada" y su saldo se suma como "saldo anterior" en el siguiente corte de esa marca. Sigue contando como deuda en todo momento.

### Pagos a marcas — Fase C

- **`pagos_marca`** (nueva): marca, fecha, monto, método (transferencia, efectivo), comprobante, nota y de qué cuenta salió.
- **`pago_aplicaciones`** (nueva): cuánto de ese pago va a cada liquidación. Así una transferencia de $150 puede quedar como "$90 Vitrina noviembre + $60 Pop-up Navidad".
- La app propone el reparto (de la liquidación más antigua a la más nueva) y tú lo ajustas. Lo que falta queda pendiente. La base impide aplicar más de lo que se debe o más de lo que se pagó.

### Gastos — Fase D

- **`gasto_categorias`** (nueva): editables por ti (Sueldos, Suscripciones, Cuota, Empaques, Proveedores, Impresiones, Montaje…).
- **`gastos_fijos`** (nueva): las plantillas que se repiten cada mes: nombre, monto, día de pago, categoría y, si es en cuotas, **cuántas cuotas en total**.
- **`gastos`** (ya existe, se amplía sin perder los 4 actuales): fecha, descripción, categoría, monto, a qué corresponde (vitrina en general, un pop-up o un producto propio), de qué cuenta sale, foto del recibo y, si viene de un gasto fijo, de cuál y de qué mes.
  - Cada mes se crean solos los gastos fijos como **pendientes** (al abrir la app; una vez por mes y sin duplicar).
- **`gasto_pagos`** (nueva): pagos de un gasto (permite pagos parciales). Un gasto está pagado cuando sus pagos suman el monto.
  - Para la cuota: cuotas pagadas, cuántas faltan y cuánto queda en total.

### Otros ingresos — depende de la pregunta 3

- **`ingresos`** (nueva): fees de vitrina, stands de pop-up y otros. Marca, espacio, monto, fecha, si ya se cobró y en qué cuenta.

### Cuentas — depende de la pregunta 6

- **`cuentas`** (nueva): por ejemplo "Banco" y "Efectivo de caja". Las ventas en efectivo entran a caja; tarjeta y transferencia al banco. Pagos y gastos dicen de qué cuenta salen.

### Lo que no necesita tablas nuevas

"¿Cómo están las cuentas?" (Fase F), los reportes de evento y del mes, y el panel de inicio (Fase G) se calculan con lo anterior. Los PDF y Excel siguen el estilo del reporte por marca que ya existe.

---

## 3. Ejemplo de punta a punta

**Titipots** está en la Vitrina y en el Pop-up Navidad Tropical. Una sola ficha "Titipots", con dos participaciones (Vitrina 30%, Navidad 30%).

1. **12 dic, en Navidad**, se venden:
   - una taza de Titipots *del pop-up*: $20.
   - un plato de Titipots *de la vitrina* (lo llevaste al evento): $30.

   La caja y el reporte de Navidad muestran **$50** (el plato marcado "producto de vitrina"). El stock del plato baja en la Vitrina.

2. **Cierras Navidad** → se crea la liquidación *Titipots – Pop-up Navidad*: solo la taza. Cobrado $20, Dominga $6, **marca $14**. El plato **no** entra.

3. **Cierras el mes de diciembre de la Vitrina** → *Titipots – Vitrina diciembre*: lo vendido en la vitrina en diciembre (digamos $100) **+ el plato** ("vendido en el Pop-up Navidad"). Cobrado $130, Dominga $39, **marca $91**.

4. **Factura:** Titipots manda su factura; la marcas "recibida" con número y foto en cada liquidación.

5. **Pago:** el 5 de enero le transfieres **$105**. La app propone: $14 a Navidad (completa) + $91 a Vitrina diciembre (completa). La ficha de Titipots muestra "Pop-up Navidad: $14 · Vitrina diciembre: $91 · Total: $105". Ambas quedan pagadas.

   Si en vez de pagar le "acumulas" Vitrina diciembre, esos $91 aparecen como saldo anterior en Vitrina enero, y en "¿Cómo están las cuentas?" siguen sumando en "Le debo a marcas".

6. **Si hubiera que anular** la venta del plato después del corte, la app no la borra: registra un ajuste de −$21 (la parte de la marca) que se descuenta en Vitrina enero.

---

## 4. Orden de trabajo propuesto

1. **Fase A** — ficha única de marca (`marcas`) + unificar duplicados contigo + etiquetas "Vitrina"/"Pop-up" al vender + crear la Vitrina.
2. **Fase E** — productos propios con costo (antes de las liquidaciones, para que los cortes ya los excluyan y el costo quede guardado en cada venta desde el inicio).
3. **Fase B** — cortes, ventas cerradas, ajustes, reporte para la marca.
4. **Fase C** — pagos a marcas y ficha de la marca.
5. **Fase D** — gastos fijos, variables y de eventos.
6. **Fase F** — "¿Cómo están las cuentas?".
7. **Fase G** — reportes de evento, del mes y panel de inicio.

Cada fase termina con: qué cambió, cómo probarlo, y espera tu confirmación.
