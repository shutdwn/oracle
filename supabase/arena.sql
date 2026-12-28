-- Extend the live pilot in place, including all existing entries and scores.
alter table oracle.players add column avatar smallint not null default 0 check(avatar between 0 and 7),
  add column wallet text unique, add column challenge uuid, add column expires timestamptz;
alter table oracle.scores add column extra int not null default 0;
create table oracle.matches(
  mode text check(mode in ('flash','hourly','weekly')), starts timestamptz, locks timestamptz not null,
  ends timestamptz not null, prices jsonb not null, closing jsonb,
  xp int check(xp>0), primary key(mode,starts),check(starts<locks and locks<ends)
);
create index open_matches on oracle.matches(ends) where closing is null;
create table oracle.picks(
  mode text, starts timestamptz,player bigint references oracle.players,
  event text check(event in ('BTC','SOL','ETH')),side text check(side in ('yes','no')) not null,
  stamped timestamptz not null default clock_timestamp(),primary key(mode,starts,player,event),
  foreign key(mode,starts) references oracle.matches
);
create index picks_by_player on oracle.picks(player,stamped desc);
create table oracle.presence(proof text primary key, seen timestamptz not null default now());
create index active_visits on oracle.presence(seen);
create table oracle.bursts(bucket text primary key, since timestamptz default now(), n integer not null);
alter table oracle.matches enable row level security;
alter table oracle.picks enable row level security;
alter table oracle.presence enable row level security;
alter table oracle.bursts enable row level security;
revoke all on oracle.matches,oracle.picks,oracle.presence,oracle.bursts from public,anon,authenticated;
grant select on oracle.matches,oracle.picks,oracle.presence,oracle.bursts to service_role;
grant insert on oracle.picks,oracle.presence,oracle.bursts to service_role;
grant update(seen) on oracle.presence to service_role;
grant update(since,n) on oracle.bursts to service_role;
grant update(avatar,wallet,challenge,expires) on oracle.players to service_role;

create view oracle.calls with (security_invoker=true) as
 select e.player,e.stamped,'daily'::text as mode,e.d::timestamptz as starts,
  (e.d+1)::timestamptz as ends,e.d as credited,e.event,q->>'asset' as asset,(q->>'level')::bigint as target,
  (d.closing->>(q->>'asset'))::bigint as close,e.side,100 as xp
 from oracle.entries e join oracle.days d using(d)
 join lateral jsonb_array_elements(d.events) q on q->>'id'=e.event
 union all
 select p.player,p.stamped,m.mode,m.starts,m.ends,(m.ends-interval '1 microsecond')::date,
  p.event,p.event,(m.prices->>p.event)::bigint,(m.closing->>p.event)::bigint,p.side,m.xp
 from oracle.picks p join oracle.matches m using(mode,starts);
create view oracle.results with (security_invoker=true) as
 select *, (side='yes')=(close>target) as hit from oracle.calls;
grant select on oracle.calls,oracle.results to service_role;

create function oracle.candle(t timestamptz) returns jsonb language plpgsql
set search_path=oracle,pg_temp set timezone='UTC' as $$
declare coin text; reply record; price numeric; result jsonb='{}'; sec bigint=extract(epoch from t);
begin
 if t>clock_timestamp() or sec%900<>0 then raise exception 'Invalid interval';end if;
 foreach coin in array array['SOL','BTC','ETH'] loop
  select * into reply from extensions.http_get('https://api.exchange.coinbase.com/products/'||coin||
    '-USD/candles?granularity=900&start='||to_char(t-interval '15 minutes','YYYY-MM-DD"T"HH24:MI:SS"Z"')||
    '&end='||to_char(t+interval '15 minutes','YYYY-MM-DD"T"HH24:MI:SS"Z"'));
  if reply.status<>200 then raise exception 'Market data unavailable';end if;
  select (c->>3)::numeric into price from jsonb_array_elements(reply.content::jsonb) c where (c->>0)::bigint=sec;
  if price is null or price<=0 then raise exception 'Opening price pending';end if;
  result=result||jsonb_build_object(coin,round(price*1000000)::bigint);
 end loop;
 return result;
end $$;

