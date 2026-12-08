-- Las vendedoras solo podían leer su propio perfil, así que en el historial de
-- boletas, anulaciones y cambios de precio veían "—" en vez del nombre de quien
-- lo hizo. Cualquier miembro del equipo (admin o vendedora) puede leer los
-- perfiles; editar sigue siendo solo para admins o el propio perfil.
create policy profiles_member_select on profiles
  for select using (is_member());
