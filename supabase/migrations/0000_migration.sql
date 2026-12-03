create type public.app_role as enum ('gerente','designer','conteudo','video','lives');
create type public.canal as enum ('instagram','facebook','tiktok','youtube');
create type public.metrica as enum ('publicacoes','gostos','visualizacoes','seguidores','mensagens','clientes');
create type public.periodo as enum ('post','diaria','semanal','mensal','anual');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now()
);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "ver perfis" on public.profiles for select to authenticated using (true);
create policy "editar proprio" on public.profiles for update to authenticated using (auth.uid()=id);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique(user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.user_roles where user_id=_user_id and role=_role)
$$;

create policy "ver funcoes" on public.user_roles for select to authenticated using (true);
create policy "gerente gere funcoes" on public.user_roles for all to authenticated
  using (public.has_role(auth.uid(),'gerente')) with check (public.has_role(auth.uid(),'gerente'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare r app_role;
begin
  insert into public.profiles(id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)));
  if not exists (select 1 from public.user_roles where role='gerente') then
    r := 'gerente';
  else
    begin
      r := (new.raw_user_meta_data->>'funcao')::app_role;
    exception when others then r := 'conteudo';
    end;
    if r is null or r='gerente' then r := 'conteudo'; end if;
  end if;
  insert into public.user_roles(user_id, role) values (new.id, r);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.publications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  canal canal not null,
  titulo text not null,
  url text not null,
  publicado_em date not null default current_date,
  gostos int not null default 0,
  visualizacoes int not null default 0,
  seguidores int not null default 0,
  mensagens int not null default 0,
  clientes int not null default 0,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.publications to authenticated;
grant all on public.publications to service_role;
alter table public.publications enable row level security;
create policy "ver pubs" on public.publications for select to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'gerente'));
create policy "criar pubs" on public.publications for insert to authenticated with check (user_id=auth.uid());
create policy "editar pubs" on public.publications for update to authenticated using (user_id=auth.uid());
create policy "apagar pubs" on public.publications for delete to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'gerente'));

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  metrica metrica not null,
  periodo periodo not null,
  canal canal,
  alvo int not null check (alvo > 0),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.goals to authenticated;
grant all on public.goals to service_role;
alter table public.goals enable row level security;
create policy "ver metas" on public.goals for select to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'gerente'));
create policy "criar metas" on public.goals for insert to authenticated with check (user_id=auth.uid() or public.has_role(auth.uid(),'gerente'));
create policy "editar metas" on public.goals for update to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'gerente'));
create policy "apagar metas" on public.goals for delete to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'gerente'));