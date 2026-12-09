-- Finanzas, fase A: una sola ficha por marca.
-- expositores pasa a ser "la participación de una marca en un espacio" y se
-- conecta a su ficha con marca_id. No se modifica ni borra ningún dato
-- existente: solo se crean las fichas y se llena la columna nueva.

-- Clave para reconocer el mismo nombre escrito distinto (mayúsculas, tildes,
-- espacios y signos): "Sacada de Fá " = "sacada de fa"
create or replace function normalizar_nombre(p text) returns text
language sql immutable
as $$
  select lower(regexp_replace(
    translate(coalesce(p, ''), 'áéíóúüñÁÉÍÓÚÜÑàèìòùÀÈÌÒÙ', 'aeiouunAEIOUUNaeiouAEIOU'),
    '[^a-zA-Z0-9]', '', 'g'
  ));
$$;

create table marcas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(trim(nombre)) between 1 and 100),
  contacto text,
  telefono text,
  email text,
  ruc text,
  datos_bancarios text,
  -- Valores por defecto al sumar la marca a un espacio nuevo
  tiene_iva boolean not null default false,
  comision_dominga numeric(5,2) not null default 30 check (comision_dominga between 0 and 100),
  notas text,
  creado_por uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index marcas_nombre_normalizado_idx on marcas (normalizar_nombre(nombre));

alter table marcas enable row level security;
create policy marcas_select on marcas for select using (is_member());
create policy marcas_admin_all on marcas for all using (is_admin()) with check (is_admin());

-- Una ficha por nombre normalizado, con el nombre, IVA y comisión de su
-- participación más reciente
insert into marcas (nombre, tiene_iva, comision_dominga, creado_por, created_at)
select distinct on (normalizar_nombre(x.nombre))
  trim(x.nombre), x.tiene_iva, x.comision_dominga, x.creado_por, x.created_at
from expositores x
join eventos e on e.id = x.evento_id
order by normalizar_nombre(x.nombre), e.fecha_inicio desc, x.created_at desc;

alter table expositores add column marca_id uuid references marcas(id) on delete restrict;

update expositores x
  set marca_id = m.id
  from marcas m
  where normalizar_nombre(m.nombre) = normalizar_nombre(x.nombre);

-- Al sumar una marca a un espacio sin indicar la ficha, se conecta a la que
-- tenga el mismo nombre o se crea una nueva
create or replace function asignar_marca() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.marca_id is null then
    select id into new.marca_id from marcas where normalizar_nombre(nombre) = normalizar_nombre(new.nombre);
    if new.marca_id is null then
      insert into marcas (nombre, tiene_iva, comision_dominga)
      values (trim(new.nombre), new.tiene_iva, new.comision_dominga)
      returning id into new.marca_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger expositores_asignar_marca
  before insert on expositores
  for each row execute function asignar_marca();

alter table expositores alter column marca_id set not null;
create index expositores_marca_idx on expositores(marca_id);

-- Unir dos fichas de la misma marca: las participaciones de la ficha origen
-- pasan a la destino y la ficha origen se elimina. Los nombres, ventas y
-- productos de cada espacio no cambian.
create or replace function unir_marcas(p_origen uuid, p_destino uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_origen marcas%rowtype;
begin
  if not is_admin() then
    raise exception 'Sin permisos para unir marcas';
  end if;
  if p_origen = p_destino then
    raise exception 'Elige dos marcas distintas';
  end if;
  select * into v_origen from marcas where id = p_origen for update;
  if not found or not exists (select 1 from marcas where id = p_destino) then
    raise exception 'Marca no encontrada';
  end if;

  update expositores set marca_id = p_destino where marca_id = p_origen;

  -- Conserva los datos de contacto que la ficha destino no tenga
  update marcas d set
    contacto = coalesce(d.contacto, v_origen.contacto),
    telefono = coalesce(d.telefono, v_origen.telefono),
    email = coalesce(d.email, v_origen.email),
    ruc = coalesce(d.ruc, v_origen.ruc),
    datos_bancarios = coalesce(d.datos_bancarios, v_origen.datos_bancarios),
    notas = case
      when v_origen.notas is null then d.notas
      when d.notas is null then v_origen.notas
      else d.notas || E'\n' || v_origen.notas
    end
  where d.id = p_destino;

  delete from marcas where id = p_origen;
end;
$$;

revoke execute on function unir_marcas(uuid, uuid) from anon;
