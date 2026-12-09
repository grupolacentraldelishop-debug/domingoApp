-- Fase F: punto de partida de las cuentas. "Cuánto debería haber" cuenta los
-- movimientos desde esta fecha más el saldo que había ese día en cada cuenta.
create table saldos_iniciales (
  cuenta text primary key check (cuenta in ('banco', 'efectivo')),
  fecha date not null,
  monto numeric(12,2) not null default 0,
  actualizado_por uuid default auth.uid() references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table saldos_iniciales enable row level security;
create policy saldos_iniciales_admin on saldos_iniciales for all using (is_admin()) with check (is_admin());

insert into saldos_iniciales (cuenta, fecha, monto, actualizado_por) values
  ('banco', '2026-12-01', 0, null),
  ('efectivo', '2026-12-01', 0, null);