create function oracle.arena_tick() returns void language plpgsql
set search_path=oracle,pg_temp set timezone='UTC' as $$
declare
 stamp timestamptz=clock_timestamp();
 f timestamptz=date_bin(interval '15 minutes',stamp,'2020-01-01 00:00:00+00');
 h timestamptz=date_trunc('hour',stamp); w timestamptz=date_trunc('week',stamp);
 t timestamptz; pref jsonb; last_day date;
begin
 if not pg_try_advisory_xact_lock(8495637363) then return;end if;
 delete from presence where seen<stamp-interval '10 minutes';
 delete from bursts where since<stamp-interval '1 day';
 for t in
   select distinct at_time from (
     select ends as at_time from matches where closing is null and ends<=stamp
     union all select x.ts from (values('flash',f),('hourly',h),('weekly',w)) x(k,ts)
       where not exists(select 1 from matches where mode=x.k and starts=x.ts)
   ) u order by at_time limit 4
 loop
   pref=candle(t);
   update matches set closing=pref where ends=t and closing is null;
   if t=f then insert into matches values('flash',f,f+interval '10 min',f+interval '15 min',pref,null,10) on conflict do nothing;end if;
   if t=h then insert into matches values('hourly',h,h+interval '45 min',h+interval '1 hour',pref,null,25) on conflict do nothing;end if;
   if t=w then insert into matches values('weekly',w,w+interval '5 days',w+interval '7 days',pref,null,500) on conflict do nothing;end if;
 end loop;
 select max(d) into last_day from days;
 if last_day<current_date and not exists(select 1 from matches where ends<=(last_day+1)::timestamptz and closing is null) then
   perform oracle.advance();
 end if;
end $$;

create or replace function oracle.roll_day(target date, quotes jsonb) returns void
language plpgsql security invoker set search_path=oracle,pg_temp as $$
declare
  previous oracle.days%rowtype;
  listing jsonb='[]'::jsonb;
  a text; idea record; budget bigint=0; total bigint; sent bigint;
begin
  perform pg_advisory_xact_lock(8495637362);
  if exists(select 1 from days where d=target) then return; end if;
  foreach a in array array['SOL','BTC','ETH'] loop
    if coalesce((quotes->>a)::bigint,0) not between 1 and 9999999999999 then raise exception 'Invalid price for %',a; end if;
    listing=listing||jsonb_build_array(jsonb_build_object('id',a,'asset',a,'level',(quotes->>a)::bigint));
  end loop;
  select * into previous from days order by d desc limit 1 for update;
  if found then
    if previous.d<>target-1 or previous.finalized is not null then raise exception 'Out-of-order day';end if;
    select i.asset,i.shift into idea from ideas i join votes v on v.d=i.d and v.idea=i.id
      where i.d=previous.d group by i.id,i.asset,i.shift order by count(*) desc,i.id asc limit 1;
    if found then
      listing=listing||jsonb_build_array(jsonb_build_object('id','community','asset',idea.asset,'shift',idea.shift,
        'level',round((quotes->>idea.asset)::numeric*(100+idea.shift)/100)::bigint));
    end if;
    insert into scores(d,player,played,hits)
      select e.d,e.player,count(*),count(*) filter(where
        (e.side='yes')=((quotes->>(q->>'asset'))::bigint>(q->>'level')::bigint))
      from entries e join jsonb_array_elements(previous.events) q on q->>'id'=e.event
      where e.d=previous.d group by e.d,e.player;
    if exists(select 1 from matches where ends<=target::timestamptz and closing is null) then raise exception 'Pending intraday data';end if;
    insert into scores(d,player,played,hits,extra)
      select previous.d,player,0,0,sum(case when hit then xp else 0 end)
      from results where credited=previous.d and mode<>'daily' group by player
      on conflict(d,player) do update set extra=excluded.extra;
    select coalesce(sum(points+extra),0) into total from scores where d=previous.d;
    budget=previous.carry+8000000000;
    if total>0 then
      update scores set simulated=floor(budget::numeric*(points+extra)/total)::bigint where d=previous.d;
    end if;
    select coalesce(sum(simulated),0) into sent from scores where d=previous.d;
    update days set finalized=clock_timestamp(),closing=quotes,paid=sent,remainder=budget-sent where d=previous.d;
    budget=budget-sent;
  end if;
  insert into days(d,prices,events,carry) values(target,quotes,listing,budget);
