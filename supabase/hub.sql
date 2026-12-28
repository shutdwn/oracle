-- Oracle 2.0: independent of rewards, deposits and the price settlement job.
create table oracle.staff(player bigint primary key references oracle.players(id));
create table oracle.watchlist(player bigint references oracle.players(id),fixture text references oracle.fixtures(id),primary key(player,fixture));
create table oracle.follows(player bigint references oracle.players(id),target bigint references oracle.players(id),primary key(player,target),check(player<>target));
create index oracle_followers on oracle.follows(target);
create table oracle.chat(
 id uuid primary key default gen_random_uuid(),fixture text not null references oracle.fixtures(id),
 player bigint not null references oracle.players(id),body text not null check(length(body) between 1 and 280),
 posted timestamptz not null default clock_timestamp(),hidden boolean not null default false
);
create index oracle_threads on oracle.chat(fixture,posted desc) where not hidden;
create index oracle_posts on oracle.chat(player,posted desc);
create table oracle.suggestions(
 id uuid primary key default gen_random_uuid(), player bigint not null references oracle.players(id),
 posted date not null default current_date, spec jsonb not null, state text not null default 'pending'
 check(state in ('pending','approved','rejected')), unique(player,posted)
);
create table oracle.support(suggestion uuid references oracle.suggestions(id),player bigint references oracle.players(id),primary key(suggestion,player));
create table oracle.clubs(id uuid primary key default gen_random_uuid(),name text not null check(length(name) between 3 and 24),
 founder bigint not null unique references oracle.players(id));
create unique index club_name on oracle.clubs(lower(name));
create table oracle.roster(week date,player bigint references oracle.players(id),club uuid not null references oracle.clubs(id),
 joined timestamptz not null default clock_timestamp(),primary key(week,player));
create index oracle_members on oracle.roster(club,week);
create table oracle.operations(id uuid primary key default gen_random_uuid(),operator_id bigint not null references oracle.players(id),
 cmd jsonb not null, created timestamptz not null default clock_timestamp(),processed timestamptz, result text);
create index oracle_ops on oracle.operations(created) where processed is null;
create table oracle.live_feed(fixture text primary key references oracle.fixtures(id),status text not null,caption text not null,observed timestamptz not null default now());
alter table oracle.fixtures drop constraint fixtures_kind_check;
alter table oracle.fixtures add constraint fixtures_kind_check check(kind in ('space','cinema','esports','football','nhl','dota','world','sport'));
do $tables$
declare t text;
begin
 foreach t in array array['staff','watchlist','follows','chat','suggestions','support','clubs','roster','operations','live_feed'] loop
  execute format('alter table oracle.%I enable row level security',t);
  execute format('revoke all on oracle.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on oracle.%I to service_role',t);
 end loop;
end $tables$;
grant insert on oracle.watchlist,oracle.follows,oracle.chat,oracle.suggestions,oracle.support,oracle.clubs,oracle.roster,oracle.operations to service_role;
grant delete on oracle.watchlist,oracle.follows,oracle.support to service_role;
grant update(hidden) on oracle.chat to service_role;

-- One hundred points, never RP. Game selection is fixed at the first complete daily snapshot.
create table oracle.pro_games(match bigint primary key, started timestamptz not null, duration int not null, kills int not null, radiant boolean not null);
alter table oracle.pro_games enable row level security;
revoke all on oracle.pro_games from public,anon,authenticated,service_role;
create index pro_games_day on oracle.pro_games(started);
create function oracle.dota_day() returns void language plpgsql security invoker set timezone='UTC' set search_path=oracle,pg_temp as $$
declare d date=current_date+1; f record; r record; n int; yes_count int; ids text; first_game bigint;
 metric text=(array['time','kills','radiant'])[1+mod(d-date '2020-01-01',3)]; q text;
