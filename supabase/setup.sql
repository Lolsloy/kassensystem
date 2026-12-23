-- Kassensystem: einmal im SQL-Editor von Supabase ausführen (mehrfach ausführen schadet nicht).
--
-- Zugang läuft nur über den Stand-Code. Die Tabellen selbst sind für alle gesperrt;
-- lesen und schreiben geht ausschließlich über die Funktionen unten, die den Code prüfen.
-- Geprüft wird über den Hash. Der Code selbst liegt lesbar in kasse_stands.code, damit der Betreiber
-- ihn jemandem noch mal schicken kann: Supabase → Table Editor → kasse_codes.

create table if not exists public.kasse_stands (
  id uuid primary key,
  code_hash text not null unique,
  rev bigint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.kasse_rows (
  stand_id uuid not null references public.kasse_stands(id) on delete cascade,
  id uuid not null,
  kind text not null check (kind in ('settings','category','item','move','sale','person','debt','expense')),
  data jsonb not null check (length(data::text) < 400000),
  deleted boolean not null default false,
  rev bigint not null,
  updated_at timestamptz not null default now(),
  primary key (stand_id, id)
);
alter table public.kasse_stands add column if not exists code text;
create index if not exists kasse_rows_rev on public.kasse_rows (stand_id, rev);

alter table public.kasse_stands enable row level security;
alter table public.kasse_rows enable row level security;
revoke all on public.kasse_stands, public.kasse_rows from anon, authenticated;

create or replace function public.kasse_hash(p_code text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'utf8')), 'hex')
$$;

create or replace function public.kasse_create(p_id uuid, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if length(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) < 10 then
    raise exception 'code_too_short';
  end if;
  insert into public.kasse_stands (id, code_hash, code) values (p_id, public.kasse_hash(p_code), p_code) on conflict (id) do nothing;
  if not exists (select 1 from public.kasse_stands where id = p_id and code_hash = public.kasse_hash(p_code)) then
    raise exception 'bad_code';
  end if;
  perform public.kasse_hq_attach(p_id, p_code);
end $$;

create or replace function public.kasse_pull(p_code text, p_since bigint default 0) returns jsonb
language plpgsql security definer volatile set search_path = '' as $$
declare v_stand uuid; v_rows jsonb; v_n int;
begin
  select id into v_stand from public.kasse_stands where code_hash = public.kasse_hash(p_code);
  if v_stand is null then raise exception 'bad_code'; end if;
  -- Stände von früher: der Code wird beim nächsten Abgleich nachgetragen.
  update public.kasse_stands set code = p_code where id = v_stand and code is null;
  if found then perform public.kasse_hq_attach(v_stand, p_code); end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.rev), '[]'), count(*) into v_rows, v_n from (
    select id, kind, data, deleted, rev from public.kasse_rows
    where stand_id = v_stand and rev > p_since order by rev limit 400
  ) r;
  return jsonb_build_object('stand', v_stand, 'rows', v_rows, 'more', v_n = 400);
end $$;

