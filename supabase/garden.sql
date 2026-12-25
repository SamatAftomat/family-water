-- Применять вручную после резервной копии и сверки схемы. Существующие записи времени без зоны считаем UTC.
begin;
alter table users
  add column if not exists is_banned boolean default false,
  add column if not exists keyboard_visible boolean not null default true,
  add column if not exists zone text not null default 'Europe/Moscow',
  add column if not exists share_progress boolean not null default false,
  add column if not exists reminders boolean not null default false,
  add column if not exists reminder_times text[] not null default array['10:00','15:00'],
  add column if not exists quiet_start text not null default '21:00',
  add column if not exists quiet_end text not null default '08:00',
  add column if not exists muted_day date,
  add column if not exists last_notified_at timestamptz,
  add column if not exists reminder_claim timestamptz,
  add column if not exists returned_prompt boolean not null default false,
  add column if not exists support_at timestamptz,
  add column if not exists streak_reset date;

-- В рабочей базе эти таблицы уже могут существовать.
create table if not exists families (
  id bigserial primary key, name text not null, owner_id bigint references users(id),
  created_at timestamptz default now()
);
create table if not exists family_members (
  family_id bigint references families(id) on delete cascade, user_id bigint references users(id),
  role text default 'member', status text default 'pending', primary key(family_id,user_id)
);
create table if not exists water_requests (
  user_id bigint references users(id) on delete cascade, request_key text not null,
  log_id bigint not null, primary key(user_id,request_key)
);
alter table water_logs add column if not exists local_day date, add column if not exists day_goal integer;
set local time zone 'UTC';
-- Сохраняем исторические московские дни. Если прежняя цель неизвестна, используем цель профиля.
update water_logs l set local_day=(l.logged_at::timestamptz at time zone 'Europe/Moscow')::date,
  day_goal=case when u.water_goal_ml>0 then u.water_goal_ml else 2100 end
from users u where u.id=l.user_id and l.local_day is null;
create index if not exists water_request_log_idx on water_requests(user_id,log_id);
create index if not exists water_local_idx on water_logs(user_id,local_day);

create or replace function water_state(p_user_id bigint, p_day date default null)
returns jsonb language plpgsql stable set search_path=public,pg_temp set timezone='UTC' as $$
declare
  u users%rowtype;
  today date;
  chosen date;
  result jsonb;
begin
  select * into strict u from users where id=p_user_id and is_banned is not true;
  today := (now() at time zone u.zone)::date;
  chosen := coalesce(p_day,today);
  with days as (
    select local_day as d, sum(amount_ml) as total, min(day_goal) as goal
    from water_logs where user_id=p_user_id group by local_day
  ), successes as (
    select d, d + row_number() over(order by d desc)::int as grp
    from days where total>=goal and d<=today and (u.streak_reset is null or d>u.streak_reset)
  ), week as (
    select today-i as d, coalesce(total,0) as total, goal
    from generate_series(0,6) i left join days on d=today-i
  )
  select jsonb_build_object(
    'today',today,'day',chosen,
    'goal',coalesce((select goal from days where d=today),case when u.water_goal_ml>0 then u.water_goal_ml else 2100 end),
    'total',coalesce((select total from days where d=today),0),
    'points',(select count(*) + count(*) filter(where total>=goal) from days),
    'last_day',(select max(d) from days),
    'last_goal',(select max(d) from successes),
    'streak',(select count(*) from successes where grp=(select max(grp) from successes) and grp>=today),
    'week',(select jsonb_agg(jsonb_build_object('day',d,'total',total,'goal',goal) order by d) from week),
    'logs',coalesce((select jsonb_agg(jsonb_build_object('id',id::text,'amount',amount_ml,
      'request',(select substr(request_key,5) from water_requests r where r.user_id=p_user_id and r.log_id=water_logs.id and request_key like 'app:%'),
      'time',to_char(logged_at::timestamptz at time zone u.zone,'HH24:MI')) order by logged_at desc,id desc)
      from water_logs where user_id=p_user_id and local_day=chosen),'[]'::jsonb)
  ) into result;
  return result;
