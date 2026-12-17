-- Apply before deploying the SDL admin audit tools.
begin;

alter table public.gd_activity enable row level security;

drop policy if exists hide_admin_audit_from_clients on public.gd_activity;
create policy hide_admin_audit_from_clients
  on public.gd_activity as restrictive
  for all to anon, authenticated
  using (kind is distinct from 'admin_audit')
  with check (kind is distinct from 'admin_audit');

create or replace function public.sdl_write_admin_audit(
  actor_id text, actor_name text, action_name text, target_id text
)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.gd_activity (list_id, kind, payload)
  values ('syrian', 'admin_audit', jsonb_build_object(
    'actor_id', actor_id, 'actor_name', actor_name,
    'action', action_name, 'target', target_id
  ));
$$;

revoke all on function public.sdl_write_admin_audit(text, text, text, text) from public, anon, authenticated;
grant execute on function public.sdl_write_admin_audit(text, text, text, text) to service_role;

commit;
