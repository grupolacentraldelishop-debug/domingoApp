-- =====================================================================
-- Base de Fases 7 y 8: equipo con roles, espacios de venta y registro de "quién".
--
-- Roles (profiles.rol):
--   admin     → ve y administra TODOS los espacios (Dome, Vicky, ...)
--   vendedora → ve todos los espacios y vende/anula en cualquiera; no edita
--               marcas ni inventario y no ve gastos
--   pendiente → cuenta nueva sin acceso hasta que un admin la habilite
--
-- En un Evento se pueden vender productos de la Vitrina: la venta queda en el
-- evento (boleta.evento_id / ventas.evento_id) y descuenta stock de la Vitrina;
-- la liquidación de esa marca la recoge porque liquidacion_marca agrupa por expositor.
--
-- No borra datos. Cambios sobre filas existentes:
--   - profiles.rol: 'owner' → 'admin', 'colaborador' → 'vendedora'
--   - el perfil "Luis" pasa a llamarse "Dome"
--   - eventos existentes quedan con tipo = 'evento'
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Roles
-- ---------------------------------------------------------------------
alter table profiles drop constraint if exists profiles_rol_check;

update profiles set rol = case rol
  when 'owner' then 'admin'
  when 'colaborador' then 'vendedora'
  else rol
end;

alter table profiles
  alter column rol set default 'pendiente',
  add constraint profiles_rol_check check (rol in ('admin', 'vendedora', 'pendiente'));

update profiles set nombre = 'Dome' where email = 'luisrojasmunoz@gmail.com';

create or replace function is_admin() returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from profiles where id = auth.uid() and rol = 'admin');
$$;

create or replace function is_member() returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from profiles where id = auth.uid() and rol in ('admin', 'vendedora'));
$$;

-- Todo el equipo ve todos los espacios. Se conservan los nombres is_owner_of /
-- is_collaborator_of para no reescribir las políticas que ya los usan.
-- evento_colaboradores queda sin uso (no se borra).
create or replace function is_collaborator_of(p_evento_id uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_member() and exists (select 1 from eventos where id = p_evento_id);
$$;

-- Solo los admins administran (crear/editar/borrar) los espacios.
create or replace function is_owner_of(p_evento_id uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_admin() and exists (select 1 from eventos where id = p_evento_id);
$$;

-- Cuentas nuevas quedan sin acceso hasta que un admin las habilite
create or replace function handle_new_user() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id, nombre, email, rol)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)),
    new.email,
    'pendiente'
  );
  return new;
end;
$$;

-- Nadie puede subirse el rol a sí misma, y siempre queda al menos un admin.
-- auth.uid() nulo = SQL directo o service role (mantenimiento), se permite.
create or replace function proteger_rol() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.rol is distinct from old.rol then
    if auth.uid() is not null and not is_admin() then
      raise exception 'Solo un admin puede cambiar roles';
    end if;
    if old.rol = 'admin' and not exists (
      select 1 from profiles where rol = 'admin' and id <> old.id
    ) then
      raise exception 'Debe quedar al menos un admin';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_proteger_rol
before update on profiles
for each row execute function proteger_rol();

create policy profiles_admin_select on profiles
  for select using (is_admin());
create policy profiles_admin_update on profiles
  for update using (is_admin()) with check (is_admin());

-- eventos: la política usaba owner_id directo; ahora cualquier admin
drop policy eventos_owner_all on eventos;
create policy eventos_admin_all on eventos
  for all using (is_admin()) with check (is_admin());

-- ---------------------------------------------------------------------
-- 2. Espacios de venta: Evento (temporal) o Vitrina (permanente)
-- ---------------------------------------------------------------------
alter table eventos
  add column tipo text not null default 'evento' check (tipo in ('evento', 'vitrina')),
  alter column fecha_fin drop not null,
  add constraint eventos_fecha_fin_evento check (tipo = 'vitrina' or fecha_fin is not null);

comment on column eventos.owner_id is 'Quién creó el espacio. El acceso lo dan los roles, no esta columna.';

