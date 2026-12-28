-- Extra predictions for the shared Season Zero arena. Install after season.sql.
-- Kept separate from price calls, daily RP, quest eligibility and pool accounting.
create table oracle.fixtures (
 id text primary key check(id ~ '^[a-z0-9-]{1,64}$'),
 category text not null check(category in ('world','sports')),
 kind text not null check(kind in ('space','cinema','esports','football','nhl')),
 series text not null, question text not null, rule text not null,
 publisher text not null, source text not null check(source like 'https://%'),
 locks timestamptz not null, review timestamptz not null check(review>=locks),
 xp integer not null default 50 check(xp between 1 and 500),
 feed_day date, meta jsonb not null default '{}',
 outcome text check(outcome in ('yes','no','void')), settled timestamptz,
 evidence text, proof_url text check(proof_url like 'https://%'),
 check ((outcome is null and settled is null and evidence is null and proof_url is null)
  or (outcome is not null and settled is not null and evidence is not null and proof_url is not null)),
 unique(kind,feed_day)
);
create table oracle.fixture_picks (
 fixture text references oracle.fixtures(id), player bigint references oracle.players(id),
 side text not null check(side in ('yes','no')), stamped timestamptz not null default clock_timestamp(),
 primary key(fixture,player)
);
create index fixture_history on oracle.fixture_picks(player, stamped desc);
create index fixture_pending on oracle.fixtures(review) where outcome is null;
alter table oracle.fixtures enable row level security;
alter table oracle.fixture_picks enable row level security;
revoke all on oracle.fixtures,oracle.fixture_picks from public,anon,authenticated,service_role;
grant select on oracle.fixtures,oracle.fixture_picks to service_role;
grant insert on oracle.fixture_picks to service_role;

-- Read-only API. Never return another player's pick or reveal the split before entry.
create function oracle.fixture_board(viewer bigint) returns jsonb language sql stable
security invoker set search_path=oracle,pg_temp as $$
 with pool as (
   select f.*,p.side,p.stamped from fixtures f
    left join fixture_picks p on p.fixture=f.id and p.player=viewer
   where f.outcome is null or f.settled>now()-interval '7 days' or p.player is not null
   order by (f.outcome is null) desc, f.settled desc, f.locks limit 100
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',f.id,'category',f.category,'kind',f.kind,'series',f.series,'question',f.question,
   'rule',f.rule,'publisher',f.publisher,'source',f.source,'lock',ms(f.locks),'review',ms(f.review),'xp',f.xp,
   'outcome',f.outcome,'evidence',f.evidence,'proof',f.proof_url,'settled',ms(f.settled),
   'side',f.side,'at',ms(f.stamped),'total',v.total,
   'yes',case when f.side is not null or f.outcome is not null then v.positive end
 ) order by f.locks,f.id),'[]'::jsonb)
 from pool f cross join lateral (select count(*) total,count(*) filter(where side='yes') positive
   from fixture_picks where fixture=f.id) v
$$;
revoke all on function oracle.fixture_board(bigint) from public,anon,authenticated;
grant execute on function oracle.fixture_board(bigint) to service_role;

-- Owner-only settlement. "void" excludes an event from scoring, including streaks.
create function oracle.resolve_fixture(item text, verdict text, note text, proof text)
 returns void language plpgsql security invoker set search_path=oracle,pg_temp as $$
begin
 if verdict is null or verdict not in ('yes','no','void') or coalesce(length(trim(note)),0)<3
    or proof is null or proof not like 'https://%' then raise exception 'Invalid result'; end if;
 update fixtures set outcome=verdict,settled=clock_timestamp(),evidence=note,proof_url=proof
 where id=item and outcome is null and (verdict='void' or clock_timestamp()>=review);
 if not found then raise exception 'Event unavailable or review time not reached';end if;
end $$;
revoke all on function oracle.resolve_fixture(text,text,text,text) from public,anon,authenticated,service_role;

-- A new forecast every day. Resolve only against all eight distinct three-hour readings.
create function oracle.space_events() returns void language plpgsql security invoker
set search_path=oracle,pg_temp set timezone='UTC' as $$
declare d date=current_date+1; f record; response record; peak numeric; n int;
 url text='https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
