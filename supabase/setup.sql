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
  kind text not null,
  data jsonb not null check (length(data::text) < 400000),
  deleted boolean not null default false,
  rev bigint not null,
  updated_at timestamptz not null default now(),
  primary key (stand_id, id)
);
alter table public.kasse_stands add column if not exists code text;
alter table public.kasse_rows drop constraint if exists kasse_rows_kind_check;
alter table public.kasse_rows add constraint kasse_rows_kind_check check (kind in ('settings','category','item','move','sale','person','debt','expense','offer','want','order'));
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

-- Bestellungen: Kunden bestellen über den Link #bestellen/<Stand>, ohne Stand-Code.
-- Sie melden sich nur mit Vor- und Nachnamen an. Preis und Vorrat prüft immer die Datenbank, nie das Handy des Kunden.
-- Eine Bestellung bucht sofort einen Verkauf „auf Konto“; abgelehnt oder abgesagt wird er storniert.
-- Von außen sichtbar sind nur Name, Preis und Bild der Artikel, dazu das eigene Konto mit Verlauf. Nie Einkaufspreise, Verkäufernamen oder andere Personen.
create or replace function public.kasse_fold(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(normalize(replace(lower(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g')), 'ß', 'ss'), NFD), '[\u0300-\u036f]', '', 'g')
$$;

create or replace function public.kasse_put(p_stand uuid, p_id uuid, p_kind text, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rev bigint;
begin
  update public.kasse_stands set rev = rev + 1 where id = p_stand returning rev into v_rev;
  insert into public.kasse_rows as k (stand_id, id, kind, data, rev) values (p_stand, p_id, p_kind, p_data, v_rev)
  on conflict (stand_id, id) do update set data = excluded.data, rev = excluded.rev, updated_at = now();
end $$;

create or replace function public.kasse_shop_settings(p_stand uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare v jsonb;
begin
  select data into v from public.kasse_rows where stand_id = p_stand and id = p_stand and kind = 'settings' and not deleted;
  if v is null then raise exception 'no_shop'; end if;
  return v;
end $$;

-- Alle Konten mit demselben Namen gelten als eines, genau wie in der Kasse.
create or replace function public.kasse_shop_ids(p_stand uuid, p_name text) returns text[]
language sql security definer stable set search_path = '' as $$
  select coalesce(array_agg(id::text order by id), '{}') from public.kasse_rows
  where stand_id = p_stand and kind = 'person' and not deleted and public.kasse_fold(data->>'name') = public.kasse_fold(p_name)
$$;

-- 4-stelliger Code je Kunde. Liegt extra und nie in kasse_rows, damit ihn auch Verkäufer und Admin nicht sehen.
-- token ist die Anmeldung am Handy des Kunden. Wird der Code zurückgesetzt, gilt sie nicht mehr.
create table if not exists public.kasse_pins (
  stand_id uuid not null references public.kasse_stands (id) on delete cascade,
  person_id uuid not null,
  hash text not null,
  token uuid not null unique default gen_random_uuid(),
  fails int not null default 0,
  locked_until timestamptz,
  primary key (stand_id, person_id)
);
alter table public.kasse_pins enable row level security;
revoke all on public.kasse_pins from public, anon, authenticated;

create or replace function public.kasse_pin_hash(p_person uuid, p_pin text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p_person::text || ':' || p_pin, 'utf8')), 'hex') $$;

-- p_person ist hier immer der token aus kasse_shop_login, nie die Nummer des Kontos.
create or replace function public.kasse_shop_who(p_stand uuid, p_person uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare v_name text; v_id uuid;
begin
  select r.data->>'name', r.id into v_name, v_id from public.kasse_pins k join public.kasse_rows r on r.stand_id = k.stand_id and r.id = k.person_id and r.kind = 'person' and not r.deleted
    where k.stand_id = p_stand and k.token = p_person;
  if v_name is null then raise exception 'no_person'; end if;
  return jsonb_build_object('name', v_name, 'id', v_id, 'ids', to_jsonb(public.kasse_shop_ids(p_stand, v_name)));
end $$;

-- Verkäufer oder Admin löscht den Code eines Kunden, der ihn vergessen hat. Sagt, ob es einen gab.
create or replace function public.kasse_pin_reset(p_code text, p_person uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_stand uuid; v_name text;
begin
  select id into v_stand from public.kasse_stands where code_hash = public.kasse_hash(p_code);
  if v_stand is null then raise exception 'bad_code'; end if;
  select data->>'name' into v_name from public.kasse_rows where stand_id = v_stand and id = p_person and kind = 'person' and not deleted;
  delete from public.kasse_pins where stand_id = v_stand and (person_id = p_person or person_id::text = any (public.kasse_shop_ids(v_stand, v_name)));
  return found;
end $$;

-- Vorrat je Artikel. Nur für Artikel, bei denen je etwas eingetragen wurde.
create or replace function public.kasse_shop_stock(p_stand uuid) returns table (item text, qty numeric)
language sql security definer stable set search_path = '' as $$
  with m as (
    select data->>'itemId' as i, sum((data->>'qty')::numeric) as n from public.kasse_rows where stand_id = p_stand and kind = 'move' and not deleted group by 1
  ), s as (
    select l->>'itemId' as i, sum((l->>'qty')::numeric) as n from public.kasse_rows r cross join lateral jsonb_array_elements(r.data->'lines') l
    where r.stand_id = p_stand and r.kind = 'sale' and not r.deleted and r.data->>'void' is distinct from 'true' group by 1
  ) select m.i, m.n - coalesce(s.n, 0) from m left join s on s.i = m.i
$$;

-- Günstigster Preis, der gerade gilt. Dieselben Regeln wie in src/lib/offers.ts.
create or replace function public.kasse_shop_price(p_stand uuid, p_item uuid, p_data jsonb, p_now timestamptz default now()) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare o jsonb; v_t timestamp := p_now at time zone 'Europe/Berlin'; d date; a timestamp; b timestamp; v_full numeric := (p_data->>'price')::numeric; v_best numeric := v_full; v_name text; p numeric;
begin
  for o in select data from public.kasse_rows where stand_id = p_stand and kind = 'offer' and not deleted and data->>'off' is distinct from 'true' order by id loop
    continue when not (o->>'scope' = 'all' or coalesce(o->'ids', '[]') ? (case when o->>'scope' = 'cat' then coalesce(p_data->>'categoryId', '') else p_item::text end));
    foreach d in array array[v_t::date, v_t::date - 1] loop
      continue when d < (o->>'from')::date or d > (o->>'until')::date;
      if coalesce(o->>'start', '') = '' or coalesce(o->>'end', '') = '' then a := d; b := d + 1;
      else a := d + (o->>'start')::time; b := d + (o->>'end')::time; if b <= a then b := b + interval '1 day'; end if; end if;
      continue when v_t < a or v_t >= b;
      p := least(v_full, case when o->>'kind' = 'percent' then round(v_full * (100 - (o->>'value')::numeric) / 100) else (o->>'value')::numeric end);
      if p < v_best then v_best := p; v_name := o->>'name'; end if;
    end loop;
  end loop;
  return jsonb_build_object('price', v_best, 'offer', v_name);
end $$;

create or replace function public.kasse_shop(p_stand uuid, p_tag text default '') returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare s jsonb := public.kasse_shop_settings(p_stand); v jsonb; v_tag text;
begin
  v := jsonb_build_object('name', s->>'name', 'currency', coalesce(s->>'currency', 'EUR'), 'open', coalesce((s->>'orders')::boolean, false),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', data->'name', 'color', data->'color', 'sort', data->'sort', 'icon', data->'icon', 'image', data->'image', 'cut', data->'cut') order by (data->>'sort')::numeric, id), '[]')
      from public.kasse_rows where stand_id = p_stand and kind = 'category' and not deleted),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.data->'name', 'categoryId', r.data->'categoryId', 'full', r.data->'price', 'icon', r.data->'icon', 'image', r.data->'image', 'cut', r.data->'cut',
          -- nur „fast leer“ verraten, nicht den ganzen Bestand
          'left', case when (r.data->>'track')::boolean and k.qty <= 5 then greatest(0, floor(k.qty)) end) || public.kasse_shop_price(p_stand, r.id, r.data) order by r.data->>'name', r.id), '[]')
      from public.kasse_rows r left join public.kasse_shop_stock(p_stand) k on k.item = r.id::text where r.stand_id = p_stand and r.kind = 'item' and not r.deleted
        and r.data->>'categoryId' is distinct from 'zutaten' -- Zutaten gehen Kunden nichts an
        and r.data->>'hidden' is distinct from 'true')); -- vom Verkäufer ausgeblendet
  v_tag := md5(v::text);
  return case when v_tag = p_tag then jsonb_build_object('tag', v_tag) else v || jsonb_build_object('tag', v_tag) end;
end $$;

-- Ohne p_pin: sagt nur, wie es weitergeht (new = neuer Name, set = Konto ohne Code, pin = Code eingeben).
-- Mit p_pin: anmelden, beim ersten Mal Code festlegen. Groß/klein, Umlaute und Leerzeichen im Namen sind egal.
-- Falscher Code ist kein Fehler (raise), sonst würde der Zähler mit zurückgerollt.
drop function if exists public.kasse_shop_login(uuid, text, text, boolean);
create or replace function public.kasse_shop_login(p_stand uuid, p_first text, p_last text, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s jsonb := public.kasse_shop_settings(p_stand); v_name text; v_ids text[]; v_id uuid; k public.kasse_pins; v_token uuid;
begin
  p_first := btrim(regexp_replace(coalesce(p_first, ''), '\s+', ' ', 'g')); p_last := btrim(regexp_replace(coalesce(p_last, ''), '\s+', ' ', 'g'));
  if length(p_first) < 2 or length(p_last) < 2 or length(p_first) > 30 or length(p_last) > 30 or (p_first || p_last) ~ '[<>0-9]' then raise exception 'bad_name'; end if;
  if p_pin is not null and p_pin !~ '^[0-9]{4}$' then raise exception 'bad_pin'; end if;
  v_name := p_first || ' ' || p_last;
  perform 1 from public.kasse_stands where id = p_stand for update;
  v_ids := public.kasse_shop_ids(p_stand, v_name);
  if cardinality(v_ids) = 0 then
    if not coalesce((s->>'orders')::boolean, false) then raise exception 'shop_closed'; end if;
    if p_pin is null then return jsonb_build_object('next', 'new'); end if;
    if (select count(*) from public.kasse_rows where stand_id = p_stand and kind = 'person' and (data->>'web')::numeric > extract(epoch from now()) * 1000 - 86400000) >= 150 then raise exception 'too_busy'; end if;
    v_id := gen_random_uuid();
    perform public.kasse_put(p_stand, v_id, 'person', jsonb_build_object('name', v_name, 'web', floor(extract(epoch from now()) * 1000)));
  else
    select * into k from public.kasse_pins where stand_id = p_stand and person_id::text = any (v_ids) order by person_id limit 1;
    if found then
      if k.locked_until > now() then return jsonb_build_object('next', 'locked', 'minutes', ceil(extract(epoch from k.locked_until - now()) / 60)); end if;
      if p_pin is null then return jsonb_build_object('next', 'pin'); end if;
      if k.hash = public.kasse_pin_hash(k.person_id, p_pin) then
        update public.kasse_pins set fails = 0, locked_until = null where stand_id = p_stand and person_id = k.person_id;
        return jsonb_build_object('id', k.token);
      end if;
      -- nach je 5 falschen: 10 Minuten Pause, dann 20, 40 ... höchstens ein Tag
      k.fails := k.fails + 1;
      if k.fails % 5 = 0 then k.locked_until := now() + least(interval '1 day', interval '10 minutes' * power(2, least(k.fails / 5 - 1, 10))); end if;
      update public.kasse_pins set fails = k.fails, locked_until = k.locked_until where stand_id = p_stand and person_id = k.person_id;
      if k.fails % 5 = 0 then return jsonb_build_object('next', 'locked', 'minutes', ceil(extract(epoch from k.locked_until - now()) / 60)); end if;
      return jsonb_build_object('next', 'wrong', 'left', 5 - k.fails % 5);
    end if;
    if p_pin is null then return jsonb_build_object('next', 'set'); end if;
    v_id := v_ids[1];
  end if;
  insert into public.kasse_pins (stand_id, person_id, hash) values (p_stand, v_id, public.kasse_pin_hash(v_id, p_pin)) returning token into v_token;
  return jsonb_build_object('id', v_token);
end $$;

create or replace function public.kasse_shop_me(p_stand uuid, p_person uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare s jsonb := public.kasse_shop_settings(p_stand); w jsonb := public.kasse_shop_who(p_stand, p_person);
begin
  return jsonb_build_object('name', w->'name', 'open', coalesce((s->>'orders')::boolean, false),
    'balance', (select coalesce(sum(case r.kind when 'sale' then (r.data->>'total')::numeric else (r.data->>'amount')::numeric end), 0) from public.kasse_rows r where r.stand_id = p_stand and not r.deleted and w->'ids' ? (r.data->>'personId')
      and (r.kind = 'debt' or (r.kind = 'sale' and r.data->>'pay' = 'tab' and r.data->>'void' is distinct from 'true'))),
    -- ändert sich, sobald es im Verlauf etwas Neues gibt
    'rev', (select coalesce(max(r.rev), 0) from public.kasse_rows r where r.stand_id = p_stand and r.kind in ('order', 'sale', 'debt') and w->'ids' ? (r.data->>'personId')),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'no', o.data->'no', 'ts', o.data->'ts', 'total', o.data->'total', 'note', o.data->'note',
        'status', case when o.data->>'status' <> 'no' and exists (select 1 from public.kasse_rows v where v.stand_id = p_stand and v.id = (o.data->>'saleId')::uuid and v.data->>'void' = 'true') then 'cancel' else o.data->>'status' end,
        'lines', (select jsonb_agg(jsonb_build_object('name', l->'name', 'qty', l->'qty')) from jsonb_array_elements(o.data->'lines') l)) order by (o.data->>'ts')::numeric desc), '[]')
      from (select id, data from public.kasse_rows where stand_id = p_stand and kind = 'order' and not deleted and w->'ids' ? (data->>'personId')
        and (data->>'ts')::numeric > extract(epoch from now()) * 1000 - 86400000 order by (data->>'ts')::numeric desc limit 20) o));
