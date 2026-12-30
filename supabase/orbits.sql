-- Install after studio.sql. Private daily challenge. No XP, RP or replay credits.
create table oracle.daily_charts(
 d date, slot int check(slot between 1 and 5), asset text not null, at_time timestamptz not null,
 chart bigint[] not null check(cardinality(chart)=17), finish bigint not null,
 primary key(d,slot),unique(d,at_time,asset)
);
create table oracle.chart_plays(
 player bigint references oracle.players(id) on delete cascade, d date, slot int,
 opened timestamptz not null, choice text check(choice in ('up','down')),
 primary key(player,d,slot), foreign key(d,slot) references oracle.daily_charts(d,slot)
);
create index chart_totals on oracle.chart_plays(d,slot);
create table oracle.studio_likes(
 owner_id bigint references oracle.studios(player) on delete cascade,
 fan bigint references oracle.players(id) on delete cascade,
 primary key(owner_id,fan), check(owner_id<>fan)
);
create index studio_fan on oracle.studio_likes(fan);
create table oracle.faceoffs(
 token uuid primary key default gen_random_uuid(), host bigint not null references oracle.players(id) on delete cascade,
 ref text not null, guest bigint references oracle.players(id) on delete cascade,
 reply text check(reply in ('yes','no')), joined timestamptz,
 unique(host,ref),check(guest<>host),check((guest is null)=(reply is null))
);
create index faceoff_guest on oracle.faceoffs(guest);
alter table oracle.daily_charts enable row level security;
alter table oracle.chart_plays enable row level security;
alter table oracle.studio_likes enable row level security;
alter table oracle.faceoffs enable row level security;
revoke all on oracle.daily_charts,oracle.chart_plays,oracle.studio_likes,oracle.faceoffs from public,anon,authenticated,service_role;
grant select,insert on oracle.daily_charts,oracle.chart_plays,oracle.faceoffs,oracle.studio_likes to service_role;
grant update(choice) on oracle.chart_plays to service_role;
grant update(guest,reply,joined) on oracle.faceoffs to service_role;
grant delete on oracle.studio_likes to service_role;

-- Freeze the same five windows for everybody, using only contiguous settled candles.
create function oracle.prepare_charts() returns void language plpgsql security invoker
set timezone='UTC' set search_path=oracle,pg_temp as $$
begin
 if exists(select 1 from daily_charts where d=current_date) then return; end if;
 perform pg_advisory_xact_lock(59727021, current_date-date '2026-01-01');
 if exists(select 1 from daily_charts where d=current_date) then return; end if;
 insert into daily_charts(d,slot,asset,at_time,chart,finish)
 with recent as (
  select starts,prices,closing from matches where mode='flash' and ends<=current_date and closing is not null
   order by starts desc limit 2400
 ), windows as (
  select starts,asset,(closing->>asset)::bigint finish,
   array_agg((prices->>asset)::bigint) over w series,min(starts) over w first_at
  from recent cross join unnest(array['SOL','ETH','BTC']) asset
  window w as (partition by asset order by starts rows between 16 preceding and current row)
 ), chosen as (
  select * from windows where first_at=starts-interval '4 hours' and cardinality(series)=17
    and array_position(series,null) is null and finish<>series[17]
  order by md5(current_date::text||starts::text||asset) limit 5
 )
 select current_date,row_number() over(order by starts,asset),asset,starts,series,finish
 from chosen where (select count(*) from chosen)=5;
 if not found then raise exception 'Waiting for market data'; end if;
end $$;