begin
 insert into fixtures(id,category,kind,series,question,rule,publisher,source,locks,review,feed_day)
 values('kp-'||d,'world','space','Space weather · '||to_char(d,'Mon FMDD'),
   'Will Earth’s Kp index reach 4 on '||to_char(d,'Mon FMDD')||'?',
   'Yes if at least one of NOAA’s eight 3-hour planetary Kp readings for this UTC day is 4.00 or higher. Oracle uses the first complete set checked after 03:00 UTC the next day.',
   'NOAA','https://www.swpc.noaa.gov/products/planetary-k-index',d::timestamptz,
   (d+1)::timestamptz+interval '3 hours',d) on conflict do nothing;
 if not exists(select 1 from fixtures where kind='space' and outcome is null and review<=now()) then return;end if;
 select * into response from extensions.http_get(url);
 if response.status<>200 then raise exception 'Missing Kp feed';end if;
 for f in select * from fixtures where kind='space' and outcome is null and review<=now() loop
   with readings as (
    select (j->>'time_tag')::timestamp ts, (j->>'Kp')::numeric kp
    from jsonb_array_elements(response.content::jsonb) j
    where (j->>'time_tag')::date=f.feed_day and (j->>'station_count')::int>0
   )
   select count(distinct ts),max(kp) into n,peak from readings
    where ts=date_bin('3 hours',ts,'2020-01-01'::timestamp) and kp between 0 and 9;
   if n=8 then
     perform resolve_fixture(f.id,case when peak>=4 then 'yes' else 'no' end,
       'Peak Kp '||peak||' · 8 of 8 intervals · '||f.feed_day||' UTC',url);
   end if;
 end loop;
end $$;

-- One upcoming matchup per NHL game date. Store the original teams and start time.
create function oracle.hockey_day(d date) returns void language plpgsql security invoker
set search_path=oracle,pg_temp set timezone='UTC' as $$
declare response record; games jsonb; item jsonb; f fixtures%rowtype; start_at timestamptz; h text; a text;
 hid integer; aid integer; result_home integer; result_away integer;
