-- Apply as one migration. Only the authenticated SDL server may run the RPC.
begin;
alter table public.gd_records
  add column if not exists merged_demon_id bigint,
  add column if not exists merged_status text,
  add column if not exists video_uploaded_at timestamptz,
  add column if not exists sort_date timestamptz;

create unique index if not exists sdl_one_pending_merge
  on public.merges(player_id, (result->>'source_player_id'))
  where status='pending' and result->>'list_id'='syrian';

create or replace function public.sdl_merge_records(
  source_id uuid, target_id uuid, actor_id uuid, request_id text default null,
  expected_version text default null
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  src text;
  dst text;
  reviewer_name text;
  src_linked boolean;
  dst_linked boolean;
  revision text;
  preview jsonb;
  moved integer;
  archived integer;
  outcome jsonb;
  moved_ids jsonb;
  archived_ids jsonb;
begin
  if source_id = target_id or source_id is null or target_id is null then
    raise exception 'Select two different players.';
  end if;
  perform id from players where id in (source_id, target_id) order by id for update;
  select username, discord_id is not null into strict src, src_linked from players where id = source_id;
  select username, discord_id is not null into strict dst, dst_linked from players where id = target_id;
  select username into strict reviewer_name from players where id = actor_id;
  if request_id is not null then
    perform id from merges where id=request_id and status='pending' and player_id=target_id
      and (case when result->>'source_player_id' is not null
        then result->>'source_player_id'=source_id::text
        else lower(trim(from_username))=lower(trim(src)) end)
      and coalesce(result->>'list_id','syrian')='syrian' for update;
    if not found then raise exception 'Request changed. Reload the merge queue.'; end if;
  end if;

  perform id from gd_records where list_id='syrian' and player_id in (source_id,target_id)
    order by id for update;
  select concat(source_id,src,src_linked,'>',target_id,dst,dst_linked,':', string_agg(id::text||':'||xmin::text, ',' order by id))
    into revision from gd_records where list_id='syrian' and player_id in (source_id,target_id);

  select jsonb_agg(jsonb_build_object(
    'level',coalesce(d.name,s.unlisted_level_name,'Unlisted'), 'progress',s.progress,
    'status',s.status,'targetStatus',t.status,'sameVideo',t.video_url=s.video_url,
    'keepSource',t.id is null or
      (case s.status when 'approved' then 2 when 'pending' then 1 else 0 end >
       case t.status when 'approved' then 2 when 'pending' then 1 else 0 end)
  ) order by s.id) into preview from gd_records s
    left join demons d on d.id=s.demon_id
    left join gd_records t on t.player_id=target_id and t.list_id=s.list_id
      and t.demon_id=s.demon_id and t.progress=s.progress
    where s.player_id=source_id and s.list_id='syrian' and s.status <> 'merged';
  if preview is null then raise exception 'No active SDL records to transfer.'; end if;
  if expected_version is null then
    return jsonb_build_object('source',src,'target',dst,'sourceLinked',src_linked,'targetLinked',dst_linked,'version',revision,'records',preview);
  end if;
  if revision is distinct from expected_version then raise exception 'Records changed. Preview the merge again.'; end if;

  select jsonb_agg(id order by id) into moved_ids from gd_records
    where player_id=source_id and list_id='syrian';

  -- Keep the stronger review decision. On ties the current account wins.
  -- The nullable demon_id frees the unique slot without deleting evidence or history.
  with pairs as (
    select case when
      (case s.status when 'approved' then 2 when 'pending' then 1 else 0 end >
       case t.status when 'approved' then 2 when 'pending' then 1 else 0 end)
      then t.id else s.id end as duplicate_id
    from gd_records s join gd_records t on t.player_id=target_id and t.list_id=s.list_id
      and t.demon_id=s.demon_id and t.progress=s.progress
    where s.player_id=source_id and s.list_id='syrian'
  )
  , archived_rows as (update gd_records r set merged_demon_id=r.demon_id, merged_status=r.status,
    demon_id=null,status='merged'
    from pairs where r.id=pairs.duplicate_id returning r.id)
  select count(*),coalesce(jsonb_agg(id order by id),'[]'::jsonb) into archived,archived_ids from archived_rows;
  update gd_records set player_id=target_id where player_id=source_id and list_id='syrian';
  get diagnostics moved = row_count;
  insert into player_lists (player_id,list_id) values(target_id,'syrian')
    on conflict(player_id,list_id) do nothing;
  outcome := jsonb_build_object('moved_ids',moved_ids,'archived_ids',archived_ids, 'list_id','syrian','source_player_id',source_id,
    'target_player_id',target_id,'moved',moved,'archived',archived);
  if request_id is null then
    insert into merges(id,player_id,from_username,to_username,status,processed_at,reviewer,result)
      values(gen_random_uuid()::text,target_id,src,dst,'completed',now(),reviewer_name,outcome);
  else
    update merges set status='completed',processed_at=now(),reviewer=reviewer_name,
      result=outcome,to_username=dst where id=request_id;
  end if;
  return outcome;
end $$;
revoke all on function public.sdl_merge_records(uuid,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.sdl_merge_records(uuid,uuid,uuid,text,text) to service_role;
commit;
