# MASTPROD - Gestão de SST e eSocial

Next.js 16 + PostgreSQL. Login próprio (sessão em cookie), certificados A1 cifrados no banco e
transmissão de eventos eSocial (leiaute S-1.3) assinados no servidor.

## Rodar localmente

Pré-requisito: PostgreSQL instalado (os binários são procurados em `C:\Program Files\PostgreSQL\18\bin`
ou na variável `PG_BIN`).

```bash
cp .env.example .env.local   # preencha AUTH_SECRET, ESOCIAL_CERT_ENCRYPTION_KEY e o admin inicial
npm install
npm run db:init              # cria o cluster em .localdb/ (porta 5433) e o banco "mastprod"
npm run db:migrate           # aplica db/migrations/*.sql
npm run db:create-user       # cria o admin com SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD
npm run dev
```

Depois de reiniciar o computador: `npm run db:start`.
Outros usuários: `npm run db:create-user -- email@dominio senha "Nome" user`
(`admin` vê todas as empresas; `user` só as vinculadas a ele).

## Publicação (Coolify da CM Soluções)

O sistema roda **só** no Coolify da CM Soluções, em https://mastprod.com.br: projeto **MASTPROD**, com o app
`mastprod-app` e o banco `mastprod-db` (PostgreSQL 18). Não usa Vercel nem Railway.

1. Envie o código para a `main` no GitHub.
2. No Coolify, abra `mastprod-app` e faça o deploy desse commit.
3. Confira https://mastprod.com.br/login e entre no sistema.

Comandos do app: build `npm run build`, início `npm start` (porta 3000, ou a da variável `PORT`).
O `npm start` aplica as migrações de `db/migrations/` que faltam e, se `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD`
estiverem definidas, cria esse usuário caso ainda não exista. Só depois o sistema sobe.

Variáveis: as do `.env.example`, cadastradas no Coolify. Atenção a três delas:

- `DATABASE_URL`: endereço interno do `mastprod-db`. Fora de `localhost` a conexão exige SSL no PostgreSQL.
- `ESOCIAL_CERT_ENCRYPTION_KEY`: nunca troque, ou os certificados já cadastrados deixam de abrir.
- `ESOCIAL_AMBIENTE`: em `producao`, todo envio vai para o eSocial oficial.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `db/migrations/` | Schema do banco (SQL versionado) |
| `lib/server/` | Conexão, sessão, controle de acesso por empresa e API de dados |
| `lib/esocial/events/` | Builders/validadores de eventos (S-1000, S-2240) e regras comuns (Id, leiaute) |
| `lib/esocial/server/` | Geração do S-2240 a partir do banco, assinatura, envio e consulta |
| `app/api/` | Rotas: auth, dados, certificados, documentos e eSocial |
| `biblioteca/` | XSDs e WSDLs oficiais do eSocial |

## eSocial: o que o S-2240 exige

O S-2240 é rejeitado se o eSocial ainda não tiver o **S-1000** do empregador e o vínculo do trabalhador
(**S-2200**/S-2300), normalmente enviados pela folha/contabilidade. A **matrícula** informada no
cadastro do funcionário precisa ser idêntica à do S-2200. O ambiente (produção ou produção restrita) é
definido só pela variável `ESOCIAL_AMBIENTE` no servidor.
