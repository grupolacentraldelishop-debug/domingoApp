-- Las vistas corrían con los permisos de su dueño (postgres) y saltaban el RLS:
-- con la anon key pública cualquiera podía leer datos de facturación de clientes
-- y la liquidación de las marcas sin iniciar sesión.
-- security_invoker hace que apliquen el RLS de las tablas base según quién consulta.
alter view liquidacion_marca set (security_invoker = true);
alter view ventas_con_datos_facturacion set (security_invoker = true);

revoke select on liquidacion_marca from anon;
revoke select on ventas_con_datos_facturacion from anon;
