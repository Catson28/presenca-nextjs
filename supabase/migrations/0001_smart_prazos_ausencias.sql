alter table public.goals add column tipo text not null default 'normal';
alter table public.goals add column prazo_horas int not null default 24;
alter table public.goals add column inicio date not null default current_date;
alter table public.goals add column fim date;
alter table public.goals add column fechada boolean not null default false;
alter table public.goals add column resultado int;

alter table public.publications add column publicado_at timestamptz not null default now();
alter table public.publications add column resultados_ok boolean not null default false;

create table public.ausencias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  dia date not null,
  motivo text not null,
  created_at timestamptz not null default now(),
  unique(user_id, dia)
);
grant select, insert, delete on public.ausencias to authenticated;
grant all on public.ausencias to service_role;
alter table public.ausencias enable row level security;
create policy "ver aus" on public.ausencias for select to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'gerente'));
create policy "criar aus" on public.ausencias for insert to authenticated with check (user_id=auth.uid());
create policy "apagar aus" on public.ausencias for delete to authenticated using (public.has_role(auth.uid(),'gerente'));

create or replace function public.validar_ausencia() returns trigger language plpgsql set search_path=public as $$
begin
  if length(trim(new.motivo)) < 5 then raise exception 'Explica o motivo.'; end if;
  if (new.dia::timestamp at time zone 'Africa/Luanda') - now() < interval '24 hours' then
    raise exception 'A ausência tem de ser marcada com pelo menos 24 horas de antecedência.';
  end if;
  return new;
end $$;
create trigger trg_validar_ausencia before insert on public.ausencias for each row execute function public.validar_ausencia();