-- Der Zähler rev wird pro Stand unter Sperre vergeben: so verpasst kein Gerät eine Änderung.
create or replace function public.kasse_push(p_code text, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_stand uuid; v_rev bigint; v_n int;
begin
  select id, rev into v_stand, v_rev from public.kasse_stands where code_hash = public.kasse_hash(p_code) for update;
  if v_stand is null then raise exception 'bad_code'; end if;
  v_n := jsonb_array_length(p_rows);
  if v_n > 200 then raise exception 'too_many_rows'; end if;
  insert into public.kasse_rows as k (stand_id, id, kind, data, deleted, rev)
  select v_stand, (e.r->>'id')::uuid, e.r->>'kind', e.r->'data', coalesce((e.r->>'deleted')::boolean, false), v_rev + e.n
  from jsonb_array_elements(p_rows) with ordinality as e(r, n)
  on conflict (stand_id, id) do update
    set kind = excluded.kind, data = excluded.data, deleted = excluded.deleted, rev = excluded.rev, updated_at = now();
  update public.kasse_stands set rev = v_rev + v_n where id = v_stand;
end $$;

-- Zentrale: ein Admin-Key für alle Stände. Neue Stände kommen von selbst hinein.
-- Eine Zentrale lässt sich nur hier im SQL-Editor anlegen, nicht über die Webseite:
--   select public.kasse_hq_create('HIER-15-ZEICHEN-AUSDENKEN');
-- Key vergessen? Table Editor → kasse_hq → Spalte code.
-- Ein Stand gehört zu höchstens einer Zentrale; dann kann nur sie seinen Code ändern.
-- Der Stand-Code steht hier lesbar, damit der Admin ihn jederzeit nachschauen kann.
create table if not exists public.kasse_hq (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.kasse_hq_stands (
  stand_id uuid primary key references public.kasse_stands(id) on delete cascade,
  hq_id uuid not null references public.kasse_hq(id) on delete cascade,
  code text not null,
  added_at timestamptz not null default now()
);
alter table public.kasse_hq add column if not exists code text;
create index if not exists kasse_hq_stands_hq on public.kasse_hq_stands (hq_id);
alter table public.kasse_hq enable row level security;
alter table public.kasse_hq_stands enable row level security;
revoke all on public.kasse_hq, public.kasse_hq_stands from anon, authenticated;

create or replace function public.kasse_hq_id(p_code text) returns uuid
language plpgsql security definer stable set search_path = '' as $$
declare v uuid;
begin
  select id into v from public.kasse_hq where code_hash = public.kasse_hash(p_code);
  if v is null then raise exception 'bad_hq'; end if;
  return v;
end $$;

create or replace function public.kasse_hq_create(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if length(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) < 15 then raise exception 'code_too_short'; end if;
  insert into public.kasse_hq (code_hash, code) values (public.kasse_hash(p_code), p_code);
end $$;

create or replace function public.kasse_hq_list(p_code text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare v uuid := public.kasse_hq_id(p_code);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('stand', stand_id, 'code', code) order by added_at), '[]')
    from public.kasse_hq_stands where hq_id = v);
end $$;

create or replace function public.kasse_hq_add(p_code text, p_stand_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.kasse_hq_id(p_code); v_stand uuid;
begin
  select id into v_stand from public.kasse_stands where code_hash = public.kasse_hash(p_stand_code) for update;
  if v_stand is null then raise exception 'bad_code'; end if;
  insert into public.kasse_hq_stands (stand_id, hq_id, code) values (v_stand, v, p_stand_code) on conflict (stand_id) do nothing;
  if not exists (select 1 from public.kasse_hq_stands where stand_id = v_stand and hq_id = v) then raise exception 'has_hq'; end if;
  return v_stand;
end $$;

create or replace function public.kasse_hq_pull(p_code text, p_stand uuid, p_since bigint default 0) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare v uuid := public.kasse_hq_id(p_code); v_rows jsonb; v_n int;
begin
  if not exists (select 1 from public.kasse_hq_stands where hq_id = v and stand_id = p_stand) then raise exception 'not_yours'; end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.rev), '[]'), count(*) into v_rows, v_n from (
    select id, kind, data, deleted, rev from public.kasse_rows
    where stand_id = p_stand and rev > p_since order by rev limit 400
  ) r;
  return jsonb_build_object('stand', p_stand, 'rows', v_rows, 'more', v_n = 400);
end $$;

