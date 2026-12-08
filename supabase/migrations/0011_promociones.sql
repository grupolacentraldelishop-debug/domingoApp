-- Fase 3: promociones por marca o producto.
-- No modifica datos existentes: tablas nuevas y columnas con valor por defecto
-- (las ventas anteriores quedan con descuento 0). registrar_boleta mantiene la
-- misma firma; cada ítem puede traer ahora "descuento" y "promocion_id".

create table promociones (
  id uuid primary key default gen_random_uuid(),
  expositor_id uuid not null references expositores(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  tipo text not null check (tipo in ('segundo_descuento', 'nxm', 'porcentaje', 'precio_cantidad')),
  porcentaje numeric(5,2) check (porcentaje > 0 and porcentaje <= 100),
  lleva int check (lleva >= 2 and lleva <= 20),
  paga int check (paga >= 1),
  precio numeric(10,2) check (precio > 0),
  todos_los_productos boolean not null default false,
  -- Si se pueden mezclar productos distintos de la promo (el descuento va a los más baratos)
  combinable boolean not null default true,
  activa boolean not null default true,
  fecha_inicio date,
  fecha_fin date,
  -- 0 = domingo … 6 = sábado; null = todos los días
  dias_semana smallint[],
  creado_por uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint promociones_parametros check (
    (tipo in ('segundo_descuento', 'porcentaje') and porcentaje is not null)
    or (tipo = 'nxm' and lleva is not null and paga is not null and paga < lleva)
    or (tipo = 'precio_cantidad' and lleva is not null and precio is not null)
  ),
  constraint promociones_fechas check (fecha_inicio is null or fecha_fin is null or fecha_fin >= fecha_inicio)
);

create index promociones_expositor_idx on promociones(expositor_id);

create table promocion_productos (
  promocion_id uuid not null references promociones(id) on delete cascade,
  producto_id uuid not null references productos(id) on delete cascade,
  primary key (promocion_id, producto_id)
);

create index promocion_productos_producto_idx on promocion_productos(producto_id);

alter table promociones enable row level security;
alter table promocion_productos enable row level security;

create policy promociones_select on promociones for select using (
  exists (select 1 from expositores e where e.id = promociones.expositor_id and is_collaborator_of(e.evento_id))
);
create policy promociones_admin_all on promociones for all using (
  exists (select 1 from expositores e where e.id = promociones.expositor_id and is_owner_of(e.evento_id))
) with check (
  exists (select 1 from expositores e where e.id = promociones.expositor_id and is_owner_of(e.evento_id))
);

create policy promocion_productos_select on promocion_productos for select using (
  exists (
    select 1 from promociones p join expositores e on e.id = p.expositor_id
    where p.id = promocion_productos.promocion_id and is_collaborator_of(e.evento_id)
  )
);
create policy promocion_productos_admin_all on promocion_productos for all using (
  exists (
    select 1 from promociones p join expositores e on e.id = p.expositor_id
    where p.id = promocion_productos.promocion_id and is_owner_of(e.evento_id)
  )
) with check (
  exists (
    select 1 from promociones p join expositores e on e.id = p.expositor_id
    where p.id = promocion_productos.promocion_id and is_owner_of(e.evento_id)
  )
);

-- Qué promo se aplicó en cada línea y cuánto se descontó. ventas.pvp sigue
-- siendo lo cobrado por la línea (precio de lista × cantidad − descuento).
alter table ventas
  add column descuento numeric(10,2) not null default 0 check (descuento >= 0),
  add column promocion_id uuid references promociones(id) on delete set null,
  add column promocion_nombre text;

alter table boletas add column total_descuento numeric(10,2) not null default 0;

-- Misma firma que en 0010: se reemplaza el cuerpo
create or replace function registrar_boleta(
  p_evento_id uuid,
  p_metodo_pago text,
  p_cliente text,
  p_pide_factura boolean,
  p_cliente_identificacion text,
  p_cliente_razon_social text,
  p_cliente_email text,
  p_cliente_direccion text,
  p_cliente_telefono text,
  p_items jsonb,
  p_comprobante text default null,
  p_id uuid default null,
  p_fecha timestamptz default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_boleta_id uuid;
  v_user uuid := auth.uid();
  v_total_pvp numeric := 0;
  v_total_marca numeric := 0;
  v_total_dominga numeric := 0;
  v_item jsonb;
  v_qty int;
  v_pid uuid;
  v_producto productos%rowtype;
  v_disponibles int;
  v_fecha timestamptz := now();
  v_desc numeric;
  v_lista numeric;
  v_cobrado numeric;
  v_comision numeric;
  v_promo_id uuid;
  v_promo_nombre text;
  v_m_marca numeric;
  v_m_dominga numeric;
  v_total_desc numeric := 0;
begin
  if not (is_owner_of(p_evento_id) or is_collaborator_of(p_evento_id)) then
    raise exception 'No autorizado para registrar ventas en este evento';
  end if;

  -- Idempotencia: si el celular reintenta una venta que ya llegó, no se duplica
  if p_id is not null and exists (select 1 from boletas where id = p_id) then
    return p_id;
  end if;

  -- Ventas guardadas sin conexión conservan la hora en que se hicieron, dentro
  -- de un margen razonable por si el reloj del celular está mal
  if p_fecha is not null
     and p_fecha between now() - interval '7 days' and now() + interval '5 minutes' then
    v_fecha := p_fecha;
  end if;

  insert into boletas (
    id, fecha, sin_conexion,
    evento_id, registrado_por, metodo_pago, cliente,
    pide_factura, cliente_identificacion, cliente_razon_social,
    cliente_email, cliente_direccion, cliente_telefono, comprobante
  )
  values (
    coalesce(p_id, gen_random_uuid()), v_fecha, now() - v_fecha > interval '2 minutes',
    p_evento_id, v_user, p_metodo_pago, coalesce(p_cliente, 'Consumidor final'),
    coalesce(p_pide_factura, false),
    p_cliente_identificacion, p_cliente_razon_social,
    p_cliente_email, p_cliente_direccion, p_cliente_telefono,
    case when p_metodo_pago = 'transferencia' then nullif(trim(p_comprobante), '') end
  )
  returning id into v_boleta_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_pid := (v_item->>'producto_id')::uuid;
    v_qty := (v_item->>'cantidad')::int;

    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida para producto %', v_pid;
    end if;

    -- Lock pesimista para evitar overselling concurrente
    select * into v_producto from productos where id = v_pid for update;

    if not found then
      raise exception 'Producto no encontrado: %', v_pid;
    end if;

    -- El producto debe ser de este espacio o de una Vitrina
    if not exists (
      select 1 from expositores x
      join eventos ev on ev.id = x.evento_id
      where x.id = v_producto.expositor_id
        and (x.evento_id = p_evento_id or ev.tipo = 'vitrina')
    ) then
      raise exception 'Producto % no pertenece al evento %', v_pid, p_evento_id;
    end if;

    v_disponibles := v_producto.cantidad - v_producto.vendidos;
    if v_disponibles < v_qty then
      raise exception 'Stock insuficiente para "%": disponibles %, solicitados %',
        v_producto.descripcion, v_disponibles, v_qty;
    end if;

    -- Descuento por promoción (lo calcula la app; aquí se valida que sea coherente)
    v_lista := round(v_producto.pvp * v_qty, 2);
    v_desc := round(coalesce((v_item->>'descuento')::numeric, 0), 2);
    v_promo_id := nullif(v_item->>'promocion_id', '')::uuid;
    v_promo_nombre := null;
    if v_desc < 0 or v_desc > v_lista then
      raise exception 'Descuento inválido para "%"', v_producto.descripcion;
    end if;
    if v_desc > 0 then
      select p.nombre into v_promo_nombre
        from promociones p
        where p.id = v_promo_id and p.expositor_id = v_producto.expositor_id;
      if not found then
        raise exception 'Promoción inválida para "%"', v_producto.descripcion;
      end if;
    else
      v_promo_id := null;
    end if;
    v_cobrado := v_lista - v_desc;

    -- Sin descuento se mantiene el cálculo de siempre; con descuento la
    -- repartición se hace sobre lo que realmente se cobró por la línea
    if v_desc = 0 then
      v_m_marca := round(v_producto.margen_marca * v_qty, 2);
      v_m_dominga := round(v_producto.margen_dominga * v_qty, 2);
    else
      select comision_dominga into v_comision from expositores where id = v_producto.expositor_id;
      v_m_dominga := round(v_cobrado * v_comision / 100, 2);
      v_m_marca := v_cobrado - v_m_dominga;
    end if;

    insert into ventas (
      boleta_id, evento_id, expositor_id, producto_id, descripcion,
      cantidad,
      pvp_unitario, pvp, descuento, promocion_id, promocion_nombre,
      margen_marca_unitario, margen_marca,
      margen_dominga_unitario, margen_dominga
    )
    values (
      v_boleta_id, p_evento_id, v_producto.expositor_id, v_producto.id, v_producto.descripcion,
      v_qty,
      v_producto.pvp, v_cobrado, v_desc, v_promo_id, v_promo_nombre,
      v_producto.margen_marca, v_m_marca,
      v_producto.margen_dominga, v_m_dominga
    );

    update productos
      set vendidos = vendidos + v_qty
      where id = v_producto.id;

    v_total_pvp := v_total_pvp + v_cobrado;
    v_total_marca := v_total_marca + v_m_marca;
    v_total_dominga := v_total_dominga + v_m_dominga;
    v_total_desc := v_total_desc + v_desc;
  end loop;

  update boletas
    set total_pvp = v_total_pvp,
        total_marca = v_total_marca,
        total_dominga = v_total_dominga,
        total_descuento = v_total_desc
    where id = v_boleta_id;

  return v_boleta_id;
end;
$$;

-- Liquidación con el total descontado por marca (columna nueva al final)
create or replace view liquidacion_marca as
select
  e.id as expositor_id,
  e.evento_id,
  e.nombre,
  e.tiene_iva,
  e.comision_dominga,
  e.fee_participacion,
  e.pago_envio,
  e.estado,
  coalesce(sum(v.pvp), 0)            as total_ventas,
  coalesce(sum(v.margen_marca), 0)   as total_margen_marca,
  coalesce(sum(v.margen_dominga), 0) as total_margen_dominga,
  greatest(
    coalesce(sum(v.margen_marca), 0)
      - case when e.estado != 'pagado' then e.fee_participacion else 0 end
      - e.pago_envio,
    0
  ) as valor_a_transferir,
  coalesce(sum(v.margen_marca), 0)
    - case when e.estado != 'pagado' then e.fee_participacion else 0 end
    - e.pago_envio
    as balance_real,
  coalesce(sum(v.descuento), 0)      as total_descuento
from expositores e
left join (
  select v.* from ventas v
  join boletas b on b.id = v.boleta_id and b.estado = 'activa'
) v on v.expositor_id = e.id
group by e.id;

-- Datos de facturación: el subtotal ya es con descuento; se agrega el descuento por ítem
create or replace view ventas_con_datos_facturacion as
select
  b.id as boleta_id,
  b.evento_id,
  b.fecha,
  b.metodo_pago,
  b.cliente_identificacion,
  b.cliente_razon_social,
  b.cliente_email,
  b.cliente_direccion,
  b.cliente_telefono,
  b.total_pvp,
  jsonb_agg(
    jsonb_build_object(
      'descripcion', v.descripcion,
      'cantidad', v.cantidad,
      'pvp_unitario', v.pvp_unitario,
      'subtotal', v.pvp,
      'descuento', v.descuento,
      'expositor_id', v.expositor_id
    ) order by v.created_at
  ) as items
from boletas b
join ventas v on v.boleta_id = b.id
where b.pide_factura = true
  and b.estado = 'activa'
group by b.id;

alter view liquidacion_marca set (security_invoker = true);
alter view ventas_con_datos_facturacion set (security_invoker = true);
revoke select on liquidacion_marca from anon;
revoke select on ventas_con_datos_facturacion from anon;
