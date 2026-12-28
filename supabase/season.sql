-- Season Zero progression, separate from simulated pool allocations.
alter table oracle.players add column look smallint not null default 0 check(look between 0 and 30),
 add column inviter bigint references oracle.players(id) check(inviter<>id);
create index referred_by on oracle.players(inviter) where inviter is not null;
grant update(look,inviter) on oracle.players to service_role;
alter table oracle.scores add column reward_points integer check(reward_points>=0);

create view oracle.reward_calls with (security_invoker=true) as
 with ordered as (
  select r.*,row_number() over(partition by player,credited,mode,(event='community') order by stamped,event) as attempt
  from oracle.results r
 )
 select *,case when hit and attempt<=3 then 10 else 0 end as rp from ordered;

create view oracle.quest_days with (security_invoker=true) as
 with plays as (
   select player,stamped::date d,count(*) as calls,
     count(distinct mode) filter(where mode<>'weekly' or extract(isodow from stamped)<=5) as modes
   from oracle.results group by player,stamped::date
 ), runs as (
   select player,credited d,hit,count(*) filter(where not hit)
    over(partition by player,credited order by ends,mode,event) as losses
   from oracle.results where hit is not null
 ), streaks as (
   select player,d,max(n) as best from (
    select player,d,losses,count(*) as n from runs where hit group by player,d,losses
   ) z group by player,d
 ), tasks as (
   select player,d,coalesce(calls,0) as calls,coalesce(modes,0) as modes,
    case when extract(isodow from d)>5 then 3 else 4 end as required,
    coalesce(best,0) as best,v.idea is not null as voted
   from plays full join streaks using(player,d) full join oracle.votes v using(player,d)
 )
 select *,case when calls>=5 then 25 else 0 end+
   case when best>=3 then 50 else 0 end+case when voted then 10 else 0 end+
   case when modes>=required then 75 else 0 end+
   case when calls>=5 and best>=3 and voted and modes>=required then 100 else 0 end as xp
 from tasks;

create view oracle.invites with (security_invoker=true) as
 with finals as (
   select distinct p.id,p.inviter,r.mode,r.starts,r.ends from oracle.players p
   join oracle.results r on p.id=r.player where p.inviter is not null and r.hit is not null
 ), qualifying as (
   select *,row_number() over(partition by id order by ends,mode) as n from finals
 )
 select p.id,p.inviter,count(q.n) rounds,max(q.ends) filter(where n=3) qualified
 from oracle.players p left join qualifying q on q.id=p.id where p.inviter is not null group by p.id,p.inviter;
create view oracle.bonus with (security_invoker=true) as
 select player,d,xp from oracle.quest_days where xp>0
 union all select inviter,(qualified-interval '1 microsecond')::date,50 from oracle.invites where qualified is not null;

grant select on oracle.reward_calls,oracle.quest_days,oracle.invites,oracle.bonus to service_role;
create or replace view oracle.profile_stats with (security_invoker=true) as
 with seq as (
   select *,count(*) filter(where not hit) over(partition by player order by ends,mode,event) as misses
   from oracle.results
 ), run as (
   select player,misses,count(*) filter(where hit) as streak from seq where hit is not null group by player,misses
 ), streaks as (
   select player,max(streak) as best,(array_agg(streak order by misses desc))[1] as current_streak
   from run group by player
 ), base as (
   select player, min(stamped) as joined,count(*) as entries,count(hit) as played,
    count(*) filter(where hit) as wins,coalesce(sum(xp) filter(where hit),0) as points,
    coalesce(sum(xp) filter(where hit and credited>=date_trunc('week',now())::date),0) as weekly,
    bool_or(credited>=date_trunc('week',now())::date) as active,
    coalesce(sum(xp) filter(where hit and credited=current_date),0) as today
   from seq group by player
 ), bonus_totals as (
   select player,sum(xp) total,sum(xp) filter(where d>=date_trunc('week',now())::date) weekly,
     sum(xp) filter(where d=current_date) today from oracle.bonus group by player
 ), stats as (
   select b.player,b.joined,b.entries,b.played,b.wins,
     b.points+coalesce(bt.total,0) points,b.weekly+coalesce(bt.weekly,0) weekly,
     b.active or bt.weekly is not null as active,b.today+coalesce(bt.today,0) today
   from base b left join bonus_totals bt using(player)
 )
 select p.id,p.alias,p.avatar,p.wallet is not null as verified,s.entries,s.played,s.wins,s.points,s.weekly,s.active,s.today,
 coalesce(k.best,0) as best,coalesce(k.current_streak,0) as streak,
 row_number() over(order by s.joined,p.id) as member,
 row_number() over(order by s.points desc,s.wins desc,s.joined,p.id) as position,
 row_number() over(order by s.active desc,s.weekly desc,s.joined,p.id) as week_rank,p.look
 from stats s join oracle.players p on p.id=s.player left join streaks k using(player);

