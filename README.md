# Presença — Metas e publicações da equipa (Next.js + Neon + Better Auth)

Next.js 15 (App Router, TypeScript). Base de dados **Neon** (Postgres) e autenticação **Better Auth**
(email + palavra-passe, confirmação de email, recuperação de palavra-passe). O 2FA por código no email continua a existir.

## Porque dava `500 MIDDLEWARE_INVOCATION_FAILED` na Vercel

O `middleware.ts` antigo criava um cliente do Supabase em cada pedido e lançava um erro quando faltavam as
variáveis `NEXT_PUBLIC_SUPABASE_*` na Vercel. O middleware novo só verifica se existe o cookie de sessão:
não usa a base de dados nem variáveis de ambiente, por isso não volta a falhar dessa forma.

## Deploy na Vercel (passo a passo)

1. **Neon** → cria um projecto. Para criar as tabelas, escolhe uma opção:
   - no teu computador, com `DATABASE_URL` no `.env.local`: `npm install` e depois `npm run db:setup`; ou
   - no Neon → *SQL Editor* → cola o conteúdo de `db/schema.sql` → *Run* (uma vez).
2. **Neon** → *Connect* → activa *Connection pooling* → copia a connection string (o host tem `-pooler`).
3. **Vercel** → *Settings → Environment Variables* → cria estas (ver `.env.example`):

   | Variável | Valor |
   |---|---|
   | `DATABASE_URL` | a connection string pooled do Neon |
   | `BETTER_AUTH_SECRET` | `openssl rand -base64 32` (ou qualquer texto aleatório com 32+ caracteres) |
   | `BETTER_AUTH_URL` | o URL do site, ex.: `https://teu-site.vercel.app` (sem `/` no fim) |
   | `GERENTE_EMAIL` | o email do gerente (esta conta vira gerente ao registar-se) |
   | `RESEND_API_KEY`, `RESEND_FROM` | iguais ao projecto antigo |

   Apaga as antigas `NEXT_PUBLIC_SUPABASE_*` e `SUPABASE_SERVICE_ROLE_KEY`.
4. Faz *Redeploy*.
5. Abre o site → *Configuração inicial: criar o gerente* → usa o `GERENTE_EMAIL` → confirma o email.
6. A equipa cria as contas normalmente (cada pessoa escolhe a sua função).

Com domínio próprio: põe-no em `BETTER_AUTH_URL` e, se também usares o endereço `*.vercel.app`, junta-o em
`BETTER_AUTH_TRUSTED_ORIGINS` (separado por vírgulas).

## Criar a conta principal com o seeder (alternativa ao registo)

Cria o gerente directamente na base de dados, já com o email confirmado (não precisa do Resend):

1. No teu computador, no `.env.local`, põe `DATABASE_URL` (a do Neon), `GERENTE_EMAIL` e, se quiseres, `SEED_PASSWORD`.
2. Corre:

   ```bash
   npm install
   npm run db:setup   # cria as tabelas (se ainda não existirem)
   npm run db:seed    # cria a conta principal
   ```
3. Entra no site com esse email e a palavra-passe (a tua, ou a que o seeder mostrar no terminal).

Podes correr de novo sem duplicar nada. Com `SEED_PASSWORD` definida, troca a palavra-passe (útil se a esqueceres).
Se já existir outro gerente com outro email, o seeder pára sem alterar nada.

## Passar os dados que já estão no Supabase (opcional)

As contas não passam (as palavras-passe do Supabase não são compatíveis): cada pessoa cria a conta de novo.
Como publicações, metas e ausências pertencem a cada pessoa, a forma mais simples é começar do zero.
Se precisares mesmo do histórico, exporta-o do Supabase (`pg_dump --data-only -t public.publications -t public.goals -t public.ausencias`)
e troca os ids antigos dos utilizadores pelos novos (`select id, email from "user"` no Neon) antes de importar.

## O que mudou

| Antes (Supabase) | Agora |
|---|---|
| Supabase Auth | Better Auth (`src/lib/auth.ts`, rota `/api/auth/*`) |
| Regras RLS + políticas "exige 2fa" | Verificações no servidor: `src/lib/guards.ts` + server actions em `src/actions/` |
| Browser lia/escrevia directamente na base de dados | O browser chama server actions; a base de dados só é acessível no servidor |
| Chat por WebSocket (Supabase Realtime) | Polling a cada 4 s (só com o separador visível) |
| Gerente: primeiro registo com `signup_kind=gerente` | Conta com o email de `GERENTE_EMAIL` (a função "gerente" nunca se escolhe no registo) |
| Ausências: 24 h de antecedência | Igual (continua a ser validado na base de dados) |

## Correr em local

```bash
npm install
cp .env.example .env.local   # preenche DATABASE_URL e BETTER_AUTH_*
npm run dev                  # http://localhost:3000
npm test                     # regras das metas e 2FA
```

Em desenvolvimento, sem `RESEND_API_KEY`, os emails (links e códigos) aparecem no terminal.

## Estrutura

```
db/schema.sql                esquema completo para o Neon
src/
  middleware.ts              leve: não usa a base de dados
  app/page.tsx               a app toda: entrada → código 2FA → painel (gerente ou equipa)
  lib/auth.ts, auth-client.ts   Better Auth (servidor / browser)
  lib/db.ts                  ligação ao Neon (pg)
  lib/guards.ts              sessão + 2FA + função
  lib/two-factor.ts          2FA por email
  actions/app.ts             dados, publicações, metas, ausências, nome
  actions/chat.ts            chat gerente <-> equipa
```
