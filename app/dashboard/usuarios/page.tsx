"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { Plus, UserCog, KeyRound, ShieldCheck, User as UserIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Modal, ModalNotice, RODAPE_FORM } from "@/components/ui/modal"
import { DashboardHeader, StatusBadge } from "@/components/visual-components"
import { Choice } from "@/components/esocial-form-parts"
import { getCurrentUser } from "@/lib/auth-client"
import { cn } from "@/lib/utils"
import { ESCRITORIO_UNICO, NOVOS_USUARIOS_BLOQUEADOS } from "@/lib/plataforma"

interface Usuario {
  id: string
  email: string
  nome: string
  role: "admin" | "user"
  ativo: boolean
  created_at: string
  empresa_ids: string[]
}

interface Empresa {
  id: string
  razao_social: string
  cnpj: string
}

type Form = { id?: string; email: string; nome: string; senha: string; role: "admin" | "user"; ativo: boolean; empresaIds: string[] }
const VAZIO: Form = { email: "", nome: "", senha: "", role: "user", ativo: true, empresaIds: [] }

async function api(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error?.message || "Não foi possível salvar.")
  return data
}

export default function UsuariosPage() {
  const [eu, setEu] = useState<{ id: string; role: string } | null>(null)
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [carregando, setCarregando] = useState(true)
  const [form, setForm] = useState<Form | null>(null)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    const [u, e] = await Promise.all([
      fetch("/api/usuarios").then((r) => (r.ok ? r.json() : { usuarios: [] })),
      fetch("/api/empresas").then((r) => (r.ok ? r.json() : { empresas: [] })),
    ])
    setUsuarios(u.usuarios ?? [])
    setEmpresas(e.empresas ?? [])
    setCarregando(false)
  }, [])

  useEffect(() => {
    getCurrentUser().then((u) => setEu(u ? { id: u.id, role: u.role } : null))
    carregar()
  }, [carregar])

  const salvar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!form) return
    setSalvando(true)
    try {
      if (form.id) {
        await api(`/api/usuarios/${form.id}`, "PATCH", {
          nome: form.nome,
          role: form.role,
          ativo: form.ativo,
          senha: form.senha || undefined,
          empresaIds: form.role === "user" ? form.empresaIds : [],
        })
        toast.success(form.senha ? "Usuário atualizado e senha redefinida." : "Usuário atualizado.")
      } else {
        await api("/api/usuarios", "POST", { email: form.email, nome: form.nome, senha: form.senha, role: form.role, empresaIds: form.empresaIds })
        toast.success("Usuário criado. Envie o e-mail e a senha para a pessoa.")
      }
      setForm(null)
      await carregar()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar.")
    } finally {
      setSalvando(false)
    }
  }

  if (eu && eu.role !== "admin") {
    return (
      <div className="space-y-6">
        <DashboardHeader title="Usuários" />
        <ModalNotice tone="warning" title="Apenas administradores">
          Peça a um administrador para criar ou alterar usuários. Sua própria senha você troca no menu do seu nome, no topo da tela.
        </ModalNotice>
      </div>
    )
  }

  const nomeEmpresa = (id: string) => empresas.find((e) => e.id === id)?.razao_social ?? "—"

  return (
    <div className="space-y-6">
      <DashboardHeader title="Usuários" subtitle={ESCRITORIO_UNICO ? "Quem da equipe acessa a plataforma." : "Quem acessa a plataforma e quais empresas cada pessoa pode ver."}>
        {!NOVOS_USUARIOS_BLOQUEADOS && (
          <Button onClick={() => setForm({ ...VAZIO })}>
            <Plus className="w-4 h-4" /> Novo usuário
          </Button>
        )}
      </DashboardHeader>

      {NOVOS_USUARIOS_BLOQUEADOS && (
        <ModalNotice tone="info" title="Novos cadastros bloqueados">
          A plataforma é de uso exclusivo da equipe. Você pode editar, trocar a senha e desativar as contas abaixo, mas não
          criar novas.
        </ModalNotice>
      )}

      <section className="bg-card border border-border rounded-xl shadow-card overflow-hidden">
        {carregando ? (
          <p className="px-6 py-12 text-center text-sm text-muted-foreground">Carregando…</p>
        ) : (
          <ul className="divide-y divide-border">
            {usuarios.map((u) => (
              <li key={u.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0", u.role === "admin" ? "bg-brand-soft text-brand-strong" : "bg-muted text-muted-foreground")}>
                    {u.role === "admin" ? <ShieldCheck className="w-5 h-5" /> : <UserIcon className="w-5 h-5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {u.nome} {u.id === eu?.id && <span className="text-xs text-muted-foreground font-normal">(você)</span>}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {u.role === "admin"
                        ? "Administrador: todas as empresas e gestão de usuários"
                        : ESCRITORIO_UNICO
                          ? "Engenheiro: todas as empresas"
                          : u.empresa_ids.length
                          ? `Usuário · ${u.empresa_ids.map(nomeEmpresa).join(", ")}`
                          : "Usuário · nenhuma empresa liberada"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 sm:justify-end">
                  <StatusBadge status={u.ativo ? "Ativo" : "Inativo"} />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setForm({ id: u.id, email: u.email, nome: u.nome, senha: "", role: u.role, ativo: u.ativo, empresaIds: u.empresa_ids })}
                  >
                    <UserCog className="w-3.5 h-3.5" /> Editar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal
        open={!!form}
        onOpenChange={(o) => !o && !salvando && setForm(null)}
        size="md"
        icon={form?.id ? UserCog : Plus}
        tone="brand"
        title={form?.id ? "Editar usuário" : "Novo usuário"}
        description={form?.id ? form.email : "A pessoa entra com este e-mail e a senha definida aqui, e pode trocar a senha depois."}
      >
        {form && (
          <form onSubmit={salvar} className="space-y-4">
            {!form.id && (
              <div className="space-y-2">
                <Label htmlFor="u-email">E-mail *</Label>
                <Input id="u-email" type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="u-nome">Nome *</Label>
              <Input id="u-nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="u-senha">{form.id ? "Nova senha (deixe em branco para manter)" : "Senha inicial *"}</Label>
              <Input
                id="u-senha"
                type="password"
                autoComplete="new-password"
                value={form.senha}
                onChange={(e) => setForm({ ...form, senha: e.target.value })}
                minLength={form.id && !form.senha ? undefined : 8}
                required={!form.id}
                placeholder="Mínimo de 8 caracteres"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Perfil</Label>
                <Choice
                  value={form.role}
                  onChange={(v) => setForm({ ...form, role: v as "admin" | "user" })}
                  options={[
                    ["user", ESCRITORIO_UNICO ? "Engenheiro (todas as empresas)" : "Usuário (empresas escolhidas)"],
                    ["admin", "Administrador (tudo, inclusive usuários)"],
                  ]}
                />
              </div>
              {form.id && (
                <div className="space-y-2">
                  <Label>Situação</Label>
                  <Choice
                    value={form.ativo ? "1" : "0"}
                    onChange={(v) => setForm({ ...form, ativo: v === "1" })}
                    options={[
                      ["1", "Ativo"],
                      ["0", "Inativo (sem acesso)"],
                    ]}
                  />
                </div>
              )}
            </div>
            {form.role === "user" && !ESCRITORIO_UNICO && (
              <div className="space-y-2">
                <Label>Empresas que pode acessar</Label>
                <ul className="rounded-lg border border-border divide-y divide-border max-h-56 overflow-y-auto">
                  {empresas.map((e) => (
                    <li key={e.id}>
                      <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer">
                        <Checkbox
                          checked={form.empresaIds.includes(e.id)}
                          onCheckedChange={(v) =>
                            setForm({ ...form, empresaIds: v ? [...form.empresaIds, e.id] : form.empresaIds.filter((x) => x !== e.id) })
                          }
                        />
                        <span className="min-w-0">
                          <span className="block text-sm text-foreground truncate">{e.razao_social}</span>
                          <span className="block text-xs text-muted-foreground">CNPJ {e.cnpj}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                  {!empresas.length && <li className="px-3 py-3 text-sm text-muted-foreground">Nenhuma empresa cadastrada.</li>}
                </ul>
              </div>
            )}
            <div className={RODAPE_FORM}>
              <Button type="button" variant="outline" onClick={() => setForm(null)} disabled={salvando}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando ? "Salvando…" : form.id ? "Salvar alterações" : "Criar usuário"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