end $$;

create or replace function sync_water(p_user_id bigint)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare s jsonb;
begin
  s:=water_state(p_user_id);
  update users set streak_days=(s->>'streak')::int, goal_reached_date=(s->>'last_goal')::date,
    last_water_date=(s->>'last_day')::date where id=p_user_id;
  return s;
end $$;

-- Новый вариант с обязательным ключом. Строка профиля сериализует параллельные операции.
create or replace function record_water_log(p_user_id bigint,p_amount_ml int,p_request text)
returns jsonb language plpgsql set search_path=public,pg_temp set timezone='UTC' as $$
declare
  before_state jsonb;
  after_state jsonb;
  lid bigint;
begin
  if p_amount_ml is null or p_amount_ml not between 1 and 2000 or nullif(p_request,'') is null then
    raise exception 'Недопустимая запись';
  end if;
  perform 1 from users where id=p_user_id and is_banned is not true for update;
  if not found then raise exception 'Нет доступа'; end if;
  before_state:=water_state(p_user_id);
  select log_id into lid from water_requests where user_id=p_user_id and request_key=p_request;
  if found then return before_state || jsonb_build_object('duplicate',true,'log_id',lid::text); end if;
  insert into water_logs(user_id,amount_ml,local_day,day_goal)
    values(p_user_id,p_amount_ml,(before_state->>'today')::date,(before_state->>'goal')::int)
    returning id into lid;
  insert into water_requests values(p_user_id,p_request,lid);
  update users set returned_prompt=false where id=p_user_id;
  after_state:=sync_water(p_user_id);
  return after_state || jsonb_build_object('log_id',lid::text,'grew',
    (after_state->>'points')::int > (before_state->>'points')::int);
end $$;

create or replace function undo_water(p_user_id bigint,p_log bigint)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare removed boolean;
begin
  perform 1 from users where id=p_user_id and is_banned is not true for update;
  if not found then raise exception 'Нет доступа'; end if;
  delete from water_logs where user_id=p_user_id and id=p_log;
  removed:=found;
  return sync_water(p_user_id) || jsonb_build_object('removed',removed);
end $$;

create or replace function create_water_family(p_owner bigint,p_name text)
returns void language plpgsql set search_path=public,pg_temp as $$
declare fid families.id%type;
begin
  insert into families(owner_id,name) values(p_owner,p_name) returning id into fid;
  insert into family_members(family_id,user_id,role,status) values(fid,p_owner,'owner','accepted');
end $$;

create or replace function delete_water_family(p_family text)
returns void language plpgsql set search_path=public,pg_temp as $$
begin
  delete from family_members where family_id::text=p_family;
  delete from families where id::text=p_family;
end $$;

-- Все клиентские обращения перенесены в проверенные серверные обработчики.
do $$
declare t text; f regprocedure;
begin
  foreach t in array array['users','water_logs','water_requests','families','family_members','family_links',
    'inventory','settings','user_achievements','user_quests_claims'] loop
    if to_regclass('public.'||t) is not null then
      execute format('revoke all on public.%I from public, anon, authenticated',t);
      execute format('grant select,insert,update,delete on public.%I to service_role',t);
    end if;
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where pronamespace='public'::regnamespace
    and proname in ('record_water_log','water_state','sync_water','undo_water','upsert_user','recalculate_all_streaks','create_water_family','delete_water_family')
  loop
    execute format('revoke execute on function %s from public,anon,authenticated',f);
    if f::text='record_water_log(bigint,integer)' then
      execute format('revoke execute on function %s from service_role',f);
    else
      execute format('grant execute on function %s to service_role',f);
    end if;
  end loop;
end $$;
notify pgrst,'reload schema';
commit;
