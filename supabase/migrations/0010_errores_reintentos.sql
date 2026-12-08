-- Fase 5: ventas sin duplicados al reintentar, hora real de las ventas hechas
-- sin conexión y registro técnico de errores. No modifica datos existentes.

-- Marca las boletas que se registraron desde la cola del celular
alter table boletas add column sin_conexion boolean not null default false;

-- ---------------------------------------------------------------------------
-- registrar_boleta: p_id (idempotencia) y p_fecha (hora real de la venta)
-- ---------------------------------------------------------------------------
drop function registrar_boleta(uuid, text, text, boolean, text, text, text, text, text, jsonb, text);

create function registrar_boleta(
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

    insert into ventas (
      boleta_id, evento_id, expositor_id, producto_id, descripcion,
      cantidad,
      pvp_unitario, pvp,
      margen_marca_unitario, margen_marca,
      margen_dominga_unitario, margen_dominga
    )
    values (
      v_boleta_id, p_evento_id, v_producto.expositor_id, v_producto.id, v_producto.descripcion,
      v_qty,
      v_producto.pvp, round(v_producto.pvp * v_qty, 2),
      v_producto.margen_marca, round(v_producto.margen_marca * v_qty, 2),
      v_producto.margen_dominga, round(v_producto.margen_dominga * v_qty, 2)
    );

    update productos
      set vendidos = vendidos + v_qty
      where id = v_producto.id;

    v_total_pvp := v_total_pvp + round(v_producto.pvp * v_qty, 2);
    v_total_marca := v_total_marca + round(v_producto.margen_marca * v_qty, 2);
    v_total_dominga := v_total_dominga + round(v_producto.margen_dominga * v_qty, 2);
  end loop;

  update boletas
    set total_pvp = v_total_pvp,
        total_marca = v_total_marca,
        total_dominga = v_total_dominga
    where id = v_boleta_id;

  return v_boleta_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Registro técnico de errores
-- ---------------------------------------------------------------------------
create table registro_errores (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  usuario_id uuid default auth.uid() references profiles(id) on delete set null,
  origen text not null check (char_length(origen) <= 100),
  mensaje text not null check (char_length(mensaje) <= 2000),
  detalle jsonb,
  ruta text check (char_length(ruta) <= 300),
  evento_id uuid references eventos(id) on delete set null
);

create index registro_errores_fecha_idx on registro_errores(created_at desc);

alter table registro_errores enable row level security;

-- Cualquier usuaria con sesión puede dejar un registro a su nombre; solo las
-- admins lo leen o lo limpian
create policy registro_errores_insert on registro_errores
  for insert to authenticated with check (usuario_id = auth.uid());
create policy registro_errores_admin_select on registro_errores
  for select using (is_admin());
create policy registro_errores_admin_delete on registro_errores
  for delete using (is_admin());