end $$;
create or replace function oracle.round_info(r oracle.days) returns jsonb language sql stable
set timezone='UTC' set search_path=oracle,pg_temp as $$
  select jsonb_build_object('start',ms(r.d::timestamptz),'lock',ms(r.d::timestamptz+interval '18 hours'),
    'end',ms((r.d+1)::timestamptz),'source','Coinbase','events',r.events,'done',r.finalized is not null,
    'receipts','[]'::jsonb,'observed',false,'gross','10000000000','pool','8000000000','dev','1500000000',
    'reserve','500000000','carry',r.carry::text,'paid',r.paid::text,'remaining',r.remainder::text,'close',r.closing,
    'points',(select coalesce(sum(s.points+s.extra),0) from scores s where s.d=r.d))
$$;
create or replace function oracle.outcomes(rd date) returns jsonb
language sql stable set search_path=oracle,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('alias',p.alias,'points',s.points+s.extra,'otherXp',s.extra,'hits',s.hits,'played',s.played,
    'award',s.simulated::text,'entries',(select jsonb_object_agg(e.event,jsonb_build_object('side',e.side,'at',ms(e.stamped)))
    from entries e where e.player=s.player and e.d=s.d)) order by s.points desc,p.alias),'[]'::jsonb)
  from scores s join players p on p.id=s.player join days d on d.d=s.d where s.d=rd and d.finalized is not null
$$;

revoke all on function oracle.candle(timestamptz),oracle.arena_tick() from public,anon,authenticated,service_role;
select cron.schedule('oracle-daily-rollover','* * * * *','select oracle.arena_tick()');

create view oracle.profile_stats with (security_invoker=true) as
 with seq as (
   select *,count(*) filter(where not hit) over(partition by player order by ends,mode,event) as misses
   from oracle.results
 ), run as (
   select player,misses,count(*) filter(where hit) as streak from seq where hit is not null group by player,misses
 ), streaks as (
   select player,max(streak) as best,(array_agg(streak order by misses desc))[1] as current_streak
   from run group by player
 ), stats as (
   select player, min(stamped) as joined,count(*) as entries,count(hit) as played,
    count(*) filter(where hit) as wins,coalesce(sum(xp) filter(where hit),0) as points,
    coalesce(sum(xp) filter(where hit and credited>=date_trunc('week',now())::date),0) as weekly,
    bool_or(credited>=date_trunc('week',now())::date) as active,
    coalesce(sum(xp) filter(where hit and credited=current_date),0) as today
   from seq group by player
 )
 select p.id,p.alias,p.avatar,p.wallet is not null as verified,s.entries,s.played,s.wins,s.points,s.weekly,s.active,s.today,
 coalesce(k.best,0) as best,coalesce(k.current_streak,0) as streak,
 row_number() over(order by s.joined,p.id) as member,
 row_number() over(order by s.points desc,s.wins desc,s.joined,p.id) as position,
 row_number() over(order by s.active desc,s.weekly desc,s.joined,p.id) as week_rank
 from stats s join oracle.players p on p.id=s.player left join streaks k using(player);
grant select on oracle.profile_stats to service_role;

create function oracle.social_counts(viewer bigint, md text, ts timestamptz)
 returns jsonb language sql stable set search_path=oracle,pg_temp as $$
 select coalesce(jsonb_object_agg(event,jsonb_build_object('side',choice,'yes',up,'total',n)),'{}')
 from (select event,max(side) filter(where player=viewer) choice,count(*) filter(where side='yes') up,count(*) n
   from results where mode=md and starts=ts group by event having bool_or(player=viewer)) x
$$;