end $$;

-- Verlauf eines Kunden: Bestellungen, Aufgeschriebenes und Zahlungen, die neuesten 300.
create or replace function public.kasse_shop_history(p_stand uuid, p_person uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare w jsonb := public.kasse_shop_who(p_stand, p_person);
begin
  -- Notizen des Verkäufers zu Buchungen, Einkaufspreise und Verkäufernamen bleiben draußen.
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'ts', e.data->'ts', 'type', e.kind, 'amount', case e.kind when 'debt' then (e.data->>'amount')::numeric when 'order' then case when e.state in ('no', 'cancel') then 0 else (e.data->>'total')::numeric end else (e.data->>'total')::numeric end)
      || case when e.kind = 'debt' then '{}'::jsonb else jsonb_build_object('total', e.data->'total', 'lines', (select jsonb_agg(jsonb_build_object('name', l->'name', 'qty', l->'qty')) from jsonb_array_elements(e.data->'lines') l)) end
      || case when e.kind = 'order' then jsonb_build_object('no', e.data->'no', 'note', e.data->'note', 'status', e.state, 'at', e.data->'at') else '{}'::jsonb end order by (e.data->>'ts')::numeric desc), '[]')
    from (select r.id, r.kind, r.data, case when r.kind = 'order' and r.data->>'status' <> 'no' and exists (select 1 from public.kasse_rows v where v.stand_id = p_stand and v.id = (r.data->>'saleId')::uuid and v.data->>'void' = 'true') then 'cancel' else r.data->>'status' end as state
      from public.kasse_rows r where r.stand_id = p_stand and not r.deleted and w->'ids' ? (r.data->>'personId')
        and (r.kind in ('order', 'debt') or (r.kind = 'sale' and r.data->>'pay' = 'tab' and r.data->>'void' is distinct from 'true'
          and not exists (select 1 from public.kasse_rows o where o.stand_id = p_stand and o.kind = 'order' and not o.deleted and o.data->>'saleId' = r.id::text)))
      order by (r.data->>'ts')::numeric desc limit 300) e);