create table oracle.tapes(asset text primary key, updated timestamptz not null, series jsonb not null);
alter table oracle.tapes enable row level security;
revoke all on oracle.tapes from public,anon,authenticated;
grant select on oracle.tapes to service_role;
create function oracle.market_tape(warm boolean default false) returns integer
language plpgsql set search_path=oracle,pg_temp set timezone='UTC' as $$
declare symbol text; res record; points jsonb; cnt int=0;
begin
 if not pg_try_advisory_xact_lock(8495637364) then return 0;end if;
 if not warm and not exists(select 1 from presence where seen>now()-interval '3 minutes') then return 0;end if;
 foreach symbol in array array['BTC','ETH','SOL'] loop
   begin
    select * into res from extensions.http_get('https://api.exchange.coinbase.com/products/'||symbol||
       '-USD/candles?granularity=60&start='||to_char(now()-interval '60 minutes','YYYY-MM-DD"T"HH24:MI:SS"Z"')||
       '&end='||to_char(now(),'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
    if res.status<>200 then continue; end if;
    select jsonb_agg(jsonb_build_array((x->>0)::bigint*1000,round((x->>4)::numeric*1000000)::bigint) order by (x->>0)::bigint)
     into points from jsonb_array_elements(res.content::jsonb) x
      where (x->>4)::numeric>0 and (x->>0)::bigint between extract(epoch from now()-interval '61 minutes') and extract(epoch from now());
    if jsonb_array_length(points)>=2 then
      insert into tapes values(symbol,clock_timestamp(),points) on conflict(asset) do update set series=excluded.series, updated=excluded.updated;
      cnt=cnt+1;
    end if;
   exception when others then
    raise warning 'Price history refresh failed for %',symbol;
   end;
 end loop;
 return cnt;
end $$;
revoke all on function oracle.market_tape(boolean) from public,anon,authenticated,service_role;
select cron.schedule('oracle-chart-snapshots','* * * * *','select oracle.market_tape()');

create table oracle.rooms(
 room uuid primary key default gen_random_uuid(), host bigint not null references oracle.players,
 opponent bigint references oracle.players, starts timestamptz not null, created timestamptz default now(),
 first_set text not null check(first_set ~ '^[yn]{3}$'), second_set text check(second_set ~ '^[yn]{3}$'),
 check(opponent is null or opponent<>host), check(opponent is not null or second_set is null)
);
create index host_games on oracle.rooms(host,starts desc);
create index opponent_games on oracle.rooms(opponent,starts desc);
create unique index distinct_pair on oracle.rooms(least(host,opponent),greatest(host,opponent),starts) where opponent is not null;
alter table oracle.rooms enable row level security;
revoke all on oracle.rooms from public,anon,authenticated;
grant select,insert,update(opponent,second_set) on oracle.rooms to service_role;

create view oracle.games with (security_invoker=true) as
 with g as (
  select r.*,a.alias host_name,b.alias guest_name,m.prices,m.closing,
    case when m.closing is not null and r.second_set is not null then
     (select string_agg(case when (m.closing->>symbol)::bigint>(m.prices->>symbol)::bigint then 'y' else 'n' end,'' order by idx)
      from unnest(array['SOL','BTC','ETH']) with ordinality as symbols(symbol,idx)) end answers
   from oracle.rooms r join oracle.players a on a.id=r.host left join oracle.players b on b.id=r.opponent
    left join oracle.matches m on m.mode='flash' and m.starts=r.starts
 )
 select g.*,
  case when answers is not null then (select count(*) from generate_series(1,3) i where substr(first_set,i,1)=substr(answers,i,1)) end a_score,
  case when answers is not null then (select count(*) from generate_series(1,3) i where substr(second_set,i,1)=substr(answers,i,1)) end b_score
 from g;
grant select on oracle.games to service_role;

create function oracle.play_duel(who bigint,cmd jsonb) returns uuid language plpgsql
set search_path=oracle,pg_temp set timezone='UTC' as $$
declare
 token uuid; rival bigint; choices text=cmd->>'choices'; start_at timestamptz; existing rooms%rowtype;
begin
 if choices is null or choices !~ '^[yn]{3}$' then raise exception 'Pick all three directions';end if;
 perform pg_advisory_xact_lock(710000000000+who);
 if (select count(*) from rooms where (host=who or (opponent=who and second_set is not null))
     and starts>clock_timestamp()-interval '15 minutes')>=3 then raise exception 'Finish a duel first';end if;
 if cmd->>'type'='duel' then
   if cmd->>'opponent' is not null then
    select id into rival from players where id=(cmd->>'opponent')::bigint and id<>who;
    if rival is null then raise exception 'Invalid opponent';end if;
   end if;
   start_at=date_bin(interval '15 minutes',clock_timestamp()+interval '10 minutes','2020-01-01'::timestamptz)+interval '15 minutes';
   insert into rooms(host,opponent,starts,first_set) values(who,rival,start_at,choices) returning room into token;
 else
   select * into existing from rooms where room=(cmd->>'room')::uuid for update;
   if not found or existing.host=who or (existing.opponent is not null and existing.opponent<>who)
      or existing.second_set is not null or existing.starts<=clock_timestamp() then raise exception 'Duel unavailable';end if;
   if exists(select 1 from rooms where host=who and opponent=existing.host and starts=existing.starts) then raise exception 'Pair already matched';end if;
   update rooms set opponent=who,second_set=choices where room=existing.room returning room into token;
 end if;
 return token;
exception when unique_violation then raise exception 'Pair already matched';
 when invalid_text_representation then raise exception 'Duel unavailable';
end $$;

create function oracle.duel_state(viewer bigint, requested text) returns jsonb language sql stable
set search_path=oracle,pg_temp set timezone='UTC' as $$
 with visible as (
   select g.* from games g where host=viewer or opponent=viewer or
     (room::text=requested and opponent is null and starts>now())
    order by (room::text=requested) desc nulls last,created desc limit 25
 ), finished as (
    select host player,a_score pts,b_score other from games where answers is not null
    union all select opponent,b_score,a_score from games where answers is not null
 ), board as (
    select p.id,p.alias,p.avatar,count(*) total,count(*) filter(where pts>other) wins,
      sum(case when pts>other then 3 when pts=other then 1 else 0 end) score
    from finished f join players p on p.id=f.player group by p.id
    order by score desc,wins desc,p.alias limit 100
 )
 select jsonb_build_object(
  'list',coalesce((select jsonb_agg(jsonb_build_object('room',room,'start',ms(starts),'host',host,'rival',opponent,
    'first',host_name,'second',guest_name,'joined',second_set is not null,'answer',answers,'a',a_score,'b',b_score,
    'mine',case when host=viewer then first_set when opponent=viewer then second_set end,
    'theirs',case when answers is not null then case when host=viewer then second_set else first_set end end)
    order by created desc) from visible),'[]'),
  'board',coalesce((select jsonb_agg(to_jsonb(board) order by score desc,wins desc,alias) from board),'[]'))
$$;
revoke all on function oracle.duel_state(bigint,text),oracle.play_duel(bigint,jsonb) from public,anon,authenticated;
grant execute on function oracle.duel_state(bigint,text),oracle.play_duel(bigint,jsonb) to service_role;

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
    update scores s set reward_points=x.rp from
      (select player,sum(rp)::integer rp from reward_calls where credited=previous.d group by player) x
      where s.d=previous.d and s.player=x.player;
    select coalesce(sum(reward_points),0) into total from scores where d=previous.d;
    budget=previous.carry+8000000000;
    if total>0 then
      update scores set simulated=floor(budget::numeric*reward_points/total)::bigint where d=previous.d;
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
    'rewardPoints',(select sum(s.reward_points) from scores s where s.d=r.d),
    'points',(select coalesce(sum(s.points+s.extra),0) from scores s where s.d=r.d))
$$;
create or replace function oracle.outcomes(rd date) returns jsonb
language sql stable set search_path=oracle,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('alias',p.alias,'points',s.points+s.extra,'otherXp',s.extra,'rewardPoints',s.reward_points,'hits',s.hits,'played',s.played,
    'award',s.simulated::text,'entries',(select jsonb_object_agg(e.event,jsonb_build_object('side',e.side,'at',ms(e.stamped)))
    from entries e where e.player=s.player and e.d=s.d)) order by s.points desc,p.alias),'[]'::jsonb)
  from scores s join players p on p.id=s.player join days d on d.d=s.d where s.d=rd and d.finalized is not null
