-- Oracle shared league snapshot for a new Supabase project.
-- Existing projects use tracked migrations. Do not reapply this snapshot.


create extension if not exists http with schema extensions;
create extension if not exists pg_cron;
create schema if not exists oracle;
revoke all on schema oracle from public,anon,authenticated;
grant usage on schema oracle to service_role;

create table oracle.players(
  id bigint generated always as identity primary key,
  proof text not null unique check (proof ~ '^[0-9a-f]{64}$'),
  alias text not null check (alias ~ '^[A-Za-z0-9_-]{3,20}$'),
  joined timestamptz not null default clock_timestamp(),
  renamed timestamptz
);
create unique index oracle_nicks on oracle.players(lower(alias));
create table oracle.days(
  d date primary key, prices jsonb not null, events jsonb not null,
  carry bigint not null default 0, paid bigint, remainder bigint,
  finalized timestamptz, closing jsonb,
  created timestamptz not null default clock_timestamp()
);
create table oracle.entries(
  d date not null references oracle.days, player bigint not null references oracle.players,
  event text not null, side text not null check(side in ('yes','no')),
  stamped timestamptz not null default clock_timestamp(), primary key(d,player,event)
);
create index oracle_player_entries on oracle.entries(player,d desc);
create table oracle.ideas(
  d date not null references oracle.days, id text not null, author bigint not null references oracle.players,
  asset text not null check(asset in ('SOL','ETH','BTC')), shift int not null check (shift in (-5,-3,-1,1,3,5)),
  primary key(d,id), unique(d,author)
);
create index oracle_proposers on oracle.ideas(author);
create table oracle.votes(
  d date not null, player bigint not null references oracle.players, idea text not null,
  primary key(d,player), foreign key(d,idea) references oracle.ideas(d,id)
);
create index oracle_voters on oracle.votes(player);
create index oracle_ballot on oracle.votes(d,idea);
create table oracle.scores(
  d date not null references oracle.days, player bigint not null references oracle.players,
  played int not null, hits int not null, points int generated always as (100*hits) stored,
  simulated bigint not null default 0, primary key(d,player)
);
create index oracle_player_scores on oracle.scores(player,d desc);
do $$
declare n text;
begin
  foreach n in array array['players','days','entries','ideas','votes','scores'] loop
    execute format('alter table oracle.%I enable row level security',n);
  end loop;
end $$;
revoke all on all tables in schema oracle from public,anon,authenticated;
grant select on all tables in schema oracle to service_role;
grant insert on oracle.entries,oracle.ideas,oracle.votes,oracle.players to service_role;
grant update(idea) on oracle.votes to service_role;
grant update(alias,renamed) on oracle.players to service_role;
grant usage on all sequences in schema oracle to service_role;

create function oracle.ms(timestamptz) returns bigint language sql immutable strict
set search_path='' as $$select floor(extract(epoch from $1)*1000)::bigint$$;

create function oracle.roll_day(target date, quotes jsonb) returns void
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
    select coalesce(sum(hits),0) into total from scores where d=previous.d;
    budget=previous.carry+8000000000;
    if total>0 then
      update scores set simulated=floor(budget::numeric*hits/total)::bigint where d=previous.d;
    end if;
    select coalesce(sum(simulated),0) into sent from scores where d=previous.d;
    update days set finalized=clock_timestamp(),closing=quotes,paid=sent,remainder=budget-sent where d=previous.d;
    budget=budget-sent;
  end if;
  insert into days(d,prices,events,carry) values(target,quotes,listing,budget);
end $$;

create function oracle.advance() returns date
language plpgsql security invoker set search_path=oracle,pg_temp set timezone='UTC' as $$
declare
  target date; coin text; res record; price numeric; quotes jsonb='{}';
begin
  if not pg_try_advisory_xact_lock(8495637362) then return null; end if;
  select coalesce(max(d)+1,current_date) into target from days;
  if target>current_date then return target-1; end if;
  foreach coin in array array['SOL','BTC','ETH'] loop
    select * into res from extensions.http_get('https://api.exchange.coinbase.com/products/'||coin||
      '-USD/candles?granularity=86400&start='||(target-1)::text||'T00:00:00Z&end='||(target+1)::text||'T00:00:00Z');
    if res.status<>200 then raise exception 'Coinbase response %',res.status;end if;
    select (c->>3)::numeric into price from jsonb_array_elements(res.content::jsonb) c
      where (c->>0)::bigint=extract(epoch from target::timestamptz)::bigint;
    if price is null or price<=0 then raise exception 'No USD open for %',coin;end if;
    quotes=quotes||jsonb_build_object(coin,round(price*1000000)::bigint);
  end loop;
  perform oracle.roll_day(target,quotes);
  return target;