create or replace function public.kasse_hq_new_code(p_code text, p_stand uuid, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.kasse_hq_id(p_code);
begin
  if length(regexp_replace(coalesce(p_new, ''), '[^A-Za-z0-9]', '', 'g')) < 10 then raise exception 'code_too_short'; end if;
  update public.kasse_hq_stands set code = p_new where hq_id = v and stand_id = p_stand;
  if not found then raise exception 'not_yours'; end if;
  update public.kasse_stands set code_hash = public.kasse_hash(p_new), code = p_new where id = p_stand;
end $$;

create or replace function public.kasse_hq_remove(p_code text, p_stand uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.kasse_hq_id(p_code);
begin
  delete from public.kasse_hq_stands where hq_id = v and stand_id = p_stand;
end $$;

create or replace function public.kasse_hq_change_code(p_old text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.kasse_hq_id(p_old);
begin
  if length(regexp_replace(coalesce(p_new, ''), '[^A-Za-z0-9]', '', 'g')) < 15 then raise exception 'code_too_short'; end if;
  update public.kasse_hq set code_hash = public.kasse_hash(p_new), code = p_new where id = v;
end $$;

create or replace function public.kasse_change_code(p_old text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_stand uuid;
begin
  if length(regexp_replace(coalesce(p_new, ''), '[^A-Za-z0-9]', '', 'g')) < 10 then raise exception 'code_too_short'; end if;
  select id into v_stand from public.kasse_stands where code_hash = public.kasse_hash(p_old) for update;
  if v_stand is null then raise exception 'bad_code'; end if;
  if exists (select 1 from public.kasse_hq_stands where stand_id = v_stand) then raise exception 'has_hq'; end if;
  update public.kasse_stands set code_hash = public.kasse_hash(p_new), code = p_new where id = v_stand;
end $$;

revoke execute on function public.kasse_hq_id(text), public.kasse_hq_create(text), public.kasse_hq_list(text), public.kasse_hq_add(text, text),
  public.kasse_hq_pull(text, uuid, bigint), public.kasse_hq_new_code(text, uuid, text), public.kasse_hq_remove(text, uuid),
  public.kasse_hq_change_code(text, text) from public, anon, authenticated;
grant execute on function public.kasse_hq_list(text), public.kasse_hq_add(text, text),
  public.kasse_hq_pull(text, uuid, bigint), public.kasse_hq_new_code(text, uuid, text), public.kasse_hq_remove(text, uuid),
  public.kasse_hq_change_code(text, text) to anon, authenticated;

revoke execute on function public.kasse_hash(text), public.kasse_create(uuid, text), public.kasse_pull(text, bigint),
  public.kasse_push(text, jsonb), public.kasse_change_code(text, text) from public, anon, authenticated;
grant execute on function public.kasse_create(uuid, text), public.kasse_pull(text, bigint),
  public.kasse_push(text, jsonb), public.kasse_change_code(text, text) to anon, authenticated;

-- Nur für den Betreiber: alle Stände mit Code und Name.
create or replace view public.kasse_codes with (security_invoker = true) as
  select s.code, r.data->>'name' as name, s.created_at, s.id
  from public.kasse_stands s left join public.kasse_rows r on r.stand_id = s.id and r.id = s.id
  order by s.created_at desc;
revoke all on public.kasse_codes from public, anon, authenticated;

-- Jeder Stand kommt automatisch in die (älteste) Zentrale.
create or replace function public.kasse_hq_attach(p_stand uuid, p_code text) returns void
language sql security definer set search_path = '' as $$
  insert into public.kasse_hq_stands (stand_id, hq_id, code)
  select p_stand, id, p_code from public.kasse_hq order by created_at limit 1
  on conflict (stand_id) do nothing
$$;
revoke execute on function public.kasse_hq_attach(uuid, text) from public, anon, authenticated;

-- Admin löscht einen Stand endgültig, samt Verkäufen, Artikeln und Konten.
create or replace function public.kasse_hq_delete_stand(p_code text, p_stand uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.kasse_hq_id(p_code);
begin
  if not exists (select 1 from public.kasse_hq_stands where hq_id = v and stand_id = p_stand) then raise exception 'not_yours'; end if;
  delete from public.kasse_stands where id = p_stand;
end $$;
revoke execute on function public.kasse_hq_delete_stand(text, uuid) from public, anon, authenticated;
grant execute on function public.kasse_hq_delete_stand(text, uuid) to anon, authenticated;

-- Icon zeichnen: zählt mit, damit niemand das kostenlose Kontingent leer macht.
-- Nur die Edge Function kasse-icon darf das aufrufen, der Browser nicht.
create table if not exists public.kasse_icon_uses (
  stand_id uuid not null references public.kasse_stands (id) on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (stand_id, day)
);
alter table public.kasse_icon_uses enable row level security;
revoke all on public.kasse_icon_uses from public, anon, authenticated;
create or replace function public.kasse_icon_use(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid; d date := (now() at time zone 'utc')::date;
begin
  select id into v from public.kasse_stands where code_hash = public.kasse_hash(p_code);
  if v is null then raise exception 'bad_code'; end if;
  perform pg_advisory_xact_lock(727401);
  if coalesce((select n from public.kasse_icon_uses where stand_id = v and day = d), 0) >= 120 then raise exception 'limit_stand'; end if;
  if (select coalesce(sum(n), 0) from public.kasse_icon_uses where day = d) >= 250 then raise exception 'limit_all'; end if;
  insert into public.kasse_icon_uses as u (stand_id, day, n) values (v, d, 1) on conflict (stand_id, day) do update set n = u.n + 1;
end $$;
revoke execute on function public.kasse_icon_use(text) from public, anon, authenticated;
grant execute on function public.kasse_icon_use(text) to service_role;