create function oracle.arena_state(viewer bigint,focus bigint) returns jsonb
 language sql stable set search_path=oracle,pg_temp set timezone='UTC' as $$
 with profiles as materialized (select * from profile_stats),
 live as (select * from matches where starts<=now() and ends>now()),
 activity as (
   select c.player,c.stamped atime,c.mode,c.asset,'pick'::text kind,0 xp from results c
   union all select c.player,c.ends,c.mode,c.asset,'win',c.xp from results c where hit
   union all select p.id,p.joined,'','','join',0 from players p
 ), recent as (select a.*,p.alias,p.avatar from activity a join players p on p.id=a.player order by a.atime desc limit 8),
 my_calls as (select * from results where player=viewer order by stamped desc limit 80)
 select jsonb_build_object(
  'me',(select to_jsonb(p) from profiles p where id=viewer),
  'account',(select jsonb_build_object('id',id,'avatar',avatar,'verified',wallet is not null) from players where id=viewer),
  'focus',(select to_jsonb(p) from profiles p where id=focus),
  'board',(select coalesce(jsonb_agg(to_jsonb(p) order by position),'[]') from profiles p where position<=100 or (active and week_rank<=100) or id=viewer),
  'online',(select count(*) from presence where seen>now()-interval '2 min'),
  'people',(select count(*) from profiles),
  'participants',(select count(distinct player) from results where stamped>=current_date),
  'totalXP',(select coalesce(sum(today),0) from profiles),
  'distributed',(select coalesce(sum(paid),0)::text from days),
  'daily',social_counts(viewer,'daily',(select max(d)::timestamptz from days)),
  'matches',(select coalesce(jsonb_object_agg(mode,jsonb_build_object('start',ms(starts),'lock',ms(locks),'end',ms(ends),
    'xp',xp,'prices',prices,'votes',social_counts(viewer,mode,starts))),'{}') from live),
  'feed',(select coalesce(jsonb_agg(jsonb_build_object('id',player,'alias',alias,'avatar',avatar,'mode',mode,'asset',asset,
    'type',kind,'time',ms(atime),'xp',xp) order by atime desc),'[]') from recent),
  'calls',(select coalesce(jsonb_agg(jsonb_build_object('asset',asset,'mode',mode,'end',ms(ends),'side',side,
      'target',target,'close',close,'xp',xp,'hit',hit) order by stamped desc),'[]') from my_calls))
$$;
create or replace function public.oracle_request_v1(visitor_hash text, action jsonb)
returns jsonb language plpgsql security invoker set timezone='UTC' set search_path=oracle,pg_temp as $$
declare
  kind text=coalesce(action->>'type','state');
  player_id bigint; nickname text='player-'||left(visitor_hash,10); requested text;
  r oracle.days%rowtype; monday date=date_trunc('week',now())::date;
  item text=action->>'id'; opt text=action->>'side'; symbol text=action->>'asset';
  n int; sum_pts bigint; total_sim numeric; participants bigint;
  hist jsonb; ballot jsonb; entries_json jsonb; stamp timestamptz; initial boolean;