$$;
create function oracle.insights(viewer bigint) returns jsonb language sql stable
set search_path=oracle,pg_temp set timezone='UTC' as $$
 with settled as materialized (
  select player,asset,side,hit from results where hit is not null and credited>=current_date-29
 ), stats as (
   select asset,count(*) n,count(*) filter(where hit) hits,count(*) filter(where side='yes') up,
     count(*) filter(where player=viewer) mine,count(*) filter(where player=viewer and hit) wins
   from settled group by asset
 ), best as (
   select distinct on (asset) asset,player,count(*) filter(where hit) wins,count(*) total
   from settled group by asset,player having bool_or(hit)
   order by asset,wins desc,total asc,player
 )
 select coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object('best',p.alias,'leader',p.id,'bestHits',b.wins,'bestN',b.total)
   order by s.n desc,s.asset),'[]') from stats s left join best b using(asset) left join players p on p.id=b.player
$$;
create function oracle.progress(viewer bigint, requested text) returns jsonb language sql stable
set search_path=oracle,pg_temp set timezone='UTC' as $$
 with rp as materialized (select * from reward_calls where credited=current_date),
 counts as (select mode,count(*) used from rp where player=viewer and event<>'community' group by mode),
 last_calls as (select * from reward_calls where player=viewer order by stamped desc limit 80)
 select jsonb_build_object(
  'duels',duel_state(viewer,requested),
  'tasks',(select to_jsonb(q)-'player' from quest_days q where player=viewer and d=current_date),
  'bonus',(select coalesce(sum(xp),0) from bonus where player=viewer),
  'refs',(select jsonb_build_object('joined',count(*),'qualified',count(qualified)) from invites where inviter=viewer),
  'signals',insights(viewer),
  'recentWins',(select coalesce(jsonb_agg(jsonb_build_object('end',ms(ends),'asset',asset,'mode',mode,'event',event,'xp',xp)
    order by ends desc,mode,event),'[]') from (select * from results where player=viewer and hit order by ends desc,mode,event limit 10) wins),
  'prices',(select coalesce(jsonb_object_agg(asset,jsonb_build_object('updated',ms(updated),'series',series)),'{}') from tapes),
  'rp',(select jsonb_build_object('mine',coalesce(sum(rp.rp) filter(where player=viewer),0),'total',coalesce(sum(rp.rp),0)) from rp),
  'used',(select coalesce(jsonb_object_agg(mode,used),'{}') from counts),
  'history',(select coalesce(jsonb_agg(jsonb_build_object('mode',mode,'end',ms(ends),'event',event,'rp',rp,'attempt',attempt) order by stamped desc),'[]') from last_calls)
 )