end $$;
revoke execute on all functions in schema oracle from public,anon,authenticated,service_role;
grant execute on function oracle.ms(timestamptz) to service_role;


create function oracle.round_info(r oracle.days) returns jsonb language sql stable
set timezone='UTC' set search_path=oracle,pg_temp as $$
  select jsonb_build_object('start',ms(r.d::timestamptz),'lock',ms((r.d+1)::timestamptz-interval '5 minutes'),
    'end',ms((r.d+1)::timestamptz),'source','Coinbase','events',r.events,'done',r.finalized is not null,
    'receipts','[]'::jsonb,'observed',false,'gross','10000000000','pool','8000000000','dev','1500000000',
    'reserve','500000000','carry',r.carry::text,'paid',r.paid::text,'remaining',r.remainder::text,'close',r.closing,
    'points',(select coalesce(sum(s.points),0) from scores s where s.d=r.d))
$$;
create function oracle.standings(since_day date,viewer bigint) returns jsonb
language sql stable set search_path=oracle,pg_temp as $$
  with ranked as (
    select player,sum(points) points,sum(hits) hits,sum(played) played from scores where d>=since_day group by player
  ), active as (
    select distinct player from entries where d>=since_day and d>=(current_timestamp at time zone 'UTC')::date-1
    union select player from ranked
  ), board as (
    select p.alias,coalesce(p.id=viewer,false) as me,coalesce(r.points,0) points,coalesce(r.hits,0) hits,
      coalesce(r.played,0) played,
      row_number() over (order by coalesce(r.points,0) desc,p.alias asc) as position
    from active a join players p on p.id=a.player left join ranked r using(player)
  )
  select coalesce(jsonb_agg(to_jsonb(board) order by position),'[]'::jsonb) from board where position<=100 or me
$$;
create function oracle.outcomes(rd date) returns jsonb
language sql stable set search_path=oracle,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('alias',p.alias,'points',s.points,'hits',s.hits,'played',s.played,
    'award',s.simulated::text,'entries',(select jsonb_object_agg(e.event,jsonb_build_object('side',e.side,'at',ms(e.stamped)))
    from entries e where e.player=s.player and e.d=s.d)) order by s.points desc,p.alias),'[]'::jsonb)
  from scores s join players p on p.id=s.player join days d on d.d=s.d where s.d=rd and d.finalized is not null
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
      stamp>=(r.d+1)::timestamptz-interval '5 minutes' or r.finalized is not null then raise exception 'Round closed';end if;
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
  select coalesce(sum(points),0),coalesce(sum(simulated),0) into sum_pts,total_sim from scores where player=player_id;
  select coalesce(jsonb_object_agg(e.event,jsonb_build_object('side',e.side,'at',ms(e.stamped))),'{}')
    into entries_json from entries e where e.d=r.d and e.player=player_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'asset',i.asset,'shift',i.shift,
    'votes',i.votes,'mine',coalesce(i.author=player_id,false)) order by i.votes desc,i.id),'[]')
    into ballot from (select x.*,(select count(*) from votes v where v.d=x.d and v.idea=x.id) votes from ideas x where x.d=r.d) i;
  select coalesce(jsonb_agg(round_info(p)||jsonb_build_object('mine',case when s.player is null then null
    else jsonb_build_object('hits',s.hits,'played',s.played,'points',s.points,'award',s.simulated::text) end)
    order by p.d desc),'[]') into hist from (select * from days where finalized is not null order by d desc limit 30) p
    left join scores s on s.d=p.d and s.player=player_id;
  return jsonb_build_object('now',ms(clock_timestamp()),'alias',nickname,'registered',player_id is not null,
    'points',sum_pts,'balance',total_sim::text,'monday',ms(monday::timestamptz),'league',standings(monday,player_id),
    'allTime',standings(date '2000-01-01',player_id),'participants',participants,'mine',entries_json,
    'round',round_info(r),'history',hist,'proposals',ballot,'voted',(select idea from votes where d=r.d and player=player_id));
end $$;
revoke all on function oracle.round_info(oracle.days),oracle.standings(date,bigint),oracle.outcomes(date),public.oracle_request_v1(text,jsonb)
  from public,anon,authenticated;
grant execute on function oracle.round_info(oracle.days),oracle.standings(date,bigint),oracle.outcomes(date),public.oracle_request_v1(text,jsonb) to service_role;

select oracle.advance();
select cron.schedule('oracle-daily-rollover','*/5 * * * *','select oracle.advance()');