create function oracle.play_chart(who bigint,cmd jsonb) returns void language plpgsql security invoker
set timezone='UTC' set search_path=oracle,pg_temp as $$
declare k int; t timestamptz=clock_timestamp();
begin
 if who is null or cmd->>'id' is distinct from current_date::text or coalesce(cmd->>'value','') !~ '^[1-5]$'
   then raise exception 'Round closed'; end if;
 k=(cmd->>'value')::int;
 if cmd->>'op'='beginChart' then
   perform prepare_charts();
   if k>1 and not exists(select 1 from chart_plays where player=who and d=current_date and slot=k-1
     and (choice is not null or opened+interval '10 seconds'<=t)) then raise exception 'Invalid choice'; end if;
   insert into chart_plays(player,d,slot,opened) values(who,current_date,k,clock_timestamp()) on conflict do nothing;
 elsif cmd->>'op'='answerChart' and cmd->>'side' in ('up','down') then
   update chart_plays set choice=cmd->>'side' where player=who and d=current_date and slot=k
    and choice is null and t>=opened and t<opened+interval '10 seconds';
   -- A timeout or repeated request simply returns the canonical persisted result.
   if not found and not exists(select 1 from chart_plays where player=who and d=current_date and slot=k) then raise exception 'Round closed';end if;
 else raise exception 'Invalid choice'; end if;
end $$;

create function oracle.chart_state(who bigint) returns jsonb language sql stable security invoker
set timezone='UTC' set search_path=oracle,pg_temp as $$
 with plays as (
  select c.*,p.opened,p.choice,p.opened+interval '10 seconds' deadline,
   (p.choice is not null or p.opened+interval '10 seconds'<=statement_timestamp()) revealed,
   case when finish>chart[17] then 'up' else 'down' end correct
  from chart_plays p join daily_charts c using(d,slot) where p.d=current_date and p.player=who
 )
 select jsonb_build_object('day',current_date,'reset',ms((current_date+1)::timestamptz),
  'plays',coalesce(jsonb_agg(jsonb_build_object('slot',slot,'asset',asset,'chart',chart,'until',ms(deadline))||
    case when revealed then jsonb_build_object('finish',finish,'time',ms(at_time),'choice',choice,'correct',correct,
     'stats',(select jsonb_build_array(count(*) filter(where x.choice=p.correct),count(*)) from chart_plays x
       where x.d=p.d and x.slot=p.slot and x.choice is not null)) else '{}'::jsonb end order by slot),'[]')) from plays p
$$;
-- Every source is read through the caller's own player id. The event confirmation remains private.
create view oracle.pick_log with (security_invoker=true) as
 select c.player,c.mode||':'||oracle.ms(c.starts)||':'||c.event ref,
   c.mode,c.event,c.stamped,c.ends,case when c.mode='daily' then c.starts+interval '18 hours' else m.locks end locks,
   'crypto'::text category,c.asset series,null::text question,c.target,c.close,c.side,
   case when hit is null then null when hit then 'win' else 'miss' end result,
   case when hit then c.xp else 0 end earned,c.rp
 from oracle.reward_calls c left join oracle.matches m on (m.mode,m.starts)=(c.mode,c.starts)
 union all
 select p.player,'event:'||oracle.ms(f.locks)||':'||p.fixture,'event',p.fixture,p.stamped,coalesce(f.settled,f.review),f.locks,
   case when f.kind in ('dota','esports') then 'esports' else f.category end, f.series, f.question,
   null::bigint,null::bigint,p.side,case when f.outcome is null then null when f.outcome='void' then 'void' when p.side=f.outcome then 'win' else 'miss' end,
   case when p.side=f.outcome then f.xp else 0 end,0
 from oracle.fixture_picks p join oracle.fixtures f on f.id=p.fixture;
revoke all on oracle.pick_log from public,anon,authenticated;
grant select on oracle.pick_log to service_role;