begin
 q=case metric when 'time' then 'last at least 38 minutes' when 'kills' then 'reach 50 combined kills' else 'end in a Radiant win' end;
 insert into fixtures(id,category,kind,series,question,rule,publisher,source,locks,review,xp,feed_day,meta)
 values('dota-'||d,'sports','dota','Dota 2 · '||to_char(d,'Mon FMDD'),
 'Will at least 2 of the first 3 pro games '||q||'?',
 'The first three completed OpenDota pro games starting on '||to_char(d,'Mon FMDD, YYYY')||' UTC, ordered by start time then match ID. Games under 10 minutes are excluded. Oracle checks the recorded set after 03:00 UTC the following day. Fewer than three by 18:00 UTC voids this challenge.',
 'OpenDota','https://www.opendota.com/matches',d::timestamptz,(d+1)::timestamptz+interval '3 hours',100,d,jsonb_build_object('metric',metric))
 on conflict do nothing;
 begin
  select * into r from extensions.http_get('https://api.opendota.com/api/proMatches');
  if r.status<>200 then raise exception 'OpenDota unavailable';end if;
  insert into pro_games
   select game.match_id,to_timestamp(game.start_time),game.duration,game.radiant_score+game.dire_score,game.radiant_win
   from jsonb_to_recordset(r.content::jsonb) game(match_id bigint,start_time bigint,duration integer,radiant_score int,dire_score int,radiant_win boolean)
   where game.match_id>0 and game.duration>=600 and game.radiant_score>=0 and game.dire_score>=0
   and game.radiant_win is not null and to_timestamp(game.start_time) between now()-interval '6 days' and now()
   on conflict do nothing;
 exception when others then raise warning 'Pro games refresh delayed: %',sqlerrm;end;
 for f in select * from fixtures where kind='dota' and outcome is null and review<=now() loop
  select count(*),count(*) filter(where case f.meta->>'metric' when 'time' then duration>=2280 when 'kills' then kills>=50 else radiant end),
    string_agg(match::text||' ('||case f.meta->>'metric' when 'time' then duration||'s' when 'kills' then kills||' kills' else case when radiant then 'Radiant' else 'Dire' end end||')',', ' order by started,match),
    (array_agg(match order by started,match))[1] into n,yes_count,ids,first_game
  from (select * from pro_games where started>=f.feed_day::timestamptz and started<(f.feed_day+1)::timestamptz order by started,match limit 3) g;
  if n=3 then
   perform resolve_fixture(f.id,case when yes_count>=2 then 'yes' else 'no' end,yes_count||' of 3 · '||ids,'https://www.opendota.com/matches/'||first_game);
  elsif now()>=f.review+interval '15 hours' then
   perform resolve_fixture(f.id,'void','Fewer than three eligible games were recorded.',f.source);
  end if;
 end loop;
 delete from pro_games where started<now()-interval '10 days';
end $$;

