-- Finanzas, fase E: productos propios de Dominga con costo.
-- Los productos propios son los de la ficha de marca "Dominga" (es_dominga):
-- comisión 100%, no se liquidan a nadie y su ganancia es lo cobrado menos el costo.
-- Solo agrega: las ventas pasadas no reciben costo.

alter table marcas add column es_dominga boolean not null default false;
create unique index marcas_una_dominga_idx on marcas (es_dominga) where es_dominga;

-- "Mercadería de Dominga" pasa a ser la ficha "Dominga" y se le une "Dominga Tienda".
-- Los nombres usados en cada espacio y sus ventas no cambian.
do $$
declare
  v_dominga uuid;
  v_tienda uuid;
begin
  select id into v_dominga from marcas where normalizar_nombre(nombre) = 'mercaderiadedominga';
  select id into v_tienda from marcas where normalizar_nombre(nombre) = 'domingatienda';
  if v_dominga is null then
    insert into marcas (nombre, comision_dominga, es_dominga) values ('Dominga', 100, true);
  else
    update marcas set nombre = 'Dominga', comision_dominga = 100, tiene_iva = false, es_dominga = true
      where id = v_dominga;
  end if;
  if v_tienda is not null and v_dominga is not null then
    update expositores set marca_id = v_dominga where marca_id = v_tienda;
    delete from marcas where id = v_tienda;
  end if;
end $$;

-- Al sumar a Dominga a un espacio, todo lo vendido es de Dominga
create or replace function ajustar_participacion_dominga() returns trigger
language plpgsql
as $$
begin
  if exists (select 1 from marcas where id = new.marca_id and es_dominga) then
    new.comision_dominga := 100;
    new.fee_participacion := 0;
    new.pago_envio := 0;
  end if;
  return new;
end;
$$;

-- Corre después de expositores_asignar_marca (orden alfabético)
create trigger expositores_dominga
  before insert on expositores
  for each row execute function ajustar_participacion_dominga();

-- Costo unitario de los productos propios (lo que cuesta hacerlo o mandarlo a hacer)
alter table productos add column costo_unitario numeric(10,2) check (costo_unitario >= 0);

create table producto_costos (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references productos(id) on delete cascade,
  costo_anterior numeric(10,2),
  costo_nuevo numeric(10,2),
  cambiado_por uuid references profiles(id) on delete set null,
  cambiado_at timestamptz not null default now()
);
create index producto_costos_producto_idx on producto_costos(producto_id, cambiado_at desc);

alter table producto_costos enable row level security;
create policy producto_costos_admin_select on producto_costos for select using (is_admin());

create or replace function registrar_cambio_costo() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.costo_unitario is distinct from old.costo_unitario then
    insert into producto_costos (producto_id, costo_anterior, costo_nuevo, cambiado_por)
    values (new.id, old.costo_unitario, new.costo_unitario, auth.uid());
  end if;
  return new;
end;
$$;

create trigger productos_historial_costo
  after update of costo_unitario on productos
  for each row execute function registrar_cambio_costo();

-- Cada venta guarda el costo de ese momento, para que la ganancia no cambie
-- cuando llega un lote con otro costo
alter table ventas add column costo_unitario numeric(10,2);

create or replace function guardar_costo_venta() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.costo_unitario is null then
    select costo_unitario into new.costo_unitario from productos where id = new.producto_id;
  end if;
  return new;
end;
$$;

create trigger ventas_guardar_costo
  before insert on ventas
  for each row execute function guardar_costo_venta();
