-- Fase 4: comprobante y verificación de transferencias, y cierre de caja diario.
-- No modifica datos existentes: solo agrega columnas nulas, una tabla nueva y
-- funciones. registrar_boleta acepta un parámetro nuevo opcional, así que las
-- llamadas anteriores siguen funcionando.

-- ---------------------------------------------------------------------------
-- Transferencias
-- ---------------------------------------------------------------------------
alter table boletas
  add column comprobante text,
  add column verificada_por uuid references profiles(id) on delete set null,
  add column verificada_at timestamptz;

create index boletas_transferencias_pendientes_idx on boletas(evento_id)
  where metodo_pago = 'transferencia' and estado = 'activa' and verificada_at is null;

drop function registrar_boleta(uuid, text, text, boolean, text, text, text, text, text, jsonb);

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
  p_comprobante text default null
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
begin
  if not (is_owner_of(p_evento_id) or is_collaborator_of(p_evento_id)) then
    raise exception 'No autorizado para registrar ventas en este evento';
  end if;

  insert into boletas (
    evento_id, registrado_por, metodo_pago, cliente,
    pide_factura, cliente_identificacion, cliente_razon_social,
    cliente_email, cliente_direccion, cliente_telefono, comprobante
  )
  values (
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

-- Marca (o desmarca) una transferencia como verificada en el banco.
-- También permite anotar o corregir el número de comprobante.
create function verificar_transferencia(
  p_boleta_id uuid,
  p_verificada boolean,
  p_comprobante text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_boleta boletas%rowtype;
begin
  select * into v_boleta from boletas where id = p_boleta_id for update;
  if not found then
    raise exception 'Boleta no encontrada';
  end if;
  if not is_collaborator_of(v_boleta.evento_id) then
    raise exception 'Sin permisos para verificar transferencias en este espacio';
  end if;
  if v_boleta.metodo_pago <> 'transferencia' then
    raise exception 'La boleta no es por transferencia';
  end if;
  if v_boleta.estado <> 'activa' then
    raise exception 'La boleta está anulada';
  end if;

  update boletas
    set comprobante = coalesce(nullif(trim(p_comprobante), ''), comprobante),
        verificada_por = case when p_verificada then auth.uid() end,
        verificada_at = case when p_verificada then now() end
    where id = p_boleta_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cierre de caja diario
-- ---------------------------------------------------------------------------
-- Guarda una foto de los totales del día al momento del cierre. Si después se
-- anula o registra una venta de ese día, la app avisa que el cierre quedó
-- desactualizado y se puede rehacer (se sobrescribe, con quién y cuándo).
create table cierres_caja (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos(id) on delete cascade,
  dia date not null,
  fondo_inicial numeric(10,2) not null default 0 check (fondo_inicial >= 0),
  ventas_efectivo numeric(10,2) not null,
  ventas_tarjeta numeric(10,2) not null,
  ventas_transferencia numeric(10,2) not null,
  num_boletas int not null,
  num_anuladas int not null,
  efectivo_esperado numeric(10,2) not null,
  efectivo_contado numeric(10,2) not null check (efectivo_contado >= 0),
  diferencia numeric(10,2) not null,
  nota text,
  cerrado_por uuid default auth.uid() references profiles(id) on delete set null,
  cerrado_at timestamptz not null default now(),
  unique (evento_id, dia)
);

alter table cierres_caja enable row level security;

-- Solo lectura directa; se escribe a través de cerrar_caja
create policy cierres_caja_select on cierres_caja
  for select using (is_collaborator_of(evento_id));

-- El "día" es la fecha en hora de Ecuador.
create function cerrar_caja(
  p_evento_id uuid,
  p_dia date,
  p_fondo_inicial numeric,
  p_efectivo_contado numeric,
  p_nota text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_efectivo numeric;
  v_tarjeta numeric;
  v_transferencia numeric;
  v_boletas int;
  v_anuladas int;
  v_esperado numeric;
begin
  if not is_collaborator_of(p_evento_id) then
    raise exception 'Sin permisos para cerrar caja en este espacio';
  end if;
  if p_fondo_inicial is null or p_fondo_inicial < 0
     or p_efectivo_contado is null or p_efectivo_contado < 0 then
    raise exception 'Montos inválidos';
  end if;

  select
    coalesce(sum(total_pvp) filter (where estado = 'activa' and metodo_pago = 'efectivo'), 0),
    coalesce(sum(total_pvp) filter (where estado = 'activa' and metodo_pago = 'tarjeta'), 0),
    coalesce(sum(total_pvp) filter (where estado = 'activa' and metodo_pago = 'transferencia'), 0),
    count(*) filter (where estado = 'activa'),
    count(*) filter (where estado = 'anulada')
  into v_efectivo, v_tarjeta, v_transferencia, v_boletas, v_anuladas
  from boletas
  where evento_id = p_evento_id
    and (fecha at time zone 'America/Guayaquil')::date = p_dia;

  v_esperado := round(p_fondo_inicial + v_efectivo, 2);

  insert into cierres_caja (
    evento_id, dia, fondo_inicial,
    ventas_efectivo, ventas_tarjeta, ventas_transferencia,
    num_boletas, num_anuladas,
    efectivo_esperado, efectivo_contado, diferencia, nota,
    cerrado_por, cerrado_at
  )
  values (
    p_evento_id, p_dia, round(p_fondo_inicial, 2),
    v_efectivo, v_tarjeta, v_transferencia,
    v_boletas, v_anuladas,
    v_esperado, round(p_efectivo_contado, 2), round(p_efectivo_contado - v_esperado, 2),
    nullif(trim(p_nota), ''),
    auth.uid(), now()
  )
  on conflict (evento_id, dia) do update
    set fondo_inicial = excluded.fondo_inicial,
        ventas_efectivo = excluded.ventas_efectivo,
        ventas_tarjeta = excluded.ventas_tarjeta,
        ventas_transferencia = excluded.ventas_transferencia,
        num_boletas = excluded.num_boletas,
        num_anuladas = excluded.num_anuladas,
        efectivo_esperado = excluded.efectivo_esperado,
        efectivo_contado = excluded.efectivo_contado,
        diferencia = excluded.diferencia,
        nota = excluded.nota,
        cerrado_por = excluded.cerrado_por,
        cerrado_at = excluded.cerrado_at
  returning id into v_id;

  return v_id;
end;
$$;
