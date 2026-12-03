-- =====================================================================
-- 0004: 2FA por email, recuperação de acesso segura e chat gerente <-> equipa
--
-- Princípios:
--  * O 2FA é aplicado na base de dados com políticas RESTRICTIVE (somam-se
--    às existentes com AND), por isso não foi preciso reescrever nenhuma
--    política anterior: sem código validado, a sessão não lê nem escreve nada.
--  * Quem não tem 2FA activo não é afectado.
-- =====================================================================

-- ---------- Perfis: email (para listas) e flag de 2FA ----------------
alter table public.profiles add column email text not null default '';
alter table public.profiles add column two_factor_enabled boolean not null default false;
update public.profiles p set email = coalesce(u.email, '') from auth.users u where u.id = p.id;

-- Antes um utilizador podia alterar qualquer coluna do próprio perfil.
-- Agora só o nome; o 2FA muda apenas por funções de servidor.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- ---------- Tabelas privadas do 2FA (só service_role) ----------------
create table public.verified_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on public.verified_sessions(user_id);
revoke all on public.verified_sessions from anon, authenticated;
grant all on public.verified_sessions to service_role;
alter table public.verified_sessions enable row level security;

create table public.two_factor_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  purpose text not null check (purpose in ('login','enable','disable')),
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (user_id, session_id, purpose)
);
revoke all on public.two_factor_codes from anon, authenticated;
grant all on public.two_factor_codes to service_role;
alter table public.two_factor_codes enable row level security;

-- ---------- session_ok(): esta sessão cumpriu o 2FA? ------------------
create or replace function public.session_ok(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    _user_id is distinct from auth.uid()
    or not coalesce((select p.two_factor_enabled from public.profiles p where p.id = _user_id), false)
    or exists (
      select 1 from public.verified_sessions v
      where v.user_id = _user_id
        and v.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
        and v.expires_at > now()
    )
$$;
grant execute on function public.session_ok(uuid) to anon, authenticated;

-- Políticas RESTRICTIVE: exigem 2FA validado em todas as tabelas da app.
create policy "exige 2fa" on public.profiles as restrictive for all to authenticated
  using (public.session_ok((select auth.uid()))) with check (public.session_ok((select auth.uid())));
create policy "exige 2fa" on public.user_roles as restrictive for all to authenticated
  using (public.session_ok((select auth.uid()))) with check (public.session_ok((select auth.uid())));
create policy "exige 2fa" on public.publications as restrictive for all to authenticated
  using (public.session_ok((select auth.uid()))) with check (public.session_ok((select auth.uid())));
create policy "exige 2fa" on public.goals as restrictive for all to authenticated
  using (public.session_ok((select auth.uid()))) with check (public.session_ok((select auth.uid())));
create policy "exige 2fa" on public.ausencias as restrictive for all to authenticated
  using (public.session_ok((select auth.uid()))) with check (public.session_ok((select auth.uid())));

-- ---------- Novo utilizador -------------------------------------------
-- ANTES: a primeira conta criada virava gerente (qualquer pessoa que chegasse
-- primeiro ficava com a equipa toda). AGORA: só vira gerente se ainda não
-- existe gerente E o registo veio da "configuração inicial" (signup_kind='gerente').
-- A função escolhida pelo utilizador nunca pode ser 'gerente'.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r app_role;
  kind text := coalesce(new.raw_user_meta_data ->> 'signup_kind', '');
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)), 120),
    coalesce(new.email, '')
  );

  if kind = 'gerente' and not exists (select 1 from public.user_roles where role = 'gerente') then
    r := 'gerente';
  else
    begin
      r := (new.raw_user_meta_data ->> 'funcao')::app_role;
    exception when others then
      r := 'conteudo';
    end;
    if r is null or r = 'gerente' then r := 'conteudo'; end if;
  end if;

  insert into public.user_roles (user_id, role) values (new.id, r);
  return new;
end $$;

create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.sync_profile_email();

-- Para o ecrã de entrada saber se ainda falta criar o gerente
create or replace function public.gerente_existe()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where role = 'gerente')
$$;
grant execute on function public.gerente_existe() to anon, authenticated;

-- ---------- Chat: uma conversa por membro da equipa com o gerente ------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique references public.profiles(id) on delete cascade,
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '',
  gerente_unread int not null default 0,
  member_unread int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.conversations(last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.messages(conversation_id, created_at);
create index on public.messages(sender_id, created_at);

create or replace function public.messages_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.messages
      where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger t_messages_rate_limit before insert on public.messages
  for each row execute function public.messages_rate_limit();

create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations c set
    last_message_at = new.created_at,
    last_message_preview = left(new.body, 120),
    gerente_unread = c.gerente_unread + case when new.sender_id = c.member_id then 1 else 0 end,
    member_unread = c.member_unread + case when new.sender_id <> c.member_id then 1 else 0 end
  where c.id = new.conversation_id;
  return new;
end $$;
create trigger t_messages_after_insert after insert on public.messages
  for each row execute function public.on_message_insert();

create or replace function public.mark_conversation_read(_conversation_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare c public.conversations;
begin
  select * into c from public.conversations where id = _conversation_id;
  if not found then return; end if;

  if auth.uid() = c.member_id and public.session_ok(auth.uid()) then
    update public.messages set read_at = now()
      where conversation_id = c.id and sender_id <> c.member_id and read_at is null;
    update public.conversations set member_unread = 0 where id = c.id;
  elsif public.has_role(auth.uid(), 'gerente') and public.session_ok(auth.uid()) then
    update public.messages set read_at = now()
      where conversation_id = c.id and sender_id = c.member_id and read_at is null;
    update public.conversations set gerente_unread = 0 where id = c.id;
  end if;
end $$;
revoke execute on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

grant select, insert on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
grant all on public.conversations, public.messages to service_role;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Cada membro só vê a sua conversa; o gerente vê todas.
create policy "ver conversas" on public.conversations for select to authenticated
  using (member_id = auth.uid() or public.has_role(auth.uid(), 'gerente'));
-- O membro abre a sua; o gerente pode abrir a de qualquer membro (não de outro gerente).
create policy "criar conversas" on public.conversations for insert to authenticated
  with check (
    (member_id = auth.uid() and not public.has_role(auth.uid(), 'gerente'))
    or (public.has_role(auth.uid(), 'gerente') and member_id <> auth.uid() and not public.has_role(member_id, 'gerente'))
  );
create policy "exige 2fa" on public.conversations as restrictive for all to authenticated
  using (public.session_ok((select auth.uid()))) with check (public.session_ok((select auth.uid())));

create policy "ver mensagens" on public.messages for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.member_id = auth.uid() or public.has_role(auth.uid(), 'gerente'))
  ));
create policy "enviar mensagens" on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and (c.member_id = auth.uid() or public.has_role(auth.uid(), 'gerente'))
    )
  );
create policy "exige 2fa" on public.messages as restrictive for all to authenticated
  using (public.session_ok((select auth.uid()))) with check (public.session_ok((select auth.uid())));

-- ---------- Tempo real (WebSocket do Supabase Realtime) ---------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations') then
      alter publication supabase_realtime add table public.conversations;
    end if;
  end if;
end $$;
