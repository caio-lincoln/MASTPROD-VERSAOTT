// Cria (ou atualiza a senha de) um usuário de acesso.
// Uso: node scripts/create-user.mjs <email> <senha> [nome] [role]
//   role: admin (vê todas as empresas) | user (só empresas vinculadas). Padrão: admin.
// Sem argumentos, usa SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD do .env.local.
import { readFileSync, existsSync } from "node:fs"
import bcrypt from "bcryptjs"
import pg from "pg"

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "")
  }
}

// --se-nao-existir: modo de inicialização do servidor. Usa SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD,
// só cria o usuário se ele ainda não existir (não troca senha) e não falha sem as variáveis.
const inicializacao = process.argv.includes("--se-nao-existir")
const [, , argEmail, argPassword, argName, argRole] = process.argv.filter((a) => a !== "--se-nao-existir")
const email = (argEmail || process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase()
const password = argPassword || process.env.SEED_ADMIN_PASSWORD
const nome = argName || "Administrador"
const role = argRole || "admin"

if (!email || !password) {
  if (inicializacao) process.exit(0)
  console.error("Uso: node scripts/create-user.mjs <email> <senha> [nome] [admin|user]")
  process.exit(1)
}

const url = process.env.DATABASE_URL
const client = new pg.Client({
  connectionString: url,
  ssl: /localhost|127\.0\.0\.1|\.railway\.internal/.test(url) ? false : { rejectUnauthorized: false },
})
await client.connect()
const hash = await bcrypt.hash(password, 12)
// SEED_ADMIN_RESET=1: na inicialização também redefine a senha (use uma vez e remova a variável)
const redefinir = inicializacao && process.env.SEED_ADMIN_RESET === "1"
const { rowCount } = await client.query(
  inicializacao && !redefinir
    ? `INSERT INTO app_users (email, nome, senha_hash, role) VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING`
    : `INSERT INTO app_users (email, nome, senha_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET senha_hash = EXCLUDED.senha_hash, role = EXCLUDED.role, ativo = TRUE`,
  [email, nome, hash, role]
)
await client.end()
console.log(inicializacao && !rowCount ? `Usuário ${email} já existe.` : `Usuário ${email} (${role}) pronto.`)
