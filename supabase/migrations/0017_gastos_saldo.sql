-- Lo que falta pagar de cada gasto, para poder filtrar los pendientes desde la app
alter table gastos add column saldo numeric(10,2) generated always as (monto - monto_pagado) stored;
create index gastos_saldo_idx on gastos(fecha) where saldo > 0;
drop index if exists gastos_pendientes_idx;
