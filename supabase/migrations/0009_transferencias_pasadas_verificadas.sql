-- La verificación de transferencias empezó en la Fase 4 (dic 2026). Las de
-- eventos anteriores ya se habían revisado con el banco, así que Doménica pidió
-- marcarlas como verificadas por ella. Solo toca transferencias activas, sin
-- verificar y anteriores al 1 de diciembre de 2026 (hora de Ecuador).
update boletas
set verificada_por = (select id from profiles where email = 'domenicacepedanogales@gmail.com'),
    verificada_at = now()
where metodo_pago = 'transferencia'
  and estado = 'activa'
  and verificada_at is null
  and fecha < timestamptz '2026-12-01 00:00:00-05';
