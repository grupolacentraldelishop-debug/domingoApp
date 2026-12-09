-- Fase C: pagos a marcas. Un pago puede cubrir varias liquidaciones de la misma
-- marca (por ejemplo, Vitrina de noviembre + Pop-up de diciembre) y se aceptan
-- pagos parciales. Los pagos no se borran: se anulan con motivo.

create table pagos_marca (
  id uuid primary key default gen_random_uuid(),
  marca_id uuid not null references marcas(id) on delete restrict,
  fecha date not null,
  monto numeric(12,2) not null check (monto > 0),
  metodo text not null check (metodo in ('transferencia', 'efectivo')),
  comprobante text check (char_length(comprobante) <= 60),
  nota text check (char_length(nota) <= 500),
  anulado_at timestamptz,
  anulado_por uuid references profiles(id) on delete set null,
  motivo_anulacion text check (char_length(motivo_anulacion) <= 300),
  creado_por uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index pagos_marca_marca_idx on pagos_marca(marca_id, fecha desc);

-- Cuánto de cada pago va a cada liquidación
create table pago_aplicaciones (
  id uuid primary key default gen_random_uuid(),
  pago_id uuid not null references pagos_marca(id) on delete restrict,
  liquidacion_id uuid not null references liquidaciones(id) on delete restrict,
  monto numeric(12,2) not null check (monto > 0),
  unique (pago_id, liquidacion_id)
);
create index pago_aplicaciones_liq_idx on pago_aplicaciones(liquidacion_id);

alter table pagos_marca enable row level security;
alter table pago_aplicaciones enable row level security;
create policy pagos_marca_admin_select on pagos_marca for select using (is_admin());
create policy pago_aplicaciones_admin_select on pago_aplicaciones for select using (is_admin());
-- Solo se escriben con registrar_pago_marca / anular_pago_marca
revoke insert, update, delete on pagos_marca, pago_aplicaciones from authenticated, anon;

-- Estado según lo pagado (lo usan las dos funciones de abajo)
create or replace function estado_pago_liquidacion(p_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('dominga.recalculando', 'on', true);
  update liquidaciones l set
    monto_pagado = coalesce((
      select sum(a.monto) from pago_aplicaciones a join pagos_marca p on p.id = a.pago_id
      where a.liquidacion_id = l.id and p.anulado_at is null
    ), 0)
  where l.id = p_id;
  update liquidaciones set pago_estado = case
      when monto_pagado >= monto_final and monto_final > 0 then 'pagado'
      when monto_pagado > 0 then 'parcial'
      when monto_final < 0 then 'acumulado'
      when monto_final = 0 then 'pagado'
      when pago_estado in ('parcial', 'pagado') then 'pendiente'
      else pago_estado
    end
  where id = p_id;
  perform set_config('dominga.recalculando', '', true);
end;
$$;
revoke execute on function estado_pago_liquidacion(uuid) from public, anon, authenticated;

-- p_aplicaciones: [{"liquidacion_id": "...", "monto": 12.5}, ...]; la suma tiene que ser el monto del pago
create or replace function registrar_pago_marca(
  p_marca_id uuid,
  p_fecha date,
  p_monto numeric,
  p_metodo text,
  p_comprobante text,
  p_nota text,
  p_aplicaciones jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_total numeric := 0;
  a record;
  l liquidaciones%rowtype;
begin
  if not is_admin() then
    raise exception 'Solo una admin puede registrar pagos' using errcode = '42501';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto del pago debe ser mayor a cero';
  end if;
  if p_fecha is null or p_fecha > (now() at time zone 'America/Guayaquil')::date then
    raise exception 'La fecha del pago no puede ser futura';
  end if;
  if jsonb_typeof(p_aplicaciones) <> 'array' or jsonb_array_length(p_aplicaciones) = 0 then
    raise exception 'Elige qué liquidaciones cubre el pago';
  end if;

  insert into pagos_marca (marca_id, fecha, monto, metodo, comprobante, nota)
  values (p_marca_id, p_fecha, round(p_monto, 2), p_metodo, nullif(trim(p_comprobante), ''), nullif(trim(p_nota), ''))
  returning id into v_id;

  for a in
    select (e->>'liquidacion_id')::uuid liquidacion_id, round((e->>'monto')::numeric, 2) monto
    from jsonb_array_elements(p_aplicaciones) e
  loop
    if a.monto is null or a.monto <= 0 then
      continue;
    end if;
    select * into l from liquidaciones where id = a.liquidacion_id for update;
    if not found or l.marca_id <> p_marca_id then
      raise exception 'La liquidación no es de esta marca';
    end if;
    if l.acumulada_en is not null then
      raise exception 'El saldo de esa liquidación ya se sumó a otro corte';
    end if;
    if a.monto > l.monto_final - l.monto_pagado then
      raise exception 'El pago supera lo que falta pagar de la liquidación';
    end if;
    insert into pago_aplicaciones (pago_id, liquidacion_id, monto) values (v_id, a.liquidacion_id, a.monto);
    v_total := v_total + a.monto;
    perform estado_pago_liquidacion(a.liquidacion_id);
  end loop;

  if v_total <> round(p_monto, 2) then
    raise exception 'El reparto del pago no suma el monto del pago';
  end if;
  return v_id;
end;
$$;

create or replace function anular_pago_marca(p_pago_id uuid, p_motivo text) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p pagos_marca%rowtype;
  v_liq uuid;
begin
  if not is_admin() then
    raise exception 'Solo una admin puede anular pagos' using errcode = '42501';
  end if;
  if p_motivo is null or char_length(trim(p_motivo)) < 3 then
    raise exception 'Escribe el motivo de la anulación';
  end if;
  select * into p from pagos_marca where id = p_pago_id for update;
  if not found then
    raise exception 'Pago no encontrado';
  end if;
  if p.anulado_at is not null then
    raise exception 'El pago ya estaba anulado';
  end if;
  update pagos_marca set anulado_at = now(), anulado_por = auth.uid(), motivo_anulacion = trim(p_motivo)
    where id = p_pago_id;
  for v_liq in select liquidacion_id from pago_aplicaciones where pago_id = p_pago_id loop
    perform estado_pago_liquidacion(v_liq);
  end loop;
end;
$$;

revoke execute on function registrar_pago_marca(uuid, date, numeric, text, text, text, jsonb) from public, anon;
revoke execute on function anular_pago_marca(uuid, text) from public, anon;
grant execute on function registrar_pago_marca(uuid, date, numeric, text, text, text, jsonb) to authenticated;
grant execute on function anular_pago_marca(uuid, text) to authenticated;

-- deshacer_corte: también se bloquea si hubo pagos, aunque se hayan anulado
create or replace function deshacer_corte(p_liquidacion_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l liquidaciones%rowtype;
begin
  if not is_admin() then
    raise exception 'Sin permisos';
  end if;
  select * into l from liquidaciones where id = p_liquidacion_id for update;
  if not found then
    raise exception 'Liquidación no encontrada';
  end if;
  if l.monto_pagado <> 0 or l.acumulada_en is not null then
    raise exception 'La liquidación ya tiene pagos o se sumó a otro corte';
  end if;
  -- Los pagos anulados quedan como registro y siguen apuntando a la liquidación
  if exists (select 1 from pago_aplicaciones where liquidacion_id = l.id) then
    raise exception 'La liquidación tiene pagos registrados (aunque estén anulados): no se puede deshacer';
  end if;

  perform set_config('dominga.deshacer_corte', 'on', true);
  update ventas set liquidacion_id = null where liquidacion_id = l.id;
  perform set_config('dominga.deshacer_corte', '', true);

  update liquidacion_ajustes set liquidacion_id = null where liquidacion_id = l.id;
  update liquidaciones set acumulada_en = null where acumulada_en = l.id;
  delete from liquidacion_cargos where liquidacion_id = l.id;
  delete from liquidaciones where id = l.id;
end;
$$;
