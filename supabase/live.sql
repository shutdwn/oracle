-- Live screens, crowd records and a separate cosmetic inventory. No changes to scores or payouts.
create table oracle.box_settings(
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  payee text not null check(payee ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$')
);
insert into oracle.box_settings(payee) values('Gppnn1iKVM5WEtPPwyyCvHkgh13jnjmpjZbW3JdsLdAF');

create table oracle.box_orders(
  id uuid primary key default gen_random_uuid(),
  buyer bigint not null references oracle.players(id),
  payer text not null, payee text not null check(payer <> payee),
  tier smallint not null check (tier between 1 and 4),
  lamports bigint generated always as ((array[100000000,300000000,600000000,1500000000])[tier]) stored,
  reference text unique not null, blockhash text not null, last_height bigint not null check(last_height>0),
  created timestamptz not null default now(), expired timestamptz,
  receipt text unique, granted timestamptz, item smallint,
  unique(buyer,item),
  check(item between 3*tier-2 and 3*tier),
  check((receipt is null)=(item is null) and (receipt is null)=(granted is null)),
  check(expired is null or receipt is null)
);
create unique index box_one_pending on oracle.box_orders(buyer) where receipt is null and expired is null;
create table oracle.orbi_styles(
  buyer bigint primary key references oracle.players(id),
  item smallint not null,
  foreign key(buyer,item) references oracle.box_orders(buyer,item)
);
alter table oracle.box_settings enable row level security;
alter table oracle.box_orders enable row level security;
alter table oracle.orbi_styles enable row level security;
revoke all on oracle.box_settings,oracle.box_orders,oracle.orbi_styles from public,anon,authenticated,service_role;
grant select on oracle.box_settings,oracle.box_orders,oracle.orbi_styles to service_role;
grant insert,update on oracle.box_orders to service_role;
grant insert,update,delete on oracle.orbi_styles to service_role;

-- Only the edge worker can prepare and settle an order. The browser never supplies a grant.
create function public.oracle_boxes_v1(visitor_hash text, action jsonb) returns jsonb
language plpgsql security invoker set search_path=oracle,pg_temp as $$
declare
  who bigint; address text; op text=action->>'op'; k int; config box_settings%rowtype;
  ord box_orders%rowtype; options smallint[]; b integer; n integer;
begin
  if visitor_hash is null or visitor_hash !~ '^[0-9a-f]{64}$' then raise exception 'Unknown buyer'; end if;
  select id,wallet into who,address from players where proof=visitor_hash for update;
  if who is null or address is null then raise exception 'Link a wallet first';end if;
  if op='equip' then
    k=(action->>'item')::int;
    if k=0 then delete from orbi_styles where buyer=who;
    elsif exists (select 1 from box_orders where buyer=who and item=k) then
      insert into orbi_styles(buyer,item) values(who,k)
        on conflict(buyer) do update set item=excluded.item;
    else raise exception 'Item locked';end if;
    return jsonb_build_object('worn',k);
  elsif op='open' then
    select * into config from box_settings where enabled;
    if config.payee is null or config.payee is distinct from action->>'payee' then raise exception 'Store paused';end if;
    if address is distinct from action->>'payer' or address=config.payee then raise exception 'Use your linked buyer wallet';end if;
    if exists(select 1 from box_orders where buyer=who and receipt is null and expired is null) then raise exception 'Check your pending order';end if;
    k=(action->>'tier')::int;
    if k is null or k not between 1 and 4 then raise exception 'Invalid tier';end if;
    if (select count(*) from box_orders where buyer=who and tier=k and item is not null)>=3 then raise exception 'Collection complete';end if;
    insert into box_orders(buyer,payer,payee,tier,reference,blockhash,last_height)
     values(who,address,config.payee,k,action->>'reference',action->>'blockhash',(action->>'height')::bigint)
     returning * into ord;
  else
    select * into ord from box_orders where id=(action->>'order')::uuid and buyer=who for update;
    if not found then raise exception 'Order unavailable';end if;
    if op='expire' and ord.receipt is null and ord.expired is null then
      update box_orders set expired=now() where id=ord.id returning * into ord;
    elsif op='settle' and ord.receipt is null then
      if ord.expired is not null or ord.reference is distinct from action->>'reference'
        or coalesce(action->>'signature','') !~ '^[1-9A-HJ-NP-Za-km-z]{64,88}$' then raise exception 'Invalid receipt';end if;
      select array_agg(i order by i) into options from generate_series(ord.tier*3-2,ord.tier*3) i
        where not exists(select 1 from box_orders where buyer=who and item=i);
      n=cardinality(options);
      if n is null or n=0 then raise exception 'Collection complete';end if;
      -- Uniform without replacement over only this buyer's remaining items.
      loop
        b=get_byte(extensions.gen_random_bytes(1),0);
        exit when b < 256 - (256 % n);
      end loop;
      update box_orders set receipt=action->>'signature',granted=now(),item=options[1+b%n]
        where id=ord.id returning * into ord;
    elsif op not in ('check','expire','settle') or op is null then raise exception 'Invalid choice';end if;
  end if;
  return jsonb_build_object('order',ord.id,'payer',ord.payer,'payee',ord.payee,'tier',ord.tier,
    'lamports',ord.lamports,'reference',ord.reference,'blockhash',ord.blockhash,'height',ord.last_height,
    'item',ord.item,'signature',ord.receipt,'expired',ord.expired is not null);
end $$;

-- A minority pick must have faced a strict majority in a settled round.
create function oracle.crowd_stats(who bigint) returns jsonb
language sql stable security invoker set search_path=oracle,pg_temp as $$
 with mine as (select ref,side,result from pick_log where player=who and result in ('win','miss')),
 against as (
  select m.ref,m.result,count(*) total,count(*) filter(where p.side<>m.side) opposite
  from mine m join pick_log p on m.ref=p.ref group by m.ref,m.result
 )
 select jsonb_build_object('played',count(*),'wins',count(*) filter(where result='win'),
   'best',coalesce(max(round(100.0*opposite/total)) filter(where result='win'),0))
 from against where total>=3 and 2*opposite>total
$$;

-- Return final splits to spectators only after the lock. Ends identify the exact settled round.
create function oracle.live_finals(who bigint) returns jsonb
language sql stable security invoker set search_path=oracle,pg_temp set timezone='UTC' as $$
 with eligible as (
  select mode,starts,ends,closing from matches where locks<=now() and ends>now()-interval '70 minutes'
  union all select 'daily',d::timestamptz,(d+1)::timestamptz,closing from days
    where d::timestamptz+interval '18 hours'<=now() and (d+1)::timestamptz>now()-interval '70 minutes'
 ), groups as (
  select r.mode,r.starts,c.event,count(*) total,count(*) filter(where side='yes') y
  from eligible r join calls c using(mode,starts) group by r.mode,r.starts,c.event
 )
 select coalesce(jsonb_object_agg(r.mode||':'||ms(r.starts),
  jsonb_build_object('close',r.closing,'end',ms(r.ends),'split',
    coalesce((select jsonb_object_agg(g.event,jsonb_build_object('yes',g.y,'total',g.total))
    from groups g where (g.mode,g.starts)=(r.mode,r.starts)),'{}'))),'{}') from eligible r
$$;

create function public.oracle_live_v1(visitor_hash text, action jsonb) returns jsonb
language plpgsql security invoker set search_path=oracle,pg_temp set timezone='UTC' as $$
declare
  base jsonb; who bigint; focus_id bigint; extra jsonb; shop jsonb;
begin
  base=public.oracle_arena_v2(visitor_hash,action);
  if not (base ? 'arena') or action->>'season' is distinct from 'zero' then return base;end if;
  select id into who from players where proof=visitor_hash;
  if coalesce(action->>'focus','') ~ '^[1-9][0-9]{0,13}$' then focus_id=(action->>'focus')::bigint;end if;
  select jsonb_build_object('enabled',s.enabled,'payee',s.payee,'cluster','mainnet-beta',
    'worn',coalesce((select item from orbi_styles where buyer=who),0),
    'guest',coalesce((select item from orbi_styles where buyer=focus_id),0),
    'items',coalesce((select jsonb_agg(item order by item) from box_orders where buyer=who and item is not null),'[]'),
    'pending',(select jsonb_build_object('order',id,'tier',tier) from box_orders where buyer=who and expired is null and receipt is null),
    'receipts',case when action->>'panel'='boxes' then
       (select coalesce(jsonb_agg(jsonb_build_object('item',item,'signature',receipt,'time',ms(granted)) order by granted desc),'[]')
       from box_orders where buyer=who and receipt is not null) end)
    into shop from box_settings s;
  extra=jsonb_build_object('shop',shop,'finals',live_finals(who));
  if action->>'panel' in ('me','player','picks','live','evolution') then
    extra=extra||jsonb_build_object('crowd',crowd_stats(case when action->>'panel'='player' then focus_id else who end));
  end if;
  return jsonb_set(base,'{arena}',(base->'arena')||extra);
end $$;
revoke all on function public.oracle_boxes_v1(text,jsonb),public.oracle_live_v1(text,jsonb),
  oracle.live_finals(bigint),oracle.crowd_stats(bigint) from public,anon,authenticated;
grant execute on function public.oracle_boxes_v1(text,jsonb),public.oracle_live_v1(text,jsonb),
  oracle.live_finals(bigint),oracle.crowd_stats(bigint) to service_role;
notify pgrst, 'reload schema';