begin
  if visitor_hash is null or visitor_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid profile';end if;
  if kind='audit' then
    return jsonb_build_object('mode','Shared points. All SOL amounts are simulated.',
      'rounds',(select coalesce(jsonb_agg(round_info(z)||jsonb_build_object('outcomes',outcomes(z.d)) order by z.d desc),'[]')
        from (select * from days where finalized is not null order by d desc limit 30) z));
  end if;
  if kind not in ('pick','propose','vote','state','rename','restore') then raise exception 'Unknown action';end if;
  select p.id,p.alias into player_id,nickname from players p where p.proof=visitor_hash;
  initial=player_id is null;
  if initial then
    if kind='restore' then raise exception 'Profile not found';end if;
    nickname='player-'||left(visitor_hash,10);
    if kind not in ('state','restore') then
      insert into players(proof,alias) values(visitor_hash,nickname) on conflict(proof) do nothing;
      select p.id,p.alias into player_id,nickname from players p where p.proof=visitor_hash;
    end if;
  end if;
  if kind in ('pick','propose','vote') then perform pg_advisory_xact_lock_shared(8495637362);end if;
  select * into r from days order by d desc limit 1;
  if r.d is null then raise exception 'Waiting for market data'; end if;
  if kind='rename' then
    requested=trim(action->>'alias');
    if requested is null or requested !~ '^[A-Za-z0-9_]{3,18}$' then raise exception 'Use 3–18 letters, digits or underscores';end if;
    if lower(requested) in ('admin','oracle','support','oracletechsol','moderator') then raise exception 'Name unavailable';end if;
    begin
      update players set alias=requested,renamed=clock_timestamp() where id=player_id and
        (renamed is null or renamed<clock_timestamp()-interval '1 day') returning alias into nickname;
      if not found then raise exception 'You can change your name once per day';end if;
    exception when unique_violation then raise exception 'Name unavailable';end;
  elsif kind in ('pick','propose','vote') then
    stamp=clock_timestamp();
    if (action->>'round')::bigint is distinct from ms(r.d::timestamptz) or stamp<r.d::timestamptz or
      stamp>=r.d::timestamptz+interval '18 hours' or r.finalized is not null then raise exception 'Round closed';end if;
    if kind='pick' then
      if opt is null or opt not in ('yes','no') or not exists(select 1 from jsonb_array_elements(r.events) j where j->>'id'=item)
      then raise exception 'Invalid choice';end if;
      insert into entries(d,player,event,side,stamped) values(r.d,player_id,item,opt,stamp) on conflict do nothing;
      if not found then raise exception 'Already sealed';end if;
    else
      if kind='propose' then
        if symbol is null or symbol not in ('SOL','BTC','ETH') or coalesce(action->>'shift','') !~ '^-?[135]$'
          then raise exception 'Invalid proposal';end if;
        n=(action->>'shift')::int;
        item=symbol||'_'||n;
        insert into ideas(d,id,author,asset,shift) values(r.d,item,player_id,symbol,n) on conflict do nothing;
        if not found then raise exception 'Target already submitted or daily limit reached'; end if;
      end if;
      if not exists(select 1 from ideas where d=r.d and id=item) then raise exception 'Unknown proposal';end if;
      insert into votes(d,player,idea) values(r.d,player_id,item)
        on conflict(d,player) do update set idea=excluded.idea;
    end if;
  end if;
  select count(distinct player) into participants from entries where d=r.d;
  select coalesce(sum(points+extra),0),coalesce(sum(simulated),0) into sum_pts,total_sim from scores where player=player_id;
  select coalesce(jsonb_object_agg(e.event,jsonb_build_object('side',e.side,'at',ms(e.stamped))),'{}')
    into entries_json from entries e where e.d=r.d and e.player=player_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'asset',i.asset,'shift',i.shift,
    'votes',i.votes,'mine',coalesce(i.author=player_id,false)) order by i.votes desc,i.id),'[]')
    into ballot from (select x.*,(select count(*) from votes v where v.d=x.d and v.idea=x.id) votes from ideas x where x.d=r.d) i;
  select coalesce(jsonb_agg(round_info(p)||jsonb_build_object('mine',case when s.player is null then null
    else jsonb_build_object('hits',s.hits,'played',s.played,'points',s.points+s.extra,'award',s.simulated::text) end)
    order by p.d desc),'[]') into hist from (select * from days where finalized is not null order by d desc limit 30) p
    left join scores s on s.d=p.d and s.player=player_id;
  return jsonb_build_object('now',ms(clock_timestamp()),'alias',nickname,'registered',player_id is not null,
    'points',sum_pts,'balance',total_sim::text,'monday',ms(monday::timestamptz),'league',standings(monday,player_id),
    'allTime',standings(date '2000-01-01',player_id),'participants',participants,'mine',entries_json,
    'round',round_info(r),'history',hist,'proposals',ballot,'voted',(select idea from votes where d=r.d and player=player_id));
end $$;

create function public.oracle_arena_v2(visitor_hash text, action jsonb)
returns jsonb language plpgsql security invoker set timezone='UTC' set search_path=oracle,pg_temp as $$
declare
 kind text=action->>'type'; md text=coalesce(action->>'mode','daily');
 who bigint; focus_id bigint; m oracle.matches%rowtype; base jsonb; extras jsonb;
 net text=action->>'network'; count_req integer; ticket uuid; t timestamptz;
