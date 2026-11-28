-- =====================================================================
-- 001 - Şirket izolasyonu ve rol yönetimi (Supabase SQL Editor'de çalıştırın)
--
-- Daha önce şirket ve rol bilgisi tarayıcıda (kod içi liste + localStorage +
-- kullanıcının kendisinin değiştirebildiği user_metadata) tutuluyordu.
-- Bu betikle:
--   * companies / company_members tabloları tek doğruluk kaynağı olur,
--   * samples.company_id sütunu eklenir ve mevcut kayıtlar doldurulur,
--   * RLS ile her kullanıcı sadece kendi şirketinin numunelerini görür,
--     sadece şirket admini ekler/düzenler/siler.
-- Betik tek transaction içinde çalışır; hata olursa hiçbir şey değişmez.
-- Tekrar çalıştırılabilir: önceki çalıştırmada 'default'a düşen etiketli
-- numuneler doğru şirkete taşınır.
-- =====================================================================
begin;

-- ---------- Tablolar ----------
create table if not exists public.companies (
  id         text primary key,
  name       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.company_members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  company_id text not null references public.companies (id) on delete cascade,
  role       text not null check (role in ('admin', 'user')),
  created_at timestamptz not null default now()
);

-- ---------- Mevcut şirket ve üyeleri aktar ----------
-- Ana şirket (id 'default'): mixemir ve modeller hesapları, mevcut 770 numune.
insert into public.companies (id, name) values ('default', 'Kenza Triko')
on conflict (id) do update set name = excluded.name;

insert into public.companies (id, name) values ('haza_triko', 'Haza Triko')
on conflict (id) do nothing;

insert into public.company_members (user_id, company_id, role)
select u.id, v.company_id, v.role
from (values
  ('mixemir@gmail.com',  'default',    'admin'),
  ('modeller@gmail.com', 'default',    'admin'),
  ('mustafa@gmail.com',  'haza_triko', 'admin'),
  ('haza@gmail.com',     'haza_triko', 'user')
) as v(email, company_id, role)
join auth.users u on lower(u.email) = v.email
on conflict (user_id) do nothing;

-- Giriş ekranından oluşturulmuş diğer şirketler (user_metadata'dan, tek seferlik).
-- Hazır şirketlere (default, haza_triko) metadata ile üye alınmaz: metadata'yı
-- kullanıcı kendisi yazabildiği için bu şirketlere sızmaya kullanılabilirdi.
insert into public.companies (id, name)
select distinct on (u.raw_user_meta_data->>'company_id')
       u.raw_user_meta_data->>'company_id',
       coalesce(nullif(u.raw_user_meta_data->>'company_name', ''), u.raw_user_meta_data->>'company_id')
from auth.users u
where coalesce(u.raw_user_meta_data->>'company_id', '') not in ('', 'default', 'haza_triko')
order by u.raw_user_meta_data->>'company_id', u.created_at
on conflict (id) do nothing;

insert into public.company_members (user_id, company_id, role)
select u.id,
       u.raw_user_meta_data->>'company_id',
       case when u.raw_user_meta_data->>'role' = 'admin' then 'admin' else 'user' end
from auth.users u
where coalesce(u.raw_user_meta_data->>'company_id', '') not in ('', 'default', 'haza_triko')
on conflict (user_id) do nothing;

-- Numune etiketlerinden şirketler: eski uygulama her kayda details içinde
-- {label:'company_info', data:{companyId, companyName}} yazıyordu. Hesap
-- metadata'sında şirket bilgisi olmayan şirketler (örn. Kenza Triko) buradan bulunur.
create or replace function pg_temp.sample_tag(p_details jsonb, p_key text)
returns text language sql immutable as $$
  select nullif(btrim(d->'data'->>p_key), '')
  from jsonb_array_elements(case when jsonb_typeof(p_details) = 'array' then p_details else '[]'::jsonb end) d
  where d->>'label' = 'company_info'
  limit 1
$$;

insert into public.companies (id, name)
select distinct on (pg_temp.sample_tag(to_jsonb(s.details), 'companyId'))
       pg_temp.sample_tag(to_jsonb(s.details), 'companyId'),
       coalesce(pg_temp.sample_tag(to_jsonb(s.details), 'companyName'),
                pg_temp.sample_tag(to_jsonb(s.details), 'companyId'))
from public.samples s
where coalesce(pg_temp.sample_tag(to_jsonb(s.details), 'companyId'), '') not in ('', 'default', 'haza_triko')
order by pg_temp.sample_tag(to_jsonb(s.details), 'companyId'), s.updated_at desc nulls last
on conflict (id) do nothing;

-- Bu şirketlere etiketli numune kaydetmiş hesaplar üye olur. Eski uygulamada
-- numuneyi sadece adminler kaydedebildiği için rol 'admin'.
insert into public.company_members (user_id, company_id, role)
select distinct on (u.id) u.id, pg_temp.sample_tag(to_jsonb(s.details), 'companyId'), 'admin'
from public.samples s
join auth.users u on u.id::text = s.user_id::text
where coalesce(pg_temp.sample_tag(to_jsonb(s.details), 'companyId'), '') not in ('', 'default', 'haza_triko')
order by u.id, s.updated_at desc nulls last
on conflict (user_id) do nothing;

-- ---------- Yardımcı fonksiyonlar (RLS içinde kullanılır) ----------
create or replace function public.my_company_id()
returns text language sql stable security definer set search_path = public as $$
  select company_id from public.company_members where user_id = auth.uid()
$$;

create or replace function public.is_company_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.company_members where user_id = auth.uid()), false)
$$;

