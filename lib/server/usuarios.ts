import "server-only"
import bcrypt from "bcryptjs"
import type { PoolClient } from "pg"
import { query, withTransaction } from "./db"
import { HttpError } from "./access"

export interface UsuarioView {
  id: string
  email: string
  nome: string
  role: "admin" | "user"
  ativo: boolean
  created_at: string
  empresa_ids: string[]
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validarSenha(senha: unknown): string {
  const s = String(senha ?? "")
  if (s.length < 8) throw new HttpError(400, "A senha precisa ter pelo menos 8 caracteres.")
  if (s.length > 128) throw new HttpError(400, "Senha longa demais.")
  return s
}

export function listarUsuarios(): Promise<UsuarioView[]> {
  return query<UsuarioView>(
    `SELECT u.id, u.email, u.nome, u.role, u.ativo, u.created_at,
            COALESCE(array_agg(ue.empresa_id) FILTER (WHERE ue.empresa_id IS NOT NULL), '{}') AS empresa_ids
       FROM app_users u
       LEFT JOIN usuarios_empresas ue ON ue.user_id = u.id
      GROUP BY u.id
      ORDER BY u.ativo DESC, u.nome`
  )
}

async function definirEmpresas(client: PoolClient, userId: string, empresaIds: string[]) {
  await client.query("DELETE FROM usuarios_empresas WHERE user_id = $1 AND NOT (empresa_id = ANY($2::uuid[]))", [userId, empresaIds])
  for (const id of new Set(empresaIds)) {
    await client.query(
      `INSERT INTO usuarios_empresas (user_id, empresa_id, role) VALUES ($1, $2, 'member')
       ON CONFLICT (user_id, empresa_id) DO NOTHING`,
      [userId, id]
    )
  }
}

export async function criarUsuario(dados: { email?: string; nome?: string; senha?: string; role?: string; empresaIds?: string[] }) {
  const email = String(dados.email ?? "").trim().toLowerCase()
  const nome = String(dados.nome ?? "").trim()
  if (!EMAIL.test(email)) throw new HttpError(400, "E-mail inválido.")
  if (!nome) throw new HttpError(400, "Informe o nome.")
  const senha = validarSenha(dados.senha)
  const role = dados.role === "admin" ? "admin" : "user"
  const hash = await bcrypt.hash(senha, 12)
  return withTransaction(async (client) => {
    const { rows: existe } = await client.query("SELECT 1 FROM app_users WHERE email = $1", [email])
    if (existe.length) throw new HttpError(409, "Já existe um usuário com este e-mail.")
    const { rows: [u] } = await client.query(
      "INSERT INTO app_users (email, nome, senha_hash, role) VALUES ($1, $2, $3, $4) RETURNING id",
      [email, nome, hash, role]
    )
    if (role === "user") await definirEmpresas(client, u.id, dados.empresaIds ?? [])
    return u.id as string
  })
}

export async function alterarUsuario(
  quem: { id: string },
  id: string,
  dados: { nome?: string; role?: string; ativo?: boolean; senha?: string; empresaIds?: string[] }
) {
  if (id === quem.id && (dados.ativo === false || dados.role === "user")) {
    throw new HttpError(400, "Você não pode desativar nem tirar o perfil de administrador da sua própria conta.")
  }
  const hash = dados.senha ? await bcrypt.hash(validarSenha(dados.senha), 12) : null
  return withTransaction(async (client) => {
    const { rows: [u] } = await client.query("SELECT id FROM app_users WHERE id = $1", [id])
    if (!u) throw new HttpError(404, "Usuário não encontrado.")
    const sets: string[] = []
    const vals: unknown[] = []
    const add = (col: string, v: unknown) => {
      vals.push(v)
      sets.push(`${col} = $${vals.length}`)
    }
    if (dados.nome !== undefined) {
      if (!String(dados.nome).trim()) throw new HttpError(400, "Informe o nome.")
      add("nome", String(dados.nome).trim())
    }
    if (dados.role !== undefined) add("role", dados.role === "admin" ? "admin" : "user")
    if (dados.ativo !== undefined) add("ativo", !!dados.ativo)
    if (hash) add("senha_hash", hash)
    if (sets.length) {
      vals.push(id)
      await client.query(`UPDATE app_users SET ${sets.join(", ")}, updated_at = now() WHERE id = $${vals.length}`, vals)
    }
    // Sempre deve sobrar um administrador ativo
    const { rows: [adm] } = await client.query("SELECT count(*)::int AS n FROM app_users WHERE role = 'admin' AND ativo")
    if (!adm.n) throw new HttpError(400, "O sistema precisa de pelo menos um administrador ativo.")
    if (dados.empresaIds !== undefined) await definirEmpresas(client, id, dados.empresaIds)
  })
}

export async function trocarPropriaSenha(userId: string, atual: string, nova: string) {
  const [u] = await query<{ senha_hash: string }>("SELECT senha_hash FROM app_users WHERE id = $1", [userId])
  if (!u || !(await bcrypt.compare(String(atual ?? ""), u.senha_hash))) throw new HttpError(400, "A senha atual não confere.")
  const senha = validarSenha(nova)
  if (senha === atual) throw new HttpError(400, "A nova senha precisa ser diferente da atual.")
  await query("UPDATE app_users SET senha_hash = $1, updated_at = now() WHERE id = $2", [await bcrypt.hash(senha, 12), userId])
}