begin
 if visitor_hash is null or visitor_hash !~ '^[a-f0-9]{64}$' or kind not in
  ('state','pick','propose','vote','restore','rename','avatar','challenge','verify','audit','ledger') then
  raise exception 'Unknown action';
 end if;
 select id into who from players where proof=visitor_hash;
 if kind='audit' then return public.oracle_request_v1(visitor_hash,action);end if;
 if kind='ledger' then
   return (select jsonb_build_object('calls',coalesce(jsonb_agg(jsonb_build_object('player',p.alias,'asset',c.asset,
    'mode',c.mode,'opened',ms(c.starts),'closed',ms(c.ends),'choice',c.side,'target',c.target,'close',c.close,
    'xp',case when c.hit then c.xp else 0 end) order by c.stamped),'[]'))
    from results c join players p on p.id=c.player join days d on d.d=c.credited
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
    insert into players(proof,alias) values(visitor_hash,'player-'||left(visitor_hash,10)) on conflict(proof) do nothing;
    select id into who from players where proof=visitor_hash;
   end if;
 end if;
 if kind='avatar' then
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
   return (base-'league'-'allTime')||jsonb_build_object('arena',extras,'points',coalesce((extras#>>'{me,points}')::bigint,0));
 end if;
 return base;
end $$;
revoke all on function oracle.social_counts(bigint,text,timestamptz),oracle.arena_state(bigint,bigint),public.oracle_arena_v2(text,jsonb) from public,anon,authenticated;
grant execute on function oracle.social_counts(bigint,text,timestamptz),oracle.arena_state(bigint,bigint),public.oracle_arena_v2(text,jsonb) to service_role;


create or replace function oracle.arena_state(viewer bigint,focus bigint) returns jsonb
 language sql stable set search_path=oracle,pg_temp set timezone='UTC' as $$
 with profiles as materialized (select * from profile_stats),
 live as (select * from matches where starts<=now() and ends>now()),
 streak_count as (
   select *,count(*) filter(where not hit) over(partition by player order by ends,mode,event) as losses
   from results where hit is not null
 ), earned as (
   select player,ends,mode,asset,xp,
     sum(xp) over(partition by player order by ends,mode,event) as xp_total,
     row_number() over(partition by player,losses order by ends,mode,event) as consecutive
   from streak_count where hit
 ), activity as (
   select c.player,c.stamped atime,c.mode,c.asset,'pick'::text kind,0 xp from results c
   union all select c.player,c.ends,c.mode,c.asset,'win',c.xp from results c where hit
   union all select player,ends,mode,asset,'streak',consecutive from earned where consecutive in (3,7,10,25,50,100)
   union all select player,ends,mode,asset,'rank',xp_total from earned
      where exists(select 1 from unnest(array[500,1500,5000,15000,50000]) threshold where threshold>xp_total-xp and threshold<=xp_total)
   union all select p.id,p.joined,'','','join',0 from players p
 ), recent as (select a.*,p.alias,p.avatar from activity a join players p on p.id=a.player order by a.atime desc limit 8),
 my_calls as (select * from results where player=viewer order by stamped desc limit 80)
 select jsonb_build_object(
  'me',(select to_jsonb(p) from profiles p where id=viewer),
  'account',(select jsonb_build_object('id',id,'avatar',avatar,'verified',wallet is not null) from players where id=viewer),
  'focus',coalesce((select to_jsonb(p) from profiles p where id=focus),
    (select jsonb_build_object('id',p.id,'alias',p.alias,'avatar',p.avatar,'verified',p.wallet is not null) from players p where id=focus)),
  'board',(select coalesce(jsonb_agg(to_jsonb(p) order by position),'[]') from profiles p where position<=100 or (active and week_rank<=100) or id=viewer),
  'online',(select count(*) from presence where seen>now()-interval '2 min'),
  'people',(select count(*) from profiles),
  'participants',(select count(distinct player) from results where stamped>=current_date),
  'totalXP',(select coalesce(sum(today),0) from profiles),
  'distributed',(select coalesce(sum(paid),0)::text from days),
  'daily',social_counts(viewer,'daily',(select max(d)::timestamptz from days)),
  'matches',(select coalesce(jsonb_object_agg(mode,jsonb_build_object('start',ms(starts),'lock',ms(locks),'end',ms(ends),
    'xp',xp,'prices',prices,'votes',social_counts(viewer,mode,starts))),'{}') from live),
  'feed',(select coalesce(jsonb_agg(jsonb_build_object('id',player,'alias',alias,'avatar',avatar,'mode',mode,'asset',asset,
    'type',kind,'time',ms(atime),'xp',xp) order by atime desc),'[]') from recent),
  'calls',(select coalesce(jsonb_agg(jsonb_build_object('asset',asset,'mode',mode,'end',ms(ends),'side',side,
      'target',target,'close',close,'xp',xp,'hit',hit) order by stamped desc),'[]') from my_calls))
$$;