-- ---------------------------------------------------------------------
-- 3. Registro de quién hizo cada cosa
-- ---------------------------------------------------------------------
alter table eventos     add column creado_por uuid default auth.uid() references profiles(id) on delete set null;
alter table expositores add column creado_por uuid default auth.uid() references profiles(id) on delete set null;
alter table productos   add column creado_por uuid default auth.uid() references profiles(id) on delete set null;
alter table gastos      add column creado_por uuid default auth.uid() references profiles(id) on delete set null;

update eventos set creado_por = owner_id where creado_por is null;

alter table boletas
  add column anulada_por uuid references profiles(id) on delete set null,
  add column anulada_at timestamptz,
  add column motivo_anulacion text;

-- Historial de cambios de precio (lo llena un trigger; nadie escribe directo)
create table producto_precios (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references productos(id) on delete cascade,
  pvp_anterior numeric(10,2) not null,
  pvp_nuevo numeric(10,2) not null,
  cambiado_por uuid references profiles(id) on delete set null,
  cambiado_at timestamptz not null default now()
);
create index producto_precios_producto_idx on producto_precios(producto_id, cambiado_at desc);

alter table producto_precios enable row level security;
create policy producto_precios_admin_select on producto_precios
  for select using (
    exists (select 1 from productos p join expositores e on e.id = p.expositor_id
            where p.id = producto_precios.producto_id and is_owner_of(e.evento_id))
  );
create policy producto_precios_collab_select on producto_precios
  for select using (
    exists (select 1 from productos p join expositores e on e.id = p.expositor_id
            where p.id = producto_precios.producto_id and is_collaborator_of(e.evento_id))
  );

create or replace function registrar_cambio_precio() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.pvp is distinct from old.pvp then
    insert into producto_precios (producto_id, pvp_anterior, pvp_nuevo, cambiado_por)
    values (new.id, old.pvp, new.pvp, auth.uid());
  end if;
  return new;
end;
$$;

create trigger productos_historial_precio
after update of pvp on productos
for each row execute function registrar_cambio_precio();

-- ---------------------------------------------------------------------
-- 4. RPCs: admins pueden vender y anular; se guarda quién anuló y por qué
-- ---------------------------------------------------------------------
drop function anular_boleta(uuid);

create function anular_boleta(p_boleta_id uuid, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_evento_id uuid;
  v_venta record;
begin
  select evento_id into v_evento_id
    from boletas
    where id = p_boleta_id and estado = 'activa'
    for update;

  if not found then
    raise exception 'Boleta no encontrada o ya anulada';
  end if;

  -- Antes solo permitía colaboradoras, así que la dueña no podía anular
  if not (is_owner_of(v_evento_id) or is_collaborator_of(v_evento_id)) then
    raise exception 'Sin permisos para anular esta boleta';
  end if;

  for v_venta in
    select producto_id, cantidad from ventas where boleta_id = p_boleta_id
  loop
    update productos
      set vendidos = vendidos - v_venta.cantidad
      where id = v_venta.producto_id;
  end loop;

  update boletas
    set estado = 'anulada',
        anulada_por = auth.uid(),
        anulada_at = now(),
        motivo_anulacion = nullif(trim(p_motivo), '')
    where id = p_boleta_id;
end;
$$;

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
  p_items jsonb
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
  -- Autorización: cualquier miembro activo del equipo
  if not (is_owner_of(p_evento_id) or is_collaborator_of(p_evento_id)) then
    raise exception 'No autorizado para registrar ventas en este evento';
  end if;

  insert into boletas (
    evento_id, registrado_por, metodo_pago, cliente,
    pide_factura, cliente_identificacion, cliente_razon_social,
    cliente_email, cliente_direccion, cliente_telefono
  )
  values (
    p_evento_id, v_user, p_metodo_pago, coalesce(p_cliente, 'Consumidor final'),
    coalesce(p_pide_factura, false),
    p_cliente_identificacion, p_cliente_razon_social,
    p_cliente_email, p_cliente_direccion, p_cliente_telefono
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
