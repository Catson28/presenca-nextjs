-- =====================================================================
-- Esquema completo da Presença para o Neon (Postgres). Cola tudo no
-- "SQL Editor" do Neon e corre UMA vez numa base de dados vazia.
--
-- Substitui as migrações antigas do Supabase (0000 a 0004):
--  * Autenticação: tabelas do Better Auth ("user", session, account, verification, "rateLimit").
--  * As regras de acesso (antes RLS + "exige 2fa") estão agora no servidor Next
--    (src/lib/guards.ts + src/actions/). O browser nunca fala com a base de dados.
--  * Ficam na base de dados: validação das ausências (24 h de antecedência),
--    anti-spam do chat e contadores de mensagens por ler.
-- =====================================================================

create extension if not exists pgcrypto; -- gen_random_uuid()

-- ---------- Better Auth (gerado com o Better Auth 1.7) ----------------
create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "funcao" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create table "session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);
create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);
create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create table "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);
create index "session_userId_idx" on "session" ("userId");
create index "account_userId_idx" on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");

-- ---------- Funções e perfis ----------------------------------------
create type app_role as enum ('gerente', 'designer', 'conteudo', 'video', 'lives');
create type canal as enum ('instagram', 'facebook', 'tiktok', 'youtube');
create type metrica as enum ('publicacoes', 'gostos', 'visualizacoes', 'seguidores', 'mensagens', 'clientes');
create type periodo as enum ('post', 'diaria', 'semanal', 'mensal', 'anual');

-- Cada pessoa tem uma função. O gerente é a conta com o email de GERENTE_EMAIL.
create table user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  role app_role not null,
  unique (user_id, role)
);
-- Só pode existir um gerente.
create unique index user_roles_um_gerente on user_roles (role) where role = 'gerente';

create table profiles (
  user_id text primary key references "user"(id) on delete cascade,
  two_factor_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- 2FA por email (só o servidor escreve aqui) ---------------
create table verified_sessions (
  session_id text primary key references "session"(id) on delete cascade,
  user_id text not null references "user"(id) on delete cascade,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on verified_sessions(user_id);

create table two_factor_codes (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  session_id text not null references "session"(id) on delete cascade,
  purpose text not null check (purpose in ('login', 'enable', 'disable')),
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (user_id, session_id, purpose)
);

-- ---------- Metas ----------------------------------------------------
create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  metrica metrica not null,
  periodo periodo not null,
  canal canal,
  alvo int not null check (alvo > 0),
  created_by text not null references "user"(id) on delete cascade,
  created_at timestamptz not null default now(),
  tipo text not null default 'normal',
  prazo_horas int not null default 24,
  inicio date not null default current_date,
  fim date,
  fechada boolean not null default false,
  resultado int
);
create index on goals(user_id);

-- ---------- Publicações ----------------------------------------------
create table publications (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  canal canal not null,
  titulo text not null,
  url text not null,
  publicado_em date not null default current_date,
  gostos int not null default 0,
  visualizacoes int not null default 0,
  seguidores int not null default 0,
  mensagens int not null default 0,
  clientes int not null default 0,
  created_at timestamptz not null default now(),
  publicado_at timestamptz not null default now(),
  resultados_ok boolean not null default false,
  goal_id uuid references goals(id) on delete set null
);
create index on publications(user_id, publicado_at desc);
create index publications_goal_id_idx on publications(goal_id);

-- ---------- Ausências ------------------------------------------------
create table ausencias (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  dia date not null,
  motivo text not null,
  created_at timestamptz not null default now(),
  unique (user_id, dia)
);

create or replace function validar_ausencia() returns trigger language plpgsql as $$
begin
  if length(trim(new.motivo)) < 5 then raise exception 'Explica o motivo.'; end if;
  if (new.dia::timestamp at time zone 'Africa/Luanda') - now() < interval '24 hours' then
    raise exception 'A ausência tem de ser marcada com pelo menos 24 horas de antecedência.';
  end if;
  return new;
end $$;
create trigger trg_validar_ausencia before insert on ausencias for each row execute function validar_ausencia();

-- ---------- Chat: uma conversa por membro da equipa com o gerente ------
create table conversations (
  id uuid primary key default gen_random_uuid(),
  member_id text not null unique references "user"(id) on delete cascade,
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '',
  gerente_unread int not null default 0,
  member_unread int not null default 0,
  created_at timestamptz not null default now()
);
create index on conversations(last_message_at desc);

create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id text not null references "user"(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on messages(conversation_id, created_at);
create index on messages(sender_id, created_at);

-- Anti-spam: no máximo 20 mensagens por minuto por remetente.
create or replace function messages_rate_limit()
returns trigger language plpgsql as $$
begin
  if (select count(*) from messages
      where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger t_messages_rate_limit before insert on messages
  for each row execute function messages_rate_limit();

-- Pré-visualização e contadores de não lidas.
create or replace function on_message_insert()
returns trigger language plpgsql as $$
begin
  update conversations c set
    last_message_at = new.created_at,
    last_message_preview = left(new.body, 120),
    gerente_unread = c.gerente_unread + case when new.sender_id = c.member_id then 1 else 0 end,
    member_unread = c.member_unread + case when new.sender_id <> c.member_id then 1 else 0 end
  where c.id = new.conversation_id;
  return new;
end $$;
create trigger t_messages_after_insert after insert on messages
  for each row execute function on_message_insert();