begin
 select * into f from fixtures where kind='nhl' and feed_day=d;
 if found and f.outcome is not null then return;end if;
 select * into response from extensions.http_get('https://api-web.nhle.com/v1/score/'||d);
 if response.status<>200 or (response.content::jsonb->>'currentDate')::date is distinct from d then
   raise exception 'Missing NHL schedule';
 end if;
 games=response.content::jsonb->'games';
 if f.id is null then
   select g into item from jsonb_array_elements(games) g
    where g->>'gameState'='FUT' and g->>'gameScheduleState'='OK' and g->>'gameType' in ('2','3')
     and (g->>'gameDate')::date=d and (g->>'startTimeUTC')::timestamptz>clock_timestamp()+interval '90 minutes'
    order by g->>'startTimeUTC',g->>'id' limit 1;
   if item is null then return;end if;
   start_at=(item->>'startTimeUTC')::timestamptz;
   h=item#>>'{homeTeam,name,default}';a=item#>>'{awayTeam,name,default}';
   hid=(item#>>'{homeTeam,id}')::integer;aid=(item#>>'{awayTeam,id}')::integer;
   if hid is null or aid is null or hid=aid or item->>'id' !~ '^[0-9]+$' then return;end if;
   insert into fixtures(id,category,kind,series,question,rule,publisher,source,locks,review,feed_day,meta)
   values('nhl-'||(item->>'id'),'sports','nhl','NHL · '||to_char(d,'Mon FMDD'),
     'Will the '||h||' beat the '||a||'?',
     'The home team must win the official game, including overtime or a shootout. Entries close 15 minutes before the scheduled start. A schedule or team change voids this question.',
     'NHL','https://www.nhl.com/scores/'||d,start_at-interval '15 minutes',start_at,d,
     jsonb_build_object('game',item->>'id','home',hid,'away',aid)) on conflict do nothing;
   return;
 end if;
 select g into item from jsonb_array_elements(games) g where g->>'id'=f.meta->>'game';
 if item is null then return;end if;
 if item->>'gameScheduleState' in ('PPD','CNCL','SUSP') or
   (item->>'startTimeUTC')::timestamptz<>f.review or (item#>>'{homeTeam,id}')::int<>(f.meta->>'home')::int
   or (item#>>'{awayTeam,id}')::int<>(f.meta->>'away')::int
   or (now()<f.locks and item->>'gameState' in ('LIVE','FINAL','OFF')) then
    perform resolve_fixture(f.id,'void','Schedule or matchup changed.',f.source);
 elsif item->>'gameState' in ('FINAL','OFF') and item->>'gameScheduleState'='OK' and now()>=f.review
    and (item->>'startTimeUTC')::timestamptz=f.review and (item#>>'{homeTeam,id}')::int=(f.meta->>'home')::int
    and (item#>>'{awayTeam,id}')::int=(f.meta->>'away')::int then
   result_home=(item#>>'{homeTeam,score}')::integer;result_away=(item#>>'{awayTeam,score}')::integer;
   if result_home>=0 and result_away>=0 and result_home<>result_away then
     perform resolve_fixture(f.id,case when result_home>result_away then 'yes' else 'no' end,
       (item#>>'{homeTeam,abbrev}')||' '||result_home||' – '||result_away||' '||(item#>>'{awayTeam,abbrev}'),f.source);
   end if;
 end if;
end $$;

create function oracle.event_tick() returns void language plpgsql security invoker
set search_path=oracle,pg_temp set timezone='UTC' as $$
declare d date; today_et date=(now() at time zone 'America/New_York')::date;
begin
 if not pg_try_advisory_xact_lock(8495637366) then return;end if;
 update fixtures set outcome='void',settled=clock_timestamp(),evidence='No verified result within seven days.',proof_url=source
   where outcome is null and review<now()-interval '7 days';
 begin perform space_events();exception when others then raise warning 'Space weather update delayed: %',sqlerrm;end;
 for d in select today_et union select today_et+1 union
    select feed_day from fixtures where kind='nhl' and outcome is null and feed_day<today_et
 loop
  begin perform hockey_day(d);exception when others then raise warning 'NHL update delayed for %: %',d,sqlerrm;end;
 end loop;
end $$;
revoke all on function oracle.space_events(),oracle.hockey_day(date),oracle.event_tick() from public,anon,authenticated,service_role;


create or replace view oracle.profile_stats with (security_invoker=true) as
 with ranked_calls as (
   select player,stamped,ends,mode,event,hit,xp,credited from oracle.results
   union all
   select p.player,p.stamped,f.settled,'event',f.id,f.outcome=p.side,f.xp,(f.settled at time zone 'UTC')::date
    from oracle.fixture_picks p join oracle.fixtures f on p.fixture=f.id
    where f.outcome is distinct from 'void'
 ), seq as (
   select *,count(*) filter(where not hit) over(partition by player order by ends,mode,event) as misses
   from ranked_calls
 ), run as (
   select player,misses,count(*) filter(where hit) as streak from seq where hit is not null group by player,misses
 ), streaks as (
   select player,max(streak) as best,(array_agg(streak order by misses desc))[1] as current_streak
   from run group by player
 ), base as (
   select player, min(stamped) as joined,count(*) as entries,count(hit) as played,
    count(*) filter(where hit) as wins,coalesce(sum(xp) filter(where hit),0) as points,
    coalesce(sum(xp) filter(where hit and credited>=date_trunc('week',now())::date),0) as weekly,
    coalesce(bool_or(credited>=date_trunc('week',now())::date),false) as active,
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
      extras=extras||progress(who,coalesce(match_id::text,action->>'room'))||jsonb_build_object('createdRoom',match_id,'fixtures',fixture_board(who));
   end if;
   return (base-'league'-'allTime')||jsonb_build_object('arena',extras,'points',coalesce((extras#>>'{me,points}')::bigint,0));
 end if;
 return base;
end $$;

-- Curated events are reviewed against organizer results. No public settlement endpoint.
insert into oracle.fixtures(id,category,kind,series,question,rule,publisher,source,locks,review)
select * from (values
 ('globes-2027-drama','world','cinema','Golden Globes · Film',
 'Will The Odyssey win Best Motion Picture – Drama?',
 'Yes if The Odyssey is named a winner in the drama film category at the 84th Golden Globes. A shared win counts.',
 'Golden Globes','https://goldenglobes.com/articles/nominations-announced-for-84th-annual-golden-globes/',
 '2027-01-10 22:00Z'::timestamptz,'2027-01-11 05:00Z'::timestamptz),
 ('oscars-2027-nominations','world','cinema','Oscars · Nominations',
 'Will any film earn 10 or more Oscar nominations?',
 'The Academy’s initial list of nominations for the 99th Oscars decides the result. Count nominations per film across all categories, including multiple nominations within one category.',
 'Academy','https://press.oscars.org/news/academy-and-abc-announce-show-dates-99th-and-100th-oscarsr',
 '2027-01-21 00:00Z','2027-01-21 18:00Z'),
 ('blast-bounty-2027','sports','esports','Counter-Strike 2 · BLAST',
 'Will NAVI reach the BLAST Bounty S1 final?',
 'Yes if Natus Vincere qualifies for the grand final of BLAST Premier Bounty S1 2027 in Malta. Withdrawal before the tournament voids the question.',
 'BLAST','https://blast.tv/cs/tournaments/blast-premier-event-1-2027',
 '2027-01-13 23:00Z','2027-01-25 01:00Z'),
 ('iem-krakow-2027','sports','esports','Counter-Strike 2 · IEM',
 'Will any map go to overtime in the Kraków final?',
 'Yes if at least one map in the IEM Kraków 2027 grand final goes beyond regulation into overtime. A walkover voids the question.',
 'ESL','https://pro.eslgaming.com/tour/cs/krakow/',
 '2027-02-06 23:00Z','2027-02-08 01:00Z'),
 ('super-bowl-lxi','sports','football','NFL · Super Bowl LXI',
 'Will the teams score 50 or more points combined?',
 'Add the official final scores of both teams in Super Bowl LXI, including overtime. A total of exactly 50 counts as Yes.',
 'NFL','https://www.nfl.com/super-bowl/event-info/',
 '2027-02-14 18:00Z','2027-02-15 06:00Z')
) as candidates(id,category,kind,series,question,rule,publisher,source,locks,review)
where locks>clock_timestamp() on conflict do nothing;

select cron.schedule('oracle-event-board','7,37 * * * *','select oracle.event_tick()');
