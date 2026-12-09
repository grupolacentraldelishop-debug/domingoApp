-- Finanzas, fase B: liquidaciones (cortes) por marca.
-- Una liquidación por participación (expositor) y período: el pop-up al cerrarse
-- o el mes de la Vitrina. Cada línea de venta apunta a una sola liquidación
-- (ventas.liquidacion_id) y la base no deja moverla ni editarla después del corte.
-- Solo agrega: ninguna venta existente se modifica.

-- Pop-ups cuyas marcas ya se pagaron fuera de la app (anteriores a la fase B)
alter table eventos add column liquidado_fuera boolean not null default false;
update eventos set liquidado_fuera = true
  where tipo = 'evento' and coalesce(fecha_fin, fecha_inicio) < date '2026-12-01';

create table liquidaciones (
  id uuid primary key default gen_random_uuid(),
  marca_id uuid not null references marcas(id) on delete restrict,
  expositor_id uuid not null references expositores(id) on delete restrict,
  evento_id uuid not null references eventos(id) on delete restrict,
  tipo text not null check (tipo in ('evento', 'mes_vitrina')),
  periodo_inicio date not null,
  periodo_fin date not null,
  mes text check (mes ~ '^\d{4}-\d{2}$'),
  tiene_iva boolean not null default false,
  comision_dominga numeric(5,2) not null,
  -- Números guardados al hacer el corte
  unidades integer not null default 0,
  total_lista numeric(12,2) not null default 0,
  total_descuento numeric(12,2) not null default 0,
  total_cobrado numeric(12,2) not null default 0,
  total_dominga numeric(12,2) not null default 0,
  total_marca numeric(12,2) not null default 0,
  total_iva numeric(12,2) not null default 0,
  total_cargos numeric(12,2) not null default 0,
  total_ajustes numeric(12,2) not null default 0,
  saldo_anterior numeric(12,2) not null default 0,
  -- total_marca − cargos + ajustes + saldo anterior. Negativo = la marca le debe a Dominga
  monto_final numeric(12,2) not null default 0,
  monto_pagado numeric(12,2) not null default 0,
  factura_estado text not null default 'pendiente' check (factura_estado in ('pendiente', 'recibida', 'no_aplica')),
  factura_numero text check (char_length(factura_numero) <= 50),
  factura_fecha date,
  factura_archivo text,
  pago_estado text not null default 'pendiente' check (pago_estado in ('pendiente', 'parcial', 'pagado', 'acumulado')),
  -- Liquidación siguiente a la que se sumó el saldo de esta
  acumulada_en uuid references liquidaciones(id) on delete set null,
  nota text check (char_length(nota) <= 500),
  creado_por uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (periodo_fin >= periodo_inicio),
  check ((tipo = 'mes_vitrina') = (mes is not null))
);
create index liquidaciones_marca_idx on liquidaciones(marca_id, created_at desc);
create index liquidaciones_evento_idx on liquidaciones(evento_id, periodo_inicio desc);
create index liquidaciones_expositor_idx on liquidaciones(expositor_id);

alter table liquidaciones enable row level security;
create policy liquidaciones_admin_select on liquidaciones for select using (is_admin());
create policy liquidaciones_admin_update on liquidaciones for update using (is_admin()) with check (is_admin());
-- Los totales solo los escriben las funciones del corte
revoke insert, update, delete on liquidaciones from authenticated, anon;
grant update (factura_estado, factura_numero, factura_fecha, factura_archivo, pago_estado, nota)
  on liquidaciones to authenticated;