create function oracle.pick_history(who bigint,cmd jsonb) returns jsonb language sql stable security invoker
set timezone='UTC' set search_path=oracle,pg_temp as $$
 with mine as materialized (select * from pick_log where player=who),
 groups as (
  select category,count(*) filter(where result in ('win','miss')) total,count(*) filter(where result='win') hits,
    count(*) filter(where result is null) active,sum(earned) xp from mine group by category
 ), filtered as (
  select * from mine where case cmd->>'filter' when 'active' then result is null when 'settled' then result is not null
    when 'wins' then result='win' else true end
 ), bounds as (
  select count(*) n,least(greatest(0,(count(*)-1)/25),greatest(0,least(coalesce((cmd->>'page')::int,0),100000))) pg from filtered
 ), windowed as (
  select * from filtered order by case when cmd->>'filter'='active' then ends end,stamped desc,ref
    limit 25 offset (select pg*25 from bounds)
 )
 select jsonb_build_object('filter',cmd->>'filter','page',pg,'total',n,
  'analytics',coalesce((select jsonb_agg(to_jsonb(g) order by g.category) from groups g),'[]'),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('ref',ref,'mode',mode,'category',category,'series',series,
   'question',question,'time',ms(stamped),'end',ms(ends),'lock',ms(locks),'side',side,'target',target,'close',close,
   'result',result,'xp',earned,'rp',rp) order by case when cmd->>'filter'='active' then ends end,stamped desc,ref) from windowed),'[]'),
  'links',coalesce((select jsonb_agg(to_jsonb(l)) from (
    select b.token,p.series,ms(p.ends) as finish,b.guest is not null joined,p.result is not null settled
    from faceoffs b join pick_log p on p.player=b.host and p.ref=b.ref
    where (b.host=who or b.guest=who) and (p.locks>now() or b.guest is not null) order by p.stamped desc limit 24)l),'[]')
 ) from bounds
$$;

-- Friend replies are exhibition-only. Never leak a host's sealed choice in the invite.
create function oracle.invite_pick(who bigint,cmd jsonb) returns uuid language plpgsql security invoker
set timezone='UTC' set search_path=oracle,pg_temp as $$
declare k uuid; f faceoffs%rowtype; item pick_log%rowtype;
begin
 if who is null then raise exception 'Profile not found';end if;
 if cmd->>'op'='makeBeat' then
  select * into item from pick_log where player=who and ref=cmd->>'id';
  if not found or item.locks<=clock_timestamp() or item.result is not null then raise exception 'Round closed'; end if;
  insert into faceoffs(host,ref) values(who,item.ref) on conflict(host,ref) do nothing;
  select token into k from faceoffs where host=who and ref=item.ref;
  return k;
 end if;
 if coalesce(cmd->>'side','') not in ('yes','no') or coalesce(cmd->>'id','') !~ '^[a-f0-9-]{36}$' then raise exception 'Invalid choice';end if;
 select * into f from faceoffs where token=(cmd->>'id')::uuid for update;
 if not found or f.host=who or f.guest is not null then raise exception 'Duel unavailable';end if;
 select * into item from pick_log where player=f.host and ref=f.ref;
 if not found or item.locks<=clock_timestamp() or item.result is not null then raise exception 'Round closed';end if;
 update faceoffs set guest=who,reply=cmd->>'side',joined=clock_timestamp() where token=f.token;
 return f.token;
end $$;

create function oracle.beat_state(who bigint,k uuid) returns jsonb language sql stable security invoker
set timezone='UTC' set search_path=oracle,pg_temp as $$
 select jsonb_build_object('token',b.token,'host',h.alias,'guest',g.alias,'mine',coalesce(who=b.host,false),
  'joined',coalesce(who=b.guest,false),'series',p.series,'question',p.question,'target',p.target,'mode',p.mode,
  'lock',ms(p.locks),'end',ms(p.ends),'done',p.result is not null,'void',p.result='void')
  || case when who in (b.host,b.guest) and b.guest is not null and p.result is not null then
    jsonb_build_object('first',p.side,'second',b.reply,'close',p.close,'answer',
    case when p.result='void' then null when p.result='win' then p.side when p.side='yes' then 'no' else 'yes' end)
    else '{}'::jsonb end
 from faceoffs b join players h on h.id=b.host left join players g on g.id=b.guest
 join pick_log p on p.player=b.host and p.ref=b.ref where b.token=k