-- The scoreboard is independent of the deadline. Only official final scores settle picks.
create function oracle.live_hockey() returns void language plpgsql security invoker set search_path=oracle,pg_temp set timezone='UTC' as $$
declare f record; r record; g jsonb; msg text;
begin
 for f in select * from fixtures where kind='nhl' and outcome is null and review<=now() and review>now()-interval '8 hours' loop
  begin
   select * into r from extensions.http_get('https://api-web.nhle.com/v1/score/'||f.feed_day);
   if r.status<>200 then continue;end if;
   select x into g from jsonb_array_elements(r.content::jsonb->'games') x where x->>'id'=f.meta->>'game';
   if g is null or (g->>'startTimeUTC')::timestamptz is distinct from f.review or
     g#>>'{homeTeam,id}' is distinct from f.meta->>'home' or g#>>'{awayTeam,id}' is distinct from f.meta->>'away' then
     delete from live_feed where fixture=f.id; continue;
   end if;
   if g->>'gameState' in ('LIVE','CRIT') and g->>'gameScheduleState'='OK' then
    msg=concat(g#>>'{homeTeam,abbrev}',' ',g#>>'{homeTeam,score}',' – ',g#>>'{awayTeam,score}',' ',g#>>'{awayTeam,abbrev}', ' · P',g->>'period',' ',g#>>'{clock,timeRemaining}');
    insert into live_feed values(f.id,'live',msg,now()) on conflict(fixture) do update set observed=now(),caption=excluded.caption;
   else
    delete from live_feed where fixture=f.id;
    if g->>'gameState' in ('OFF','FINAL') then perform hockey_day(f.feed_day); end if;
   end if;
  exception when others then raise warning 'Live game delayed: %',sqlerrm;end;
 end loop;
 delete from live_feed where observed<now()-interval '5 minutes';
end $$;
revoke all on function oracle.live_hockey(),oracle.dota_day() from public,anon,authenticated,service_role;
select cron.schedule('oracle-scores','*/2 * * * *','select oracle.live_hockey()');
select cron.schedule('oracle-dota','4,19,34,49 * * * *','select oracle.dota_day()');

-- Private moderation queue. Only the scheduled owner job can write fixtures.
create function oracle.check_spec(s jsonb) returns boolean language sql immutable security invoker set search_path=oracle,pg_temp as $$
 select coalesce(s->>'category' in ('world','sports') and length(trim(s->>'question')) between 10 and 150 and
 length(trim(s->>'rule')) between 12 and 350 and length(s->>'source')<=240 and
 s->>'source' ~ '^https://[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}(/[^[:space:]]*)?$'
 and s->>'lock' ~ '^[0-9]{13}$' and s->>'review' ~ '^[0-9]{13}$' and
 (s->>'review')::bigint-(s->>'lock')::bigint between 0 and 15552000000,false)
$$;
create function oracle.social_write(who bigint,cmd jsonb) returns void language plpgsql security invoker set timezone='UTC' set search_path=oracle,pg_temp as $$
declare op text=cmd->>'op'; item text=cmd->>'id'; msg text=btrim(cmd->>'message');
 staff_ok boolean=exists(select 1 from staff where player=who);
 wk date=date_trunc('week',now())::date; cid uuid; uid bigint; s jsonb=cmd->'spec'; available boolean;
begin
 perform pg_advisory_xact_lock(453,hashtext(who::text));
 if op in ('watch','comment') and not exists(select 1 from fixtures where id=item) then raise exception 'Invalid choice';end if;
 if op='watch' then
  if cmd->>'value'='yes' then
   insert into watchlist values(who,item) on conflict do nothing;
  else delete from watchlist where player=who and fixture=item; end if;
 elsif op='follow' then
  if item is null or item !~ '^[1-9][0-9]{0,13}$' then raise exception 'Invalid choice';end if;
  uid=item::bigint;
  if uid=who or not exists(select 1 from players where id=uid) then raise exception 'Invalid choice';end if;
  if cmd->>'value'='yes' then
   insert into follows values(who,uid) on conflict do nothing;
  else delete from follows where player=who and target=uid;end if;
 elsif op='comment' then
  if coalesce(length(msg),0) not between 1 and 280 or msg ~* '(https?://|www[.]|[a-f0-9]{64}|[[:cntrl:]])' then raise exception 'Use plain text without links or codes';end if;
  if exists(select 1 from chat where player=who and posted>now()-interval '20 seconds') then raise exception 'Please wait before commenting again';end if;
  if not exists(select 1 from profile_stats where id=who and entries>0) then raise exception 'Make a prediction first';end if;
  insert into chat(fixture,player,body) values(item,who,msg);
 elsif op='hide' then
  update chat set hidden=true where id=item::uuid and (player=who or staff_ok);
  if not found then raise exception 'Not available';end if;
 elsif op in ('club','joinClub') then
  if exists(select 1 from roster where player=who and week=wk) then raise exception 'Already on a team this week';end if;
  if op='club' then
    if msg is null or msg !~ '^[[:alnum:]][[:alnum:] _-]{2,23}$' then raise exception 'Use 3–24 letters or numbers';end if;
    begin insert into clubs(name,founder) values(msg,who) returning id into cid;
    exception when unique_violation then raise exception 'Team name taken or already a founder';end;
  else cid=item::uuid;end if;
  perform pg_advisory_xact_lock(454,hashtext(cid::text));
  if not exists(select 1 from clubs where id=cid) or (select count(*) from roster where club=cid and week=wk)>=5 then raise exception 'Team unavailable';end if;
  insert into roster(week,player,club) values(wk,who,cid);
 elsif op='suggest' then
  if not check_spec(s) or (s->>'lock')::bigint<ms(now()+interval '2 hours') then raise exception 'Check question, HTTPS source and times';end if;
  insert into suggestions(player,spec) values(who,s) on conflict do nothing;
  if not found then raise exception 'One event proposal per day';end if;
 elsif op='support' then
  if not exists(select 1 from suggestions where id=item::uuid and state='pending' and (spec->>'lock')::bigint>ms(now())) then raise exception 'Round closed';end if;
  if cmd->>'value'='yes' then insert into support values(item::uuid,who) on conflict do nothing;
  else delete from support where suggestion=item::uuid and player=who;end if;
 elsif op in ('publish','approve','reject','resolve') and staff_ok then
  if op='publish' and (not check_spec(s) or (s->>'lock')::bigint<ms(now()+interval '5 minutes')) then raise exception 'Check question, HTTPS source and times';end if;
  if op='resolve' then
    select (cmd->>'value'='void' or review<=now()) into available from fixtures where id=item and outcome is null and kind not in ('space','dota','nhl');
    if available is not true or coalesce(cmd->>'value','') not in ('yes','no','void') or coalesce(length(msg),0) not between 3 and 350
     or coalesce(cmd->>'url','') !~ '^https://[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}(/[^[:space:]]*)?$' then raise exception 'Check event, evidence and review time';end if;
  end if;
  insert into operations(operator_id,cmd) values(who,cmd-'network'-'ref'-'focus');
 else raise exception 'Not available';
 end if;
end $$;

create function oracle.process_operations() returns void language plpgsql security invoker set search_path=oracle,pg_temp set timezone='UTC' as $$
declare job record; s jsonb; op text; item text; ref text;
begin
 for job in select * from operations where processed is null order by created limit 25 for update skip locked loop
  begin
   if not exists(select 1 from staff where player=job.operator_id) then raise exception 'Not available';end if;
   op=job.cmd->>'op';item=job.cmd->>'id';s=job.cmd->'spec';
   if op='resolve' then
    if not exists(select 1 from fixtures where id=item and kind not in ('space','dota','nhl')) then raise exception 'Automated source';end if;
    perform resolve_fixture(item,job.cmd->>'value',job.cmd->>'message',job.cmd->>'url');
   elsif op in ('publish','approve','reject') then
    if op<>'publish' then
     update suggestions set state=case when op='reject' then 'rejected' else 'approved' end
      where id=item::uuid and state='pending' returning spec into s;
     if not found then raise exception 'Already reviewed';end if;
    end if;
    if op<>'reject' then
     if not check_spec(s) or (s->>'lock')::bigint<=ms(now()) then raise exception 'Stale question';end if;
     ref='market-'||job.id;
     insert into fixtures(id,category,kind,series,question,rule,publisher,source,locks,review)
      values(ref,s->>'category',case when s->>'category'='world' then 'world' when s->>'sport'='esports' then 'esports' else 'sport' end,
      case when op='approve' then 'Community pick' else 'Oracle spotlight' end,s->>'question',s->>'rule','Source',s->>'source',
      to_timestamp((s->>'lock')::bigint/1000.0),to_timestamp((s->>'review')::bigint/1000.0));
    end if;
   else raise exception 'Invalid command';end if;
   update operations set processed=clock_timestamp(),result='Applied' where id=job.id;
  exception when others then
   update operations set processed=clock_timestamp(),result='Not applied. Check status, permissions and dates.' where id=job.id;
  end;
 end loop;
end $$;
revoke all on function oracle.process_operations() from public,anon,authenticated,service_role;
select cron.schedule('oracle-board-review','* * * * *','select oracle.process_operations()');

-- Settled calls only. First seven results per UTC day, one point per correct outcome.
create view oracle.competition with (security_invoker=true) as
 with resolved as (
   select player,stamped,ends,mode,event,hit from oracle.results where hit is not null
   union all
   select p.player,p.stamped,f.settled,'event',f.id,p.side=f.outcome from oracle.fixture_picks p
    join oracle.fixtures f on p.fixture=f.id where f.outcome in ('yes','no')
 )
 select *,date_trunc('week',ends at time zone 'UTC')::date as monday,
  row_number() over(partition by player,(ends at time zone 'UTC')::date order by ends,mode,event) as daily_no
 from resolved;
grant select on oracle.competition to service_role;

create function oracle.hub(viewer bigint,focus bigint) returns jsonb language sql stable security invoker set timezone='UTC' set search_path=oracle,pg_temp as $$
 with vars as (select date_trunc('week',now())::date wk,coalesce(focus,viewer) as person,exists(select 1 from staff where player=viewer) as admin),
 calls as materialized (select c.* from competition c,vars v where c.monday>=v.wk-7 or c.player=v.person),
 cup as (
  select player,monday,count(*) played,count(*) filter(where hit) wins from calls,vars where daily_no<=7 and monday>=wk-7 group by player,monday
 ), table_rank as (
  select c.*,p.alias,p.avatar,row_number() over(partition by monday order by c.wins desc,c.played,player) place
   from cup c join players p on p.id=c.player
 ), member_score as (
   select r.club,r.player,p.alias,count(*) filter(where c.hit) pts from roster r join players p on r.player=p.id
    left join calls c on c.player=r.player and c.monday=r.week and c.daily_no<=7 and c.stamped>=r.joined
   where r.week=(select wk from vars) group by r.club,r.player,p.alias
 ), teams as (
   select b.id,b.name,coalesce(sum(m.pts),0) pts,coalesce(bool_or(m.player=viewer),false) mine,b.founder=viewer owner,
    coalesce(jsonb_agg(jsonb_build_object('alias',m.alias,'id',m.player,'pts',m.pts) order by m.pts desc,m.player) filter(where m.player is not null),'[]') people
   from clubs b left join member_score m on m.club=b.id group by b.id
 ), submissions as (
   select s.id,p.alias,s.spec,count(u.player) votes,coalesce(bool_or(u.player=viewer),false) supported
    from suggestions s join players p on p.id=s.player left join support u on u.suggestion=s.id
    where s.state='pending' and (s.spec->>'lock')::bigint>ms(now())
    group by s.id,p.alias order by votes desc,s.id limit 40
 ), trace as (
  select * from calls where player=(select person from vars) order by ends desc,mode desc,event desc limit 30
 )
 select jsonb_build_object(
  'admin',admin,'now',ms(now()),'person',person,
  'ops',case when admin then (select jsonb_agg(to_jsonb(z)) from (select cmd->>'op' as op,cmd->>'id' as id,ms(created) as at,result from operations order by created desc limit 15) z) end,
  'watched',coalesce((select jsonb_agg(fixture) from watchlist where player=viewer),'[]'),
  'following',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'alias',p.alias,'avatar',p.avatar,'points',coalesce(ps.points,0),'streak',coalesce(ps.streak,0)) order by ps.points desc) from follows f join players p on p.id=f.target left join profile_stats ps on ps.id=f.target where f.player=viewer),'[]'),
  'followers',(select count(*) from follows where target=person),
  'trace',coalesce((select jsonb_agg(jsonb_build_array(ms(ends),hit) order by ends,mode,event) from trace),'[]'),
  'live',coalesce((select jsonb_object_agg(fixture,jsonb_build_object('text',caption,'at',ms(observed))) from live_feed where observed>=now()-interval '5 minutes'),'{}'),
  'comments',coalesce((select jsonb_object_agg(z.fixture,z.posts) from (
    select fixture,jsonb_agg(jsonb_build_object('id',id,'player',player,'alias',alias,'body',body,'at',ms(posted)) order by posted desc) posts
     from (select c.*,p.alias,row_number() over(partition by fixture order by posted desc) rn from chat c join players p on c.player=p.id
     join fixtures f on f.id=c.fixture where not hidden and (f.settled is null or f.settled>=now()-interval '7 days')) visible
     where rn<=15 group by fixture order by max(posted) desc limit 25
   ) z),'{}'),
  'proposals',coalesce((select jsonb_agg(to_jsonb(s) order by s.votes desc,s.id) from submissions s),'[]'),
  'weekEnd',ms((wk+7)::timestamptz),
  'cup',coalesce((select jsonb_agg(to_jsonb(u) order by place) from table_rank u where monday=wk and (place<=50 or player=viewer)),'[]'),
  'champion',(select to_jsonb(u) from table_rank u where monday=wk-7 and place=1 and wins>0),
  'teams',coalesce((select jsonb_agg(to_jsonb(x) order by pts desc,name) from (select * from teams order by mine desc,owner desc,pts desc,name limit 100) x),'[]')
 ) from vars
$$;
revoke all on function oracle.social_write(bigint,jsonb),oracle.check_spec(jsonb),oracle.hub(bigint,bigint) from public,anon,authenticated;
grant execute on function oracle.social_write(bigint,jsonb),oracle.check_spec(jsonb),oracle.hub(bigint,bigint) to service_role;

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
   perform social_write(who,action);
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
      extras=extras||progress(who,coalesce(match_id::text,action->>'room'))||jsonb_build_object('createdRoom',match_id,'fixtures',fixture_board(who),'hub',hub(who,focus_id));
   end if;
   return (base-'league'-'allTime')||jsonb_build_object('arena',extras,'points',coalesce((extras#>>'{me,points}')::bigint,0));
 end if;
 return base;
end $$;

-- Check anonymous read permissions in the same migration.
set local role service_role;
select oracle.hub(null,null)->>'admin';
reset role;