$$;
revoke all on function oracle.insights(bigint),oracle.progress(bigint,text) from public,anon,authenticated;
grant execute on function oracle.insights(bigint),oracle.progress(bigint,text) to service_role;
create or replace function public.oracle_arena_v2(visitor_hash text, action jsonb)
returns jsonb language plpgsql security invoker set timezone='UTC' set search_path=oracle,pg_temp as $$
declare
 kind text=action->>'type'; md text=coalesce(action->>'mode','daily');
 who bigint; focus_id bigint; m oracle.matches%rowtype; base jsonb; extras jsonb;
 net text=action->>'network'; count_req integer; ticket uuid; t timestamptz; incoming bigint; match_id uuid; chosen int;
begin
 if visitor_hash is null or visitor_hash !~ '^[a-f0-9]{64}$' or kind not in
  ('state','pick','propose','vote','restore','rename','avatar','challenge','verify','audit','ledger','duel','join','style') then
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
 if kind in ('duel','join') then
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
      extras=extras||progress(who,coalesce(match_id::text,action->>'room'))||jsonb_build_object('createdRoom',match_id);
   end if;
   return (base-'league'-'allTime')||jsonb_build_object('arena',extras,'points',coalesce((extras#>>'{me,points}')::bigint,0));
 end if;
 return base;
end $$;