$$;
-- One competition point per correct answer among the first seven settled calls per day.
create function oracle.division_stats(who bigint) returns jsonb language sql stable security invoker
set timezone='UTC' set search_path=oracle,pg_temp as $$
 with points as (
  select monday,count(*) filter(where hit) pts from competition where player=who and daily_no<=7 group by monday
 ), dates as (select date_trunc('week',now())::date start_day)
 select jsonb_build_object('previous',coalesce(max(pts) filter(where monday=start_day-7),0),
   'current',coalesce(max(pts) filter(where monday=start_day),0),
   'peak',coalesce(max(pts) filter(where monday<start_day),0),'reset',ms((date_trunc('week',now())+interval '7 days')))
 from dates left join points on true
$$;

create function oracle.week_card(who bigint,prior boolean) returns jsonb language sql stable security invoker
set timezone='UTC' set search_path=oracle,pg_temp as $$
 with dates as (select date_trunc('week',now())-case when prior then interval '7 days' else interval '0 days' end wk),
 seq as (
  select p.*,count(*) filter(where result='miss') over (order by ends,mode,event) as misses
  from pick_log p,dates where player=who and result in ('win','miss') and ends>=wk and ends<wk+interval '7 days'
 ), runs as (select count(*) n from seq where result='win' group by misses),
 standings as (
  select player,row_number() over(order by count(*) filter(where hit) desc,count(*),player) as place,count(*) over() entrants
  from competition,dates where monday=wk::date and daily_no<=7 group by player
 )
 select jsonb_build_object('start',ms(wk),'end',ms(wk+interval '7 days'),'prior',prior,
   'total',(select count(*) from seq),'won',(select count(*) from seq where result='win'),
   'xp',coalesce((select sum(earned) from seq),0),'streak',coalesce((select max(n) from runs),0),
   'place',(select place from standings where player=who),'entrants',coalesce((select max(entrants) from standings),0)) from dates
$$;
create function oracle.gallery(who bigint,owner_key bigint) returns jsonb language sql stable security invoker
set search_path=oracle,pg_temp as $$
 with gallery as (
  select s.player id,p.alias,count(l.fan) hearts,coalesce(bool_or(l.fan=who),false) liked
   from studios s join players p on p.id=s.player left join studio_likes l on l.owner_id=s.player group by s.player,p.alias
 )
 select jsonb_build_object('hearts',coalesce((select hearts from gallery where id=owner_key),0),
  'liked',coalesce((select liked from gallery where id=owner_key),false),
  'random',(select id from gallery where id is distinct from who and id is distinct from owner_key order by random() limit 1),
  'top',coalesce((select jsonb_agg(to_jsonb(t) order by hearts desc,id) from (select id,alias,hearts from gallery order by hearts desc,id limit 10)t),'[]'))
$$;
create function oracle.heart(who bigint,cmd jsonb) returns void language plpgsql security invoker
set search_path=oracle,pg_temp as $$
declare target bigint;
begin
 if coalesce(cmd->>'id','') !~ '^[1-9][0-9]{0,13}$' or coalesce(cmd->>'value','') not in ('yes','no') then raise exception 'Invalid room';end if;
 target=(cmd->>'id')::bigint;
 if target=who or not exists(select 1 from studios where player=target) then raise exception 'Invalid room'; end if;
 if cmd->>'value'='yes' then insert into studio_likes values(target,who) on conflict do nothing;
 else delete from studio_likes where owner_id=target and fan=who;end if;
end $$;

revoke all on function oracle.prepare_charts(),
 oracle.play_chart(bigint,jsonb),
 oracle.chart_state(bigint),
 oracle.pick_history(bigint,jsonb),
 oracle.invite_pick(bigint,jsonb),
 oracle.beat_state(bigint,uuid),
 oracle.division_stats(bigint),
 oracle.week_card(bigint,boolean),
 oracle.gallery(bigint,bigint),
 oracle.heart(bigint,jsonb) from public,anon,authenticated;
grant execute on function oracle.prepare_charts(),
 oracle.play_chart(bigint,jsonb),
 oracle.chart_state(bigint),
 oracle.pick_history(bigint,jsonb),
 oracle.invite_pick(bigint,jsonb),
 oracle.beat_state(bigint,uuid),
 oracle.division_stats(bigint),
 oracle.week_card(bigint,boolean),
 oracle.gallery(bigint,bigint),
 oracle.heart(bigint,jsonb) to service_role;

