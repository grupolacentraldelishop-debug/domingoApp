-- Fase D: gastos fijos y variables, con pagos parciales, categorías editables y
-- de qué cuenta sale el dinero (banco o efectivo). Se amplía la tabla gastos que
-- ya existía; los 4 gastos de Fuerza Natural quedan como pagados (así se venían
-- contando en Reportes), sin cambiar sus montos.

-- ---------------------------------------------------------------------
-- Categorías
-- ---------------------------------------------------------------------
create table categorias_gasto (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(trim(nombre)) between 1 and 60),
  activa boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index categorias_gasto_nombre_idx on categorias_gasto (lower(trim(nombre)));
alter table categorias_gasto enable row level security;
create policy categorias_gasto_admin on categorias_gasto for all using (is_admin()) with check (is_admin());

insert into categorias_gasto (nombre) values
  ('Personal'), ('Suscripciones'), ('Cuota / préstamo'), ('Empaques y papelería'), ('Proveedores'),
  ('Impresiones'), ('Montaje y decoración'), ('Bebidas y comida'), ('Transporte'), ('Otros');

-- ---------------------------------------------------------------------
-- Gastos fijos (se repiten cada mes)
-- ---------------------------------------------------------------------
create table gastos_fijos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(trim(nombre)) between 1 and 80),
  monto numeric(10,2) not null check (monto > 0),
  dia_pago smallint not null default 1 check (dia_pago between 1 and 31),
  categoria_id uuid references categorias_gasto(id) on delete set null,
  -- Primer mes en que se genera (AAAA-MM)
  desde_mes text not null check (desde_mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  -- Para cuotas: cuántas son en total desde desde_mes. Null = sin fin
  cuotas_total integer check (cuotas_total > 0),
  activo boolean not null default true,
  notas text check (char_length(notas) <= 300),
  creado_por uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table gastos_fijos enable row level security;
create policy gastos_fijos_admin on gastos_fijos for all using (is_admin()) with check (is_admin());

-- ---------------------------------------------------------------------
-- Gastos: más datos sobre la tabla existente
-- ---------------------------------------------------------------------
alter table gastos alter column evento_id drop not null;
alter table gastos
  add column categoria_id uuid references categorias_gasto(id) on delete set null,
  -- A qué corresponde: evento_id (un pop-up o la Vitrina), producto_id (un producto propio) o ninguno (general)
  add column producto_id uuid references productos(id) on delete set null,
  add column gasto_fijo_id uuid references gastos_fijos(id) on delete set null,
  add column mes text check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  add column cuota_numero integer check (cuota_numero > 0),
  add column monto_pagado numeric(10,2) not null default 0 check (monto_pagado >= 0),
  add column archivo text,
  add column nota text check (char_length(nota) <= 300);
alter table gastos add constraint gastos_pagado_max check (monto_pagado <= monto);
alter table gastos add constraint gastos_concepto_largo check (char_length(trim(concepto)) between 1 and 200);
create unique index gastos_fijo_mes_idx on gastos(gasto_fijo_id, mes) where gasto_fijo_id is not null;
create index gastos_fecha_idx on gastos(fecha desc);
create index gastos_pendientes_idx on gastos(fecha) where monto_pagado < monto;

-- Antes solo podía verlos la dueña del evento; ahora hay gastos generales sin evento
drop policy gastos_owner_all on gastos;
create policy gastos_admin_all on gastos for all using (is_admin()) with check (is_admin());

-- ---------------------------------------------------------------------
-- Pagos de gastos (permiten pagos parciales)
-- ---------------------------------------------------------------------
create table gasto_pagos (
  id uuid primary key default gen_random_uuid(),
  gasto_id uuid not null references gastos(id) on delete cascade,
  fecha date not null,
  monto numeric(10,2) not null check (monto > 0),
  -- Null solo en los gastos anteriores a esta fase (no se sabe de dónde salió)
  cuenta text check (cuenta in ('banco', 'efectivo')),
  creado_por uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index gasto_pagos_gasto_idx on gasto_pagos(gasto_id);
create index gasto_pagos_fecha_idx on gasto_pagos(fecha desc);
alter table gasto_pagos enable row level security;
create policy gasto_pagos_admin on gasto_pagos for all using (is_admin()) with check (is_admin());

create or replace function gasto_pagos_total() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gasto uuid := coalesce(new.gasto_id, old.gasto_id);
  v_total numeric;
begin
  select coalesce(sum(monto), 0) into v_total from gasto_pagos where gasto_id = v_gasto;
  if v_total > (select monto from gastos where id = v_gasto) then
    raise exception 'El pago supera lo que falta pagar del gasto';
  end if;
  update gastos set monto_pagado = v_total where id = v_gasto;
  if tg_op = 'UPDATE' and old.gasto_id <> new.gasto_id then
    update gastos set monto_pagado = (select coalesce(sum(monto), 0) from gasto_pagos where gasto_id = old.gasto_id)
      where id = old.gasto_id;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger gasto_pagos_total
  after insert or update or delete on gasto_pagos
  for each row execute function gasto_pagos_total();

-- Los gastos que ya existían se registraron como gastados: quedan pagados
insert into gasto_pagos (gasto_id, fecha, monto, cuenta, creado_por)
  select id, fecha, monto, null, creado_por from gastos;

-- ---------------------------------------------------------------------
-- Generar los gastos fijos del mes (idempotente: se llama al abrir Gastos)
-- ---------------------------------------------------------------------
create or replace function generar_gastos_fijos() returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  f gastos_fijos%rowtype;
  v_hoy date := (now() at time zone 'America/Guayaquil')::date;
  v_mes date;
  v_num integer;
  v_fecha date;
  v_creados integer := 0;
  v_filas integer;
begin
  if not is_admin() then
    raise exception 'Solo una admin puede generar gastos' using errcode = '42501';
  end if;
  for f in select * from gastos_fijos where activo loop
    v_mes := to_date(f.desde_mes || '-01', 'YYYY-MM-DD');
    v_num := 1;
    while v_mes <= date_trunc('month', v_hoy)::date loop
      exit when f.cuotas_total is not null and v_num > f.cuotas_total;
      v_fecha := v_mes + (least(f.dia_pago, extract(day from (v_mes + interval '1 month - 1 day'))::int) - 1);
      insert into gastos (concepto, monto, fecha, categoria_id, gasto_fijo_id, mes, cuota_numero, creado_por)
      values (
        f.nombre, f.monto, v_fecha, f.categoria_id, f.id, to_char(v_mes, 'YYYY-MM'),
        case when f.cuotas_total is not null then v_num end, f.creado_por
      )
      on conflict (gasto_fijo_id, mes) where gasto_fijo_id is not null do nothing;
      get diagnostics v_filas = row_count;
      v_creados := v_creados + v_filas;
      v_mes := (v_mes + interval '1 month')::date;
      v_num := v_num + 1;
    end loop;
  end loop;
  return v_creados;
end;
$$;
revoke execute on function generar_gastos_fijos() from public, anon;
grant execute on function generar_gastos_fijos() to authenticated;

-- Gastos fijos actuales de la Vitrina, desde diciembre 2026
insert into gastos_fijos (nombre, monto, dia_pago, categoria_id, desde_mes, cuotas_total, creado_por)
select v.nombre, v.monto, 1, c.id, '2026-12', v.cuotas,
       (select id from profiles where rol = 'admin' order by created_at limit 1)
from (values
  ('Pago a Vicky', 50::numeric, 'Personal', null::int),
  ('Verificación de Instagram', 10::numeric, 'Suscripciones', null::int),
  ('Cuota mensual', 500::numeric, 'Cuota / préstamo', 14)
) v(nombre, monto, categoria, cuotas)
join categorias_gasto c on c.nombre = v.categoria;

-- ---------------------------------------------------------------------
-- Fotos de facturas y recibos de gastos (privado, solo admins)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('gastos', 'gastos', false, 10485760)
on conflict (id) do nothing;

create policy gastos_archivos_select on storage.objects for select
  using (bucket_id = 'gastos' and is_admin());
create policy gastos_archivos_insert on storage.objects for insert
  with check (bucket_id = 'gastos' and is_admin());
create policy gastos_archivos_update on storage.objects for update
  using (bucket_id = 'gastos' and is_admin());
create policy gastos_archivos_delete on storage.objects for delete
  using (bucket_id = 'gastos' and is_admin());