-- ---------- samples.company_id ----------
alter table public.samples add column if not exists company_id text references public.companies (id);

-- Eski uygulamanın kuralıyla doldur: details içindeki company_info etiketi,
-- yoksa kaydı oluşturanın şirketi, o da yoksa 'default'.
-- 'default'a atanmış ama başka şirket etiketi taşıyan kayıtlar da düzeltilir.
update public.samples s
set company_id = t.target
from (
  select s2.id,
         coalesce(
           (select c.id from public.companies c where c.id = pg_temp.sample_tag(to_jsonb(s2.details), 'companyId')),
           (select m.company_id from public.company_members m where m.user_id::text = s2.user_id::text),
           'default') as target
  from public.samples s2
) t
where t.id = s.id
  and (s.company_id is null or (s.company_id = 'default' and t.target <> 'default'));

alter table public.samples alter column company_id set default public.my_company_id();
alter table public.samples alter column company_id set not null;
create index if not exists samples_company_id_idx on public.samples (company_id);

-- ---------- RLS ----------
alter table public.companies       enable row level security;
alter table public.company_members enable row level security;
alter table public.samples         enable row level security;

-- samples üzerindeki eski politikaları kaldır (isimleri bilinmediği için hepsi)
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'samples' loop
    execute format('drop policy %I on public.samples', p.policyname);
  end loop;
end $$;

drop policy if exists companies_select_own on public.companies;
create policy companies_select_own on public.companies
  for select to authenticated using (id = public.my_company_id());

drop policy if exists members_select_own_company on public.company_members;
create policy members_select_own_company on public.company_members
  for select to authenticated using (company_id = public.my_company_id());

create policy samples_select_company on public.samples
  for select to authenticated using (company_id = public.my_company_id());

create policy samples_insert_admin on public.samples
  for insert to authenticated
  with check (company_id = public.my_company_id() and public.is_company_admin() and user_id::text = auth.uid()::text);

create policy samples_update_admin on public.samples
  for update to authenticated
  using (company_id = public.my_company_id() and public.is_company_admin())
  with check (company_id = public.my_company_id() and public.is_company_admin());

create policy samples_delete_admin on public.samples
  for delete to authenticated
  using (company_id = public.my_company_id() and public.is_company_admin());

-- ---------- Şirket oluşturma / üye ekleme (sadece bu fonksiyonlarla) ----------
create or replace function public.create_company(p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_base text;
  v_id   text;
  v_n    int := 1;
begin
  if v_uid is null then raise exception 'Oturum bulunamadı.'; end if;
  if exists (select 1 from company_members where user_id = v_uid) then
    raise exception 'Bu hesap zaten bir şirkete bağlı.';
  end if;
  if v_name = '' or length(v_name) > 100 then raise exception 'Geçersiz şirket adı.'; end if;

  v_base := btrim(regexp_replace(translate(lower(v_name), 'ğüşıöçâêîôû', 'gusiocaeiou'), '[^a-z0-9]+', '_', 'g'), '_');
  if v_base = '' then v_base := 'company'; end if;
  v_id := v_base;
  while exists (select 1 from companies where id = v_id) loop
    v_n := v_n + 1;
    v_id := v_base || '_' || v_n;
  end loop;

  insert into companies (id, name) values (v_id, v_name);
  insert into company_members (user_id, company_id, role) values (v_uid, v_id, 'admin');
  return v_id;
end $$;

create or replace function public.add_company_member(p_email text, p_role text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_company text := public.my_company_id();
  v_target  uuid;
begin
  if not public.is_company_admin() then raise exception 'Bu işlem için şirket admini olmalısınız.'; end if;
  if p_role not in ('admin', 'user') then raise exception 'Geçersiz rol.'; end if;

  select id into v_target from auth.users where lower(email) = lower(btrim(p_email));
  if v_target is null then raise exception 'Kullanıcı bulunamadı.'; end if;

  insert into public.company_members (user_id, company_id, role)
  values (v_target, v_company, p_role)
  on conflict (user_id) do nothing;
  if not found then raise exception 'Bu kullanıcı zaten bir şirkete bağlı.'; end if;
end $$;

revoke all on function public.my_company_id()                from public, anon;
revoke all on function public.is_company_admin()             from public, anon;
revoke all on function public.create_company(text)           from public, anon;
revoke all on function public.add_company_member(text, text) from public, anon;
grant execute on function public.my_company_id()                to authenticated;
grant execute on function public.is_company_admin()             to authenticated;
grant execute on function public.create_company(text)           to authenticated;
grant execute on function public.add_company_member(text, text) to authenticated;

grant select on public.companies, public.company_members to authenticated;

commit;

-- API'nin yeni tabloları hemen görmesi için şema önbelleğini yenile
notify pgrst, 'reload schema';