create or replace function oracle.save_studio(who bigint, cmd jsonb) returns void
language plpgsql security invoker set search_path=oracle,pg_temp as $$
declare
 layout text=cmd->>'value'; parts text[]; version integer;
 n_wins bigint=0; n_played bigint=0; chain bigint=0; xp bigint=0; peak bigint=0;
begin
 if who is null or coalesce(cmd->>'rev','') !~ '^[0-9]{1,9}$'
    or jsonb_typeof(cmd->'rev') is distinct from 'number'
    or jsonb_typeof(cmd->'value') is distinct from 'string'
    or length(layout)>80 then raise exception 'Invalid room'; end if;
 version=(cmd->>'rev')::integer;
 parts=string_to_array(layout,'.');
 if cardinality(parts)<>6 or parts[1] not in ('violet','dawn','ocean','eclipse')
    or parts[2] not in ('wisp','slime','cat','fox','drake','phoenix','none') or parts[3] not in ('left','right')
    or not (parts[4:6] <@ array['fern','orb','lamp','cup','flame','crown','comet','nova','none'])
    or exists(select 1 from unnest(parts[4:6]) x where x<>'none' group by x having count(*)>1)
 then raise exception 'Invalid room'; end if;
 select wins,played,best,points into n_wins,n_played,chain,xp from profile_stats where id=who;
 if not found then n_wins=0;n_played=0;chain=0;xp=0;end if;
 peak=(division_stats(who)->>'peak')::bigint;
 if (parts[2]='drake' and peak<10) or (parts[2]='phoenix' and peak<17)
    or ('comet'=any(parts) and peak<5) or ('nova'=any(parts) and peak<25)
    or (parts[1]='ocean' and n_wins<3) or (parts[1]='eclipse' and xp<500)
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
create or replace function public.oracle_arena_v2(visitor_hash text, action jsonb)
returns jsonb language plpgsql security invoker set timezone='UTC' set search_path=oracle,pg_temp as $$
declare
 kind text=action->>'type'; md text=coalesce(action->>'mode','daily');
 who bigint; focus_id bigint; m oracle.matches%rowtype; base jsonb; extras jsonb;
 net text=action->>'network'; count_req integer; ticket uuid; t timestamptz; incoming bigint; match_id uuid; chosen int; invite uuid; panel text=action->>'panel';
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
   if action->>'op' in ('beginChart','answerChart') then
     perform play_chart(who,action);
   elsif action->>'op' in ('makeBeat','respondBeat') then
     invite=invite_pick(who,action);
   elsif action->>'op'='roomHeart' then
     perform heart(who,action);
   elsif action->>'op'='decorate' then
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
      if panel is not null then
       extras=extras||jsonb_build_object('panel',panel,'division',division_stats(who));
       if panel='challenge' then extras=extras||jsonb_build_object('challenge',chart_state(who)); end if;
       if panel='room' then extras=extras||jsonb_build_object('gallery',gallery(who,coalesce(focus_id,who))); end if;
       if panel='player' and focus_id is not null then extras=extras||jsonb_build_object('visitorLeague',division_stats(focus_id)); end if;
       if panel='picks' then extras=extras||jsonb_build_object('journal',pick_history(who,action)); end if;
       if panel='wrapped' then extras=extras||jsonb_build_object('wrapped',week_card(who,action->>'filter'='last'));end if;
       if invite is null and coalesce(action->>'beat','') ~ '^[0-9a-f-]{36}$' then invite=(action->>'beat')::uuid; end if;
       if invite is not null then extras=extras||jsonb_build_object('beat',beat_state(who,invite));end if;
      end if;
   end if;
   return (base-'league'-'allTime')||jsonb_build_object('arena',extras,'points',coalesce((extras#>>'{me,points}')::bigint,0));
 end if;
 return base;
end $$;

