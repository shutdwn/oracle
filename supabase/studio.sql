-- Pixel observatories are cosmetic. oracle.rooms remains the private duel table.
create table oracle.studios(
  player bigint primary key references oracle.players(id) on delete cascade,
  design text not null check(length(design) between 1 and 80),
  revision integer not null check(revision>0)
);
alter table oracle.studios enable row level security;
revoke all on oracle.studios from public,anon,authenticated,service_role;
grant select,insert on oracle.studios to service_role;
grant update(design,revision) on oracle.studios to service_role;

-- The display model intentionally has no wallet, recovery or private profile fields.
create function oracle.studio_view(owner_id bigint) returns jsonb
language sql stable security invoker set search_path=oracle,pg_temp as $$
 select jsonb_build_object('id',p.id,'alias',p.alias,'design',s.design,'rev',coalesce(s.revision,0))
 from players p left join studios s on s.player=p.id where p.id=owner_id
$$;

create function oracle.save_studio(who bigint, cmd jsonb) returns void
language plpgsql security invoker set search_path=oracle,pg_temp as $$
declare
 layout text=cmd->>'value'; parts text[]; version integer;
 n_wins bigint=0; n_played bigint=0; chain bigint=0; xp bigint=0;
begin
 if who is null or coalesce(cmd->>'rev','') !~ '^[0-9]{1,9}$'
    or jsonb_typeof(cmd->'rev') is distinct from 'number'
    or jsonb_typeof(cmd->'value') is distinct from 'string'
    or length(layout)>80 then raise exception 'Invalid room'; end if;
 version=(cmd->>'rev')::integer;
 parts=string_to_array(layout,'.');
 if cardinality(parts)<>6 or parts[1] not in ('violet','dawn','ocean','eclipse')
    or parts[2] not in ('wisp','slime','cat','fox','none') or parts[3] not in ('left','right')
    or not (parts[4:6] <@ array['fern','orb','lamp','cup','flame','crown','none'])
    or exists(select 1 from unnest(parts[4:6]) x where x<>'none' group by x having count(*)>1)
 then raise exception 'Invalid room'; end if;
 select wins,played,best,points into n_wins,n_played,chain,xp from profile_stats where id=who;
 if not found then n_wins=0;n_played=0;chain=0;xp=0;end if;
 if (parts[1]='ocean' and n_wins<3) or (parts[1]='eclipse' and xp<500)
    or (parts[2]='cat' and n_played<3) or (parts[2]='fox' and n_wins<5)
    or ('cup'=any(parts) and n_wins<1) or ('flame'=any(parts) and chain<3)
    or ('crown'=any(parts) and n_wins<10)
 then raise exception 'Item locked'; end if;

 if version=0 then
   insert into studios(player,design,revision) values(who,layout,1) on conflict do nothing;
 else
   update studios set design=layout, revision=revision+1 where player=who and revision=version;
 end if;
 if not found then raise exception 'Room changed. Reload before saving.'; end if;
end $$;
revoke all on function oracle.save_studio(bigint,jsonb),oracle.studio_view(bigint) from public,anon,authenticated;
grant execute on function oracle.save_studio(bigint,jsonb),oracle.studio_view(bigint) to service_role;

-- Preserve the verified session, network quota, score and settlement paths from hub.sql.
create or replace function public.oracle_arena_v2(visitor_hash text, action jsonb)
returns jsonb language plpgsql security invoker set timezone='UTC' set search_path=oracle,pg_temp as $$
declare
 kind text=action->>'type'; md text=coalesce(action->>'mode','daily');
 who bigint; focus_id bigint; m oracle.matches%rowtype; base jsonb; extras jsonb;
 net text=action->>'network'; count_req integer; ticket uuid; t timestamptz; incoming bigint; match_id uuid; chosen int;