end $$;

-- p_items: [{"id": Artikel, "qty": Anzahl}]. p_total ist die Summe, die der Kunde gesehen hat.
-- Dieselbe p_id zweimal geschickt (schlechtes Netz) bucht nur einmal.
create or replace function public.kasse_shop_order(p_stand uuid, p_person uuid, p_id uuid, p_items jsonb, p_note text, p_total int) returns void
language plpgsql security definer set search_path = '' as $$
declare s jsonb; w jsonb; x record; p jsonb; v_lines jsonb := '[]'; v_total numeric := 0; v_off numeric; v_sale uuid := gen_random_uuid(); v_no int; v_left numeric;
  v_now bigint := floor(extract(epoch from now()) * 1000); v_day bigint := floor(extract(epoch from (date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin')) * 1000);
begin
  perform 1 from public.kasse_stands where id = p_stand for update;
  s := public.kasse_shop_settings(p_stand); w := public.kasse_shop_who(p_stand, p_person);
  if exists (select 1 from public.kasse_rows where stand_id = p_stand and id = p_id) then
    if exists (select 1 from public.kasse_rows where stand_id = p_stand and id = p_id and kind = 'order' and data->>'personId' = w->>'id') then return; end if;
    raise exception 'bad_order';
  end if;
  if not coalesce((s->>'orders')::boolean, false) then raise exception 'shop_closed'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then raise exception 'bad_order'; end if;
  if (select count(*) from public.kasse_rows where stand_id = p_stand and kind = 'order' and not deleted and data->>'status' in ('new', 'making', 'ready') and w->'ids' ? (data->>'personId')) >= 5 then raise exception 'too_many_open'; end if;
  for x in select e.id, e.qty, r.data from (select (i->>'id')::uuid as id, sum((i->>'qty')::int) as qty, min((i->>'qty')::int) as low from jsonb_array_elements(p_items) i group by 1) e
      left join public.kasse_rows r on r.stand_id = p_stand and r.id = e.id and r.kind = 'item' and not r.deleted and r.data->>'categoryId' is distinct from 'zutaten' and r.data->>'hidden' is distinct from 'true' and e.low > 0 order by r.data->>'name', e.id loop
    if x.data is null or x.qty not between 1 and 50 then raise exception 'item_gone'; end if;
    if (x.data->>'track')::boolean then
      select k.qty into v_left from public.kasse_shop_stock(p_stand) k where k.item = x.id::text;
      if found and v_left < x.qty then raise exception 'sold_out'; end if;
    end if;
    p := public.kasse_shop_price(p_stand, x.id, x.data);
    v_off := ((x.data->>'price')::numeric - (p->>'price')::numeric) * x.qty; v_total := v_total + (p->>'price')::numeric * x.qty;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('itemId', x.id, 'name', x.data->'name', 'qty', x.qty, 'price', x.data->'price', 'cost', coalesce(x.data->'cost', '0'))
      || case when v_off > 0 then jsonb_build_object('off', v_off, 'offer', p->'offer') else '{}'::jsonb end);
  end loop;
  if v_total <> p_total then raise exception 'price_changed'; end if;
  select count(*) + 1 into v_no from public.kasse_rows where stand_id = p_stand and kind = 'order' and (data->>'ts')::numeric >= v_day;
  perform public.kasse_put(p_stand, v_sale, 'sale', jsonb_build_object('ts', v_now, 'lines', v_lines, 'total', v_total, 'pay', 'tab', 'personId', w->'id'));
  perform public.kasse_put(p_stand, p_id, 'order', jsonb_strip_nulls(jsonb_build_object('ts', v_now, 'no', v_no, 'personId', w->'id', 'name', w->'name', 'saleId', v_sale, 'lines', v_lines, 'total', v_total,
    'note', nullif(left(btrim(coalesce(p_note, '')), 200), ''), 'status', 'new')));
end $$;

-- Absagen geht nur, solange noch niemand angefangen hat.
create or replace function public.kasse_shop_cancel(p_stand uuid, p_person uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare w jsonb; o jsonb; v_sale jsonb;
begin
  perform 1 from public.kasse_stands where id = p_stand for update;
  w := public.kasse_shop_who(p_stand, p_person);
  select data into o from public.kasse_rows where stand_id = p_stand and id = p_id and kind = 'order' and not deleted and w->'ids' ? (data->>'personId');
  if o is null then raise exception 'bad_order'; end if;
  if o->>'status' = 'cancel' then return; end if;
  if o->>'status' <> 'new' then raise exception 'too_late'; end if;
  select data into v_sale from public.kasse_rows where stand_id = p_stand and id = (o->>'saleId')::uuid;
  if v_sale is not null then perform public.kasse_put(p_stand, (o->>'saleId')::uuid, 'sale', v_sale || '{"void": true}'); end if;
  perform public.kasse_put(p_stand, p_id, 'order', o || '{"status": "cancel"}');
end $$;

revoke execute on function public.kasse_pin_hash(uuid, text), public.kasse_fold(text), public.kasse_put(uuid, uuid, text, jsonb), public.kasse_shop_settings(uuid), public.kasse_shop_ids(uuid, text), public.kasse_shop_who(uuid, uuid),
  public.kasse_shop_stock(uuid), public.kasse_shop_price(uuid, uuid, jsonb, timestamptz), public.kasse_shop(uuid, text), public.kasse_shop_login(uuid, text, text, text), public.kasse_pin_reset(text, uuid), public.kasse_shop_me(uuid, uuid), public.kasse_shop_history(uuid, uuid),
  public.kasse_shop_order(uuid, uuid, uuid, jsonb, text, int), public.kasse_shop_cancel(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.kasse_shop(uuid, text), public.kasse_shop_login(uuid, text, text, text), public.kasse_pin_reset(text, uuid), public.kasse_shop_me(uuid, uuid), public.kasse_shop_history(uuid, uuid),
  public.kasse_shop_order(uuid, uuid, uuid, jsonb, text, int), public.kasse_shop_cancel(uuid, uuid, uuid) to anon, authenticated;

-- Sicherungen: zweimal am Tag jeder Stand, der sich geändert hat. Die letzten 10 je Stand bleiben.
create table if not exists public.kasse_backups (
  id bigint generated always as identity primary key,
  stand_id uuid not null references public.kasse_stands (id) on delete cascade,
  rev bigint not null,
  rows jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists kasse_backups_stand on public.kasse_backups (stand_id, id desc);
alter table public.kasse_backups enable row level security;
revoke all on public.kasse_backups from public, anon, authenticated;

create or replace function public.kasse_backup_stand(p_stand uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rev bigint;
begin
  select rev into v_rev from public.kasse_stands where id = p_stand for update;
  if v_rev is null or v_rev = 0 then return; end if;
  if v_rev = (select b.rev from public.kasse_backups b where b.stand_id = p_stand order by b.id desc limit 1) then return; end if;
  insert into public.kasse_backups (stand_id, rev, rows)
  select p_stand, v_rev, jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'data', r.data, 'deleted', r.deleted))
  from public.kasse_rows r where r.stand_id = p_stand having count(*) > 0;
  delete from public.kasse_backups where stand_id = p_stand and id not in
    (select b.id from public.kasse_backups b where b.stand_id = p_stand order by b.id desc limit 10);
end $$;

create or replace function public.kasse_backup_all() returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  for s in select id from public.kasse_stands loop perform public.kasse_backup_stand(s); end loop;
end $$;

create or replace function public.kasse_hq_own(p_code text, p_stand uuid) returns void
language plpgsql security definer stable set search_path = '' as $$
declare v uuid := public.kasse_hq_id(p_code);
begin
  if not exists (select 1 from public.kasse_hq_stands where hq_id = v and stand_id = p_stand) then raise exception 'not_yours'; end if;
end $$;

create or replace function public.kasse_hq_backups(p_code text, p_stand uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.kasse_hq_own(p_code, p_stand);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'at', b.created_at, 'sales', c.sales, 'items', c.items, 'people', c.people) order by b.id desc), '[]')
    from public.kasse_backups b cross join lateral (
      select count(*) filter (where e->>'kind' = 'sale' and e->'data'->>'void' is distinct from 'true') as sales,
        count(*) filter (where e->>'kind' = 'item') as items, count(*) filter (where e->>'kind' = 'person') as people
      from jsonb_array_elements(b.rows) e where not (e->>'deleted')::boolean
    ) c where b.stand_id = p_stand);
end $$;

create or replace function public.kasse_hq_backup_now(p_code text, p_stand uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.kasse_hq_own(p_code, p_stand);
  perform public.kasse_backup_stand(p_stand);
end $$;

-- Zurückholen: Geändertes wird zurückgesetzt, später Dazugekommenes als gelöscht markiert.
-- Alles bekommt eine neue rev, so holen es sich die Geräte von selbst. Vorher wird der jetzige Zustand gesichert.
create or replace function public.kasse_hq_restore(p_code text, p_stand uuid, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rows jsonb; v_rev bigint; v_n bigint;
begin
  perform public.kasse_hq_own(p_code, p_stand);
  select rows into v_rows from public.kasse_backups where id = p_id and stand_id = p_stand;
  if v_rows is null then raise exception 'no_backup'; end if;
  perform public.kasse_backup_stand(p_stand);
  select rev into v_rev from public.kasse_stands where id = p_stand for update;
  with old as (
    select (e->>'id')::uuid as id, e->>'kind' as kind, e->'data' as data, (e->>'deleted')::boolean as deleted from jsonb_array_elements(v_rows) e
  ), todo as (
    select o.id, o.kind, o.data, o.deleted from old o left join public.kasse_rows r on r.stand_id = p_stand and r.id = o.id
    where r.id is null or r.kind <> o.kind or r.data <> o.data or r.deleted <> o.deleted
    union all
    select r.id, r.kind, r.data, true from public.kasse_rows r
    where r.stand_id = p_stand and not r.deleted and not exists (select 1 from old o where o.id = r.id)
  ), done as (
    insert into public.kasse_rows as k (stand_id, id, kind, data, deleted, rev)
    select p_stand, t.id, t.kind, t.data, t.deleted, v_rev + row_number() over () from todo t
    on conflict (stand_id, id) do update
      set kind = excluded.kind, data = excluded.data, deleted = excluded.deleted, rev = excluded.rev, updated_at = now()
    returning 1
  ) select count(*) into v_n from done;
  update public.kasse_stands set rev = v_rev + v_n where id = p_stand;
end $$;

revoke execute on function public.kasse_backup_stand(uuid), public.kasse_backup_all(), public.kasse_hq_own(text, uuid),
  public.kasse_hq_backups(text, uuid), public.kasse_hq_backup_now(text, uuid), public.kasse_hq_restore(text, uuid, bigint) from public, anon, authenticated;
grant execute on function public.kasse_hq_backups(text, uuid), public.kasse_hq_backup_now(text, uuid), public.kasse_hq_restore(text, uuid, bigint) to anon, authenticated;

-- Um 3 und 15 Uhr (Weltzeit), also 4 und 16 Uhr im Winter, 5 und 17 Uhr im Sommer.
do $do$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('kasse-sicherung', '0 3,15 * * *', 'select public.kasse_backup_all()');
  end if;
end $do$;
