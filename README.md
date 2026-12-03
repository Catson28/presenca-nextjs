# Presença — Metas e publicações da equipa (Next.js)

Conversão do sistema de produtividade (antes TanStack Start, gerado no Lovable) para **Next.js 15 (App Router,
TypeScript)**, com a mesma organização do projecto de referência e do portfolio já convertido: `src/app`,
`src/app/api`, `src/components`, `src/lib`, `src/data`, `src/schemas`, `src/middleware.ts` e `src/routes.ts`.

A base de dados, a autenticação, o 2FA e o chat continuam no **Supabase**. **Não há migração nova**: a base
de dados fica exactamente como está.

## O que mudou e o que ficou igual

- **Igual para quem usa:** o ecrã de entrada, o painel do gerente e o de cada membro (desempenho, publicar,
  ausências), as metas SMART e por publicação, o chat em tempo real e a aba Conta (nome, 2FA, palavra-passe).
- **A decisão sai do browser e passa para o servidor.** Em `/`, o servidor Next decide o que mostrar: sem sessão,
  o ecrã de entrada; com 2FA por validar, o pedido de código; caso contrário, o painel. Antes era o browser que
  decidia (a página tinha `ssr: false`).
- **Sessão em cookies** (`@supabase/ssr`) em vez de localStorage. Quem tinha sessão aberta no site antigo tem de
  voltar a entrar uma vez.
- **2FA por rotas `/api`** (`/api/security`, `/api/two-factor/send`, `/api/two-factor/verify`), em vez das *server
  functions* do TanStack. As regras são as mesmas: 6 dígitos, 5 minutos, 5 tentativas, reenvio a cada 30 s, HMAC.
  Os pedidos vindos de outro site são recusados.

## Instalação

### 1. Variáveis de ambiente

Copia `.env.example` para `.env.local`. Os valores são os do projecto antigo, mas os nomes das chaves públicas mudam:

| Antes (Vite) | Agora (Next) |
|---|---|
| `VITE_SUPABASE_URL` / `SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_URL` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_PUBLISHABLE_KEY` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM` | iguais (só no servidor) |

`SUPABASE_SERVICE_ROLE_KEY` é obrigatória: além do 2FA, o servidor precisa dela para saber se uma sessão ainda deve
o código. As políticas "exige 2fa" escondem o próprio perfil a essa sessão.

### 2. Base de dados e Supabase Auth

Nada a fazer se a migração `0004_auth_2fa_chat.sql` já está aplicada. As cinco migrações estão em
`supabase/migrations/` como histórico. Os *Redirect URLs* continuam `https://TEU-DOMINIO/new-verification` e
`https://TEU-DOMINIO/new-password` (acrescenta `http://localhost:3000/…` para testar localmente).

### 3. Correr

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # regras, metas, 2FA e regras da base de dados (Postgres em memória)
npm run build && npm start
```

## Estrutura

```
src/
  middleware.ts            renova a sessão do Supabase em cada pedido
  app/
    page.tsx               a app: entrada, código 2FA ou painel (decidido no servidor)
    reset/ new-password/ new-verification/ error/
    api/security, api/two-factor/{send,verify}
  components/app/          AppShell (abas), AuthScreen, Criador, Gerente, ConfigurarMetas, Mensagens, Conta
  components/auth, chat, ui
  data/security.ts         sessão e estado do 2FA no servidor
  lib/                     regras.ts e metas.ts (sem alterações), chat, 2FA, email, clientes Supabase
supabase/migrations/       0000–0004 (já aplicadas)
```

## Regras que hoje só o ecrã garante

Ao rever o projecto encontrei regras de negócio que o browser aplica e a base de dados não. Alguém que chame a API
do Supabase directamente consegue contorná-las. **Não as alterei**, para a conversão não mudar o comportamento:

- **Uma publicação de cada vez:** registar outra antes de preencher os resultados da anterior.
- **Metas definidas pelo gerente:** um membro pode alterar o alvo dessas metas ou apagá-las (a política deixa
  editar as próprias metas, venham de quem vierem).
- **Fecho da meta SMART:** o membro pode fechá-la com qualquer resultado e mudar os números de uma publicação já
  fechada.

Se quiseres, posso pôr estas regras na base de dados com testes, como fiz no portfolio.

## Notas

- O link de "nova palavra-passe" tem de ser aberto no mesmo browser onde foi pedido (fluxo PKCE do Supabase).
- Os membros continuam a ver "Gerente" no chat, em vez do nome. A política de perfis só deixa cada um ler o seu.
- Este projecto já não é TanStack Start, por isso o editor do Lovable deixa de o conseguir editar.
- O `.env` não vai no projecto. Nunca o partilhes em zips.