begin
 if visitor_hash is null or visitor_hash !~ '^[a-f0-9]{64}$' or kind not in
  ('state','pick','propose','vote','restore','rename','avatar','challenge','verify','audit','ledger','duel','join','style','social') then
  raise exception 'Unknown action';
 end if;
 select id into who from players where proof=visitor_hash;
 if kind='audit' then return public.oracle_request_v1(visitor_hash,action);end if;
 if kind='ledger' then
   return (select jsonb_build_object('calls',coalesce(jsonb_agg(jsonb_build_object('player',p.alias,'asset',c.asset,
    'mode',c.mode,'opened',ms(c.starts),'closed',ms(c.ends),'choice',c.side,'target',c.target,'close',c.close,
    'rp',case when s.reward_points is not null then c.rp end,'xp',case when c.hit then c.xp else 0 end) order by c.stamped),'[]'))
    from reward_calls c join players p on p.id=c.player join days d on d.d=c.credited join scores s on s.player=c.player and s.d=d.d
    where d.finalized is not null and c.hit is not null and ms(d.d::timestamptz)=(action->>'round')::bigint);
 end if;
 if kind='restore' and who is null then raise exception 'Profile not found';end if;
 if kind not in ('state','restore') then
   if net is null or net !~ '^[0-9a-f]{64}$' then raise exception 'Network unavailable';end if;
   insert into bursts(bucket,n) values('w'||net,1)
    on conflict(bucket) do update set n=case when bursts.since<now()-interval '1 minute' then 1 else bursts.n+1 end,
    since=case when bursts.since<now()-interval '1 minute' then now() else bursts.since end returning n into count_req;
   if count_req>120 then raise exception 'Too many attempts. Try later.';end if;
   if who is null then
    insert into bursts(bucket,n) values('a'||net,1)
    on conflict(bucket) do update set n=case when bursts.since<now()-interval '1 hour' then 1 else bursts.n+1 end,
    since=case when bursts.since<now()-interval '1 hour' then now() else bursts.since end returning n into count_req;
    if count_req>10 then raise exception 'Profile limit reached. Try later.';end if;
    if coalesce(action->>'ref','') ~ '^[1-9][0-9]{0,13}$' then
      select id into incoming from profile_stats where id=(action->>'ref')::bigint;
    end if;
    insert into players(proof,alias,inviter) values(visitor_hash,'player-'||left(visitor_hash,10),incoming) on conflict(proof) do nothing;
    select id into who from players where proof=visitor_hash;
   end if;
 end if;
 if kind='social' then
   insert into bursts(bucket,n) values('s'||net,1)
    on conflict(bucket) do update set n=case when bursts.since<now()-interval '1 minute' then 1 else bursts.n+1 end,
    since=case when bursts.since<now()-interval '1 minute' then now() else bursts.since end returning n into count_req;
   if count_req>30 then raise exception 'Too many attempts. Try later.';end if;
   if action->>'op'='decorate' then
     perform save_studio(who,action);
   else
     perform social_write(who,action);
   end if;
 elsif kind in ('duel','join') then
   match_id=play_duel(who,action);
 elsif kind='style' then
   if coalesce(action->>'look','') !~ '^[0-9]{1,2}$' then raise exception 'Level locked';end if;
   chosen=(action->>'look')::integer;
   if chosen>30 or chosen*100>coalesce((select points from profile_stats where id=who),0) then raise exception 'Level locked';end if;
   update players set look=chosen where id=who;
 elsif kind='avatar' then
   if coalesce(action->>'avatar','') !~ '^[0-7]$' then raise exception 'Invalid avatar';end if;
   update players set avatar=(action->>'avatar')::smallint where id=who;
 elsif kind='challenge' then
   update players set challenge=gen_random_uuid(),expires=clock_timestamp()+interval '4 minutes'
   where id=who and wallet is null returning challenge into ticket;
   if ticket is null then raise exception 'Wallet already linked';end if;
   return jsonb_build_object('nonce',ticket);
 elsif kind='verify' then
   if coalesce(action->>'address','') !~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' then raise exception 'Invalid wallet';end if;
   begin
    update players set wallet=action->>'address',challenge=null,expires=null
     where id=who and wallet is null and challenge::text=action->>'nonce' and expires>clock_timestamp();
    if not found then raise exception 'Link expired';end if;
   exception when unique_violation then raise exception 'Wallet already linked';end;
 elsif kind='pick' and md='event' then
   if coalesce(action->>'side','') not in ('yes','no') then raise exception 'Invalid choice';end if;
   t=clock_timestamp();
   if not exists(select 1 from fixtures where id=action->>'id' and outcome is null and locks>t
       and ms(locks)::text=action->>'round') then raise exception 'Round closed';end if;
   insert into fixture_picks values(action->>'id',who,action->>'side',t) on conflict do nothing;
   if not found then raise exception 'Already sealed';end if;
 elsif kind='pick' and md<>'daily' then
   select * into m from matches where mode=md and starts=to_timestamp((action->>'round')::bigint/1000.0);
   t=clock_timestamp();
   if m.starts is null or t<m.starts or t>=m.locks or m.closing is not null then raise exception 'Round closed';end if;
   if coalesce(action->>'side','') not in ('yes','no') or coalesce(action->>'id','') not in ('BTC','ETH','SOL')
    then raise exception 'Invalid choice';end if;
   insert into picks values(md,m.starts,who,action->>'id',action->>'side',t) on conflict do nothing;
   if not found then raise exception 'Already sealed';end if;
 end if;
 if kind in ('propose','vote','rename') or (kind='pick' and md='daily') then
  base=public.oracle_request_v1(visitor_hash,action);
 else
  base=public.oracle_request_v1(visitor_hash,'{"type":"state"}');
 end if;
 if coalesce(action->>'focus','') ~ '^[1-9][0-9]{0,13}$' then focus_id=(action->>'focus')::bigint;end if;
 insert into presence(proof) values(visitor_hash) on conflict(proof) do update set seen=now() where presence.seen<now()-interval '25 seconds';
 if action->>'version'='2' then
   extras=arena_state(who,focus_id);
   if action->>'season'='zero' then
      extras=extras||progress(who,coalesce(match_id::text,action->>'room'))||jsonb_build_object('createdRoom',match_id,'fixtures',fixture_board(who),'hub',hub(who,focus_id),
        'studio',studio_view(who),'visit',case when focus_id is not null then studio_view(focus_id) end);
   end if;
   return (base-'league'-'allTime')||jsonb_build_object('arena',extras,'points',coalesce((extras#>>'{me,points}')::bigint,0));
 end if;
 return base;
end $$;

set local role service_role;
select oracle.studio_view(null);
reset role;