-- Descuentos a la marca dentro del corte: stand, fee mensual, envío u otros
create table liquidacion_cargos (
  id uuid primary key default gen_random_uuid(),
  liquidacion_id uuid not null references liquidaciones(id) on delete cascade,
  concepto text not null check (concepto in ('stand', 'fee', 'envio', 'otro')),
  descripcion text not null check (char_length(trim(descripcion)) between 1 and 120),
  monto numeric(10,2) not null check (monto > 0),
  creado_por uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index liquidacion_cargos_liq_idx on liquidacion_cargos(liquidacion_id);
alter table liquidacion_cargos enable row level security;
create policy liquidacion_cargos_admin on liquidacion_cargos for all using (is_admin()) with check (is_admin());

-- Correcciones después del corte (+ a favor de la marca, − en contra). Sin
-- liquidacion_id están pendientes y entran en el siguiente corte de esa marca.
create table liquidacion_ajustes (
  id uuid primary key default gen_random_uuid(),
  marca_id uuid not null references marcas(id) on delete restrict,
  liquidacion_id uuid references liquidaciones(id) on delete set null,
  liquidacion_origen_id uuid references liquidaciones(id) on delete set null,
  venta_id uuid references ventas(id) on delete set null,
  monto numeric(10,2) not null check (monto <> 0),
  motivo text not null check (char_length(trim(motivo)) between 1 and 300),
  creado_por uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index liquidacion_ajustes_marca_idx on liquidacion_ajustes(marca_id) where liquidacion_id is null;
create index liquidacion_ajustes_liq_idx on liquidacion_ajustes(liquidacion_id);
alter table liquidacion_ajustes enable row level security;
create policy liquidacion_ajustes_admin_select on liquidacion_ajustes for select using (is_admin());
revoke insert, update, delete on liquidacion_ajustes from authenticated, anon;

alter table ventas add column liquidacion_id uuid references liquidaciones(id) on delete restrict;
create index ventas_liquidacion_idx on ventas(liquidacion_id);
create index ventas_sin_liquidar_idx on ventas(expositor_id) where liquidacion_id is null;

-- ---------------------------------------------------------------------
-- Una venta, una liquidación: validación y ventas cerradas
-- ---------------------------------------------------------------------
create or replace function proteger_venta_liquidada() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_liq liquidaciones%rowtype;
  v_fecha timestamptz;
  v_estado text;
begin
  if tg_op = 'DELETE' then
    if old.liquidacion_id is not null then
      raise exception 'La venta está en un corte y no se puede borrar';
    end if;
    return old;
  end if;

  if old.liquidacion_id is not null then
    if new.liquidacion_id is distinct from old.liquidacion_id
       and coalesce(current_setting('dominga.deshacer_corte', true), '') <> 'on' then
      raise exception 'La venta ya está en otro corte';
    end if;
    if (new.pvp, new.cantidad, new.descuento, new.margen_marca, new.margen_dominga, new.expositor_id, new.producto_id)
       is distinct from
       (old.pvp, old.cantidad, old.descuento, old.margen_marca, old.margen_dominga, old.expositor_id, old.producto_id) then
      raise exception 'Venta cerrada en un corte: registra un ajuste';
    end if;
  end if;

  if new.liquidacion_id is not null and old.liquidacion_id is null then
    select * into v_liq from liquidaciones where id = new.liquidacion_id;
    -- La venta se liquida con la participación dueña del producto (Vitrina o pop-up)
    if v_liq.expositor_id <> new.expositor_id then
      raise exception 'La venta no es de la marca y espacio de este corte';
    end if;
    select fecha, estado into v_fecha, v_estado from boletas where id = new.boleta_id;
    if v_estado <> 'activa' then
      raise exception 'Una venta anulada no entra en un corte';
    end if;
    if v_liq.tipo = 'mes_vitrina'
       and (v_fecha at time zone 'America/Guayaquil')::date > v_liq.periodo_fin then
      raise exception 'La venta es posterior al mes del corte';
    end if;
  end if;
  return new;
end;
$$;

create trigger ventas_proteger_liquidada
  before update or delete on ventas
  for each row execute function proteger_venta_liquidada();

-- ---------------------------------------------------------------------
-- Totales y estados
-- ---------------------------------------------------------------------
create or replace function liquidacion_editable(p_id uuid) returns boolean
language sql stable
security definer
set search_path = public
as $$
  select coalesce((select monto_pagado = 0 and acumulada_en is null from liquidaciones where id = p_id), true);
$$;

create or replace function recalcular_liquidacion(p_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cargos numeric;
  v_ajustes numeric;
begin
  select coalesce(sum(monto), 0) into v_cargos from liquidacion_cargos where liquidacion_id = p_id;
  select coalesce(sum(monto), 0) into v_ajustes from liquidacion_ajustes where liquidacion_id = p_id;
  update liquidaciones set
    total_cargos = v_cargos,
    total_ajustes = v_ajustes,
    monto_final = total_marca - v_cargos + v_ajustes + saldo_anterior
  where id = p_id;
  -- Sin pagos todavía: negativo pasa al siguiente corte, cero no hay nada que pagar
  update liquidaciones set pago_estado = case
      when monto_final < 0 then 'acumulado'
      when monto_final = 0 then 'pagado'
      when pago_estado = 'pagado' then 'pendiente'
      else pago_estado
    end
  where id = p_id and monto_pagado = 0 and acumulada_en is null;
end;
$$;

-- El estado de pago a mano: solo acumular / volver a pendiente (los pagos llegan en la fase C)
create or replace function validar_estado_liquidacion() returns trigger
language plpgsql
as $$
begin
  if new.pago_estado is distinct from old.pago_estado
     and coalesce(current_setting('dominga.recalculando', true), '') <> 'on' then
    if old.acumulada_en is not null then
      raise exception 'El saldo ya se sumó a otro corte';
    end if;
    if new.pago_estado not in ('pendiente', 'acumulado') or old.monto_pagado <> 0 then
      raise exception 'Estado de pago no permitido';
    end if;
    if new.pago_estado = 'pendiente' and old.monto_final < 0 then
      raise exception 'La marca debe este saldo: queda para el siguiente corte';
    end if;
  end if;
  if new.factura_estado <> 'recibida' then
    new.factura_numero := null;
    new.factura_fecha := null;
  end if;
  return new;
end;
$$;

create trigger liquidaciones_validar_estado
  before update on liquidaciones
  for each row execute function validar_estado_liquidacion();

-- recalcular_liquidacion cambia pago_estado: se marca como cambio del sistema
create or replace function recalcular_liquidacion_sistema(p_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('dominga.recalculando', 'on', true);
  perform recalcular_liquidacion(p_id);
  perform set_config('dominga.recalculando', '', true);
end;
$$;

create or replace function cambio_cargo_ajuste() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.liquidacion_id is not null
     and not liquidacion_editable(old.liquidacion_id) then
    raise exception 'La liquidación ya tiene pagos o se sumó a otro corte';
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.liquidacion_id is not null
     and not liquidacion_editable(new.liquidacion_id) then
    raise exception 'La liquidación ya tiene pagos o se sumó a otro corte';
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.liquidacion_id is not null then
    perform recalcular_liquidacion_sistema(old.liquidacion_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.liquidacion_id is not null then
    perform recalcular_liquidacion_sistema(new.liquidacion_id);
  end if;
  return coalesce(new, old);
end;
$$;

create trigger liquidacion_cargos_cambio
  after insert or update or delete on liquidacion_cargos
  for each row execute function cambio_cargo_ajuste();
create trigger liquidacion_ajustes_cambio
  after insert or update or delete on liquidacion_ajustes
  for each row execute function cambio_cargo_ajuste();

-- ---------------------------------------------------------------------
-- Generar cortes
-- ---------------------------------------------------------------------
create or replace function generar_liquidacion(
  p_expositor_id uuid,
  p_tipo text,
  p_inicio date,
  p_fin date,
  p_mes text,
  p_hasta timestamptz
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  x expositores%rowtype;
  v_es_dominga boolean;
  v_id uuid;
  v_ventas integer;
  v_cargo_fee numeric := 0;
  v_cargo_envio numeric := 0;
  v_ajustes integer;
  v_saldo numeric;
  v_acumuladas integer;
begin
  select * into x from expositores where id = p_expositor_id;
  select es_dominga into v_es_dominga from marcas where id = x.marca_id;
  -- Productos propios: todo es de Dominga, no se liquida a nadie
  if v_es_dominga then
    return null;
  end if;

  select count(*) into v_ventas
    from ventas v join boletas b on b.id = v.boleta_id
    where v.expositor_id = x.id and v.liquidacion_id is null and b.estado = 'activa'
      and (p_hasta is null or b.fecha < p_hasta);

  if p_tipo = 'evento' then
    -- Stand: se descuenta si no se cobró antes (estado distinto de "pagado").
    -- Solo en el primer corte del pop-up (un corte complementario no lo repite).
    if not exists (select 1 from liquidaciones where expositor_id = x.id) then
      if x.estado <> 'pagado' and x.fee_participacion > 0 then
        v_cargo_fee := x.fee_participacion;
      end if;
      v_cargo_envio := x.pago_envio;
    end if;
  else
    -- Fee mensual de la Vitrina, una vez por mes
    if not exists (select 1 from liquidaciones where expositor_id = x.id and mes = p_mes) then
      v_cargo_fee := x.fee_participacion;
    end if;
  end if;

  select count(*) into v_ajustes from liquidacion_ajustes where marca_id = x.marca_id and liquidacion_id is null;
  select count(*), coalesce(sum(monto_final - monto_pagado), 0) into v_acumuladas, v_saldo
    from liquidaciones where marca_id = x.marca_id and pago_estado = 'acumulado' and acumulada_en is null;

  if v_ventas = 0 and v_cargo_fee = 0 and v_cargo_envio = 0 and v_ajustes = 0 and v_acumuladas = 0 then
    return null;
  end if;

  insert into liquidaciones (
    marca_id, expositor_id, evento_id, tipo, periodo_inicio, periodo_fin, mes,
    tiene_iva, comision_dominga, saldo_anterior
  ) values (
    x.marca_id, x.id, x.evento_id, p_tipo, p_inicio, p_fin, p_mes,
    x.tiene_iva, x.comision_dominga, v_saldo
  ) returning id into v_id;

  update ventas v set liquidacion_id = v_id
    from boletas b
    where b.id = v.boleta_id and v.expositor_id = x.id and v.liquidacion_id is null
      and b.estado = 'activa' and (p_hasta is null or b.fecha < p_hasta);

  update liquidaciones l set
    unidades = t.unidades,
    total_lista = t.lista,
    total_descuento = t.descuento,
    total_cobrado = t.cobrado,
    total_dominga = t.dominga,
    total_marca = t.marca,
    total_iva = case when l.tiene_iva then round(t.cobrado - t.cobrado / 1.15, 2) else 0 end
  from (
    select coalesce(sum(cantidad), 0)::int unidades,
           coalesce(sum(pvp + descuento), 0) lista,
           coalesce(sum(descuento), 0) descuento,
           coalesce(sum(pvp), 0) cobrado,
           coalesce(sum(margen_dominga), 0) dominga,
           coalesce(sum(margen_marca), 0) marca
    from ventas where liquidacion_id = v_id
  ) t
  where l.id = v_id;

  if v_cargo_fee > 0 then
    insert into liquidacion_cargos (liquidacion_id, concepto, descripcion, monto)
    values (v_id, case when p_tipo = 'evento' then 'stand' else 'fee' end,
            case when p_tipo = 'evento' then 'Stand / participación' else 'Fee mensual de la Vitrina' end,
            v_cargo_fee);
  end if;
  if v_cargo_envio > 0 then
    insert into liquidacion_cargos (liquidacion_id, concepto, descripcion, monto)
    values (v_id, 'envio', 'Envío', v_cargo_envio);
  end if;

  update liquidacion_ajustes set liquidacion_id = v_id
    where marca_id = x.marca_id and liquidacion_id is null;
  update liquidaciones set acumulada_en = v_id
    where marca_id = x.marca_id and pago_estado = 'acumulado' and acumulada_en is null and id <> v_id;

  perform recalcular_liquidacion_sistema(v_id);
  return v_id;
end;
$$;

revoke execute on function generar_liquidacion(uuid, text, date, date, text, timestamptz) from public, anon, authenticated;
revoke execute on function recalcular_liquidacion(uuid) from public, anon, authenticated;
revoke execute on function recalcular_liquidacion_sistema(uuid) from public, anon, authenticated;

create or replace function cerrar_evento(p_evento_id uuid) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  e eventos%rowtype;
  x record;
  v_n integer := 0;
begin
  if not is_admin() then
    raise exception 'Sin permisos para cerrar el evento';
  end if;
  select * into e from eventos where id = p_evento_id for update;
  if not found or e.tipo <> 'evento' then
    raise exception 'Evento no encontrado';
  end if;
  if e.liquidado_fuera then
    raise exception 'Las marcas de este pop-up ya se pagaron fuera de la app';
  end if;

  for x in select id from expositores where evento_id = p_evento_id order by nombre loop
    if generar_liquidacion(x.id, 'evento', e.fecha_inicio, coalesce(e.fecha_fin, e.fecha_inicio), null, null) is not null then
      v_n := v_n + 1;
    end if;
  end loop;

  update eventos set estado = 'cerrado' where id = p_evento_id;
  return v_n;
end;
$$;

create or replace function cerrar_mes_vitrina(p_evento_id uuid, p_mes text) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  e eventos%rowtype;
  x record;
  v_inicio date;
  v_fin date;
  v_hasta timestamptz;
  v_n integer := 0;
begin
  if not is_admin() then
    raise exception 'Sin permisos para cerrar el mes';
  end if;
  select * into e from eventos where id = p_evento_id for update;
  if not found or e.tipo <> 'vitrina' then
    raise exception 'Vitrina no encontrada';
  end if;
  if p_mes !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Mes inválido';
  end if;
  v_inicio := (p_mes || '-01')::date;
  v_fin := (v_inicio + interval '1 month')::date - 1;
  if v_inicio < date '2026-12-01' then
    raise exception 'Los cortes de la Vitrina empiezan en diciembre de 2026';
  end if;
  if v_inicio > (now() at time zone 'America/Guayaquil')::date then
    raise exception 'Ese mes todavía no empieza';
  end if;
  v_hasta := (v_fin + 1)::timestamp at time zone 'America/Guayaquil';

  for x in select id from expositores where evento_id = p_evento_id order by nombre loop
    if generar_liquidacion(x.id, 'mes_vitrina', v_inicio, v_fin, p_mes, v_hasta) is not null then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;

-- Deshacer un corte hecho por error (sin pagos y sin haberse sumado a otro)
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

  perform set_config('dominga.deshacer_corte', 'on', true);
  update ventas set liquidacion_id = null where liquidacion_id = l.id;
  perform set_config('dominga.deshacer_corte', '', true);

  update liquidacion_ajustes set liquidacion_id = null where liquidacion_id = l.id;
  update liquidaciones set acumulada_en = null where acumulada_en = l.id;
  delete from liquidacion_cargos where liquidacion_id = l.id;
  delete from liquidaciones where id = l.id;
end;
$$;

-- Ajuste manual: entra en esta liquidación si todavía no tiene pagos, si no en la siguiente
create or replace function agregar_ajuste(p_liquidacion_id uuid, p_monto numeric, p_motivo text) returns text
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
  select * into l from liquidaciones where id = p_liquidacion_id;
  if not found then
    raise exception 'Liquidación no encontrada';
  end if;
  if p_monto is null or p_monto = 0 or abs(p_monto) > 100000 then
    raise exception 'Monto de ajuste inválido';
  end if;
  if liquidacion_editable(l.id) then
    insert into liquidacion_ajustes (marca_id, liquidacion_id, liquidacion_origen_id, monto, motivo)
    values (l.marca_id, l.id, l.id, round(p_monto, 2), trim(p_motivo));
    return 'aplicado';
  end if;
  insert into liquidacion_ajustes (marca_id, liquidacion_origen_id, monto, motivo)
  values (l.marca_id, l.id, round(p_monto, 2), trim(p_motivo));
  return 'siguiente';
end;
$$;

-- Anular una boleta con ventas ya cortadas: la boleta se anula y devuelve stock
-- como siempre, y la parte de la marca queda como ajuste para su siguiente corte
create or replace function anular_boleta(p_boleta_id uuid, p_motivo text default null)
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

  if not (is_owner_of(v_evento_id) or is_collaborator_of(v_evento_id)) then
    raise exception 'Sin permisos para anular esta boleta';
  end if;

  for v_venta in
    select v.id, v.producto_id, v.cantidad, v.descripcion, v.margen_marca, v.liquidacion_id, l.marca_id
    from ventas v left join liquidaciones l on l.id = v.liquidacion_id
    where v.boleta_id = p_boleta_id
  loop
    update productos
      set vendidos = vendidos - v_venta.cantidad
      where id = v_venta.producto_id;

    if v_venta.liquidacion_id is not null and v_venta.margen_marca <> 0 then
      insert into liquidacion_ajustes (marca_id, liquidacion_origen_id, venta_id, monto, motivo, creado_por)
      values (
        v_venta.marca_id, v_venta.liquidacion_id, v_venta.id, -v_venta.margen_marca,
        left('Anulación después del corte: ' || v_venta.cantidad || ' × ' || v_venta.descripcion
             || coalesce(' (' || nullif(trim(p_motivo), '') || ')', ''), 300),
        auth.uid()
      );
    end if;
  end loop;

  update boletas
    set estado = 'anulada',
        anulada_por = auth.uid(),
        anulada_at = now(),
        motivo_anulacion = nullif(trim(p_motivo), '')
    where id = p_boleta_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Facturas de las marcas (archivo o foto), privadas para admins
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('facturas', 'facturas', false, 10485760)
on conflict (id) do nothing;

create policy facturas_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'facturas' and public.is_admin());
create policy facturas_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'facturas' and public.is_admin());
create policy facturas_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'facturas' and public.is_admin());
create policy facturas_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'facturas' and public.is_admin());
