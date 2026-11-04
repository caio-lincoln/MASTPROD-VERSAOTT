"use client"

import type React from "react"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { getCurrentUser, signOut } from "@/lib/auth-client"
import { Sidebar, itemAtivo, type EmpresaResumo } from "@/components/sidebar"
import { LogOut, Menu, KeyRound, UserCog, ChevronDown } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, RODAPE_FORM } from "@/components/ui/modal"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const CHAVE_ULTIMA = "mp_empresa"

function lerUltima(): string | null {
  try {
    return localStorage.getItem(CHAVE_ULTIMA)
  } catch {
    return null
  }
}

/**
 * Estrutura das telas logadas: menu lateral com seletor de empresa, cabeçalho e conteúdo.
 * Dentro de /empresa/[id] a empresa vem da rota (já conferida no servidor); nas telas gerais
 * o menu aponta para a última empresa usada.
 */
export function AppShell({ empresa, children }: { empresa?: EmpresaResumo | null; children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<{ name: string; email: string; role: "admin" | "user" } | null>(null)
  const [trocarSenha, setTrocarSenha] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [menuAberto, setMenuAberto] = useState(false)
  const [empresas, setEmpresas] = useState<EmpresaResumo[]>(empresa ? [empresa] : [])
  const [ultimaId, setUltimaId] = useState<string | null>(null)

  useEffect(() => {
    const checkUser = async () => {
      try {
        const current = await getCurrentUser()
        if (!current) {
          router.push("/login")
          return
        }
        setUser({ name: current.nome || "Usuário", email: current.email, role: current.role })
      } catch (error) {
        console.error("Error checking session:", error)
        router.push("/login")
      } finally {
        setIsLoading(false)
      }
    }
    checkUser()
    fetch("/api/empresas")
      .then((r) => (r.ok ? r.json() : { empresas: [] }))
      .then((b) => setEmpresas(b.empresas ?? []))
      .catch(() => {})
    setUltimaId(lerUltima())
  }, [router])

  // Lembra a empresa em uso (atalhos das telas gerais e redirecionamento das rotas antigas)
  useEffect(() => {
    if (!empresa) return
    try {
      localStorage.setItem(CHAVE_ULTIMA, empresa.id)
    } catch {}
    document.cookie = `${CHAVE_ULTIMA}=${empresa.id}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
  }, [empresa])

  const handleLogout = async () => {
    await signOut()
    router.push("/login")
  }

  if (isLoading) {
    return <div className="h-screen w-screen flex items-center justify-center bg-background text-muted-foreground text-sm">Carregando…</div>
  }
  if (!user) return null

  // Empresa do menu: a da rota; nas telas gerais, a última usada (ou a única)
  const empresaMenu =
    empresa ?? empresas.find((e) => e.id === ultimaId) ?? (empresas.length === 1 ? empresas[0] : null)

  const atual = itemAtivo(pathname, empresaMenu?.id ?? null)
  const iniciais = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("")

  return (
    <div className="app-shell flex h-screen bg-background overflow-hidden">
      <Sidebar empresas={empresas} empresaAtual={empresaMenu} isAdmin={user.role === "admin"} mobileOpen={menuAberto} onMobileClose={() => setMenuAberto(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-16 shrink-0 bg-card/80 backdrop-blur border-b border-border px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <Button variant="ghost" size="icon" className="lg:hidden -ml-2 shrink-0" aria-label="Abrir menu" onClick={() => setMenuAberto(true)}>
            <Menu className="w-5 h-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground truncate">
              {atual?.label ?? "MASTPROD SST"}
              {empresa && <span className="font-normal text-muted-foreground"> · {empresa.razao_social}</span>}
            </p>
            {atual?.description && <p className="text-xs text-muted-foreground truncate hidden sm:block">{atual.description}</p>}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-3 rounded-lg pl-2 pr-1 sm:pl-3 py-1 hover:bg-accent transition-colors" aria-label="Minha conta">
                <span className="text-right hidden sm:block leading-tight">
                  <span className="block text-sm font-medium text-foreground">{user.name}</span>
                  <span className="block text-xs text-muted-foreground">{user.email}</span>
                </span>
                <span className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-semibold">
                  {iniciais || "U"}
                </span>
                <ChevronDown className="w-4 h-4 text-muted-foreground hidden sm:block" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <span className="block text-sm font-medium text-foreground truncate">{user.name}</span>
                <span className="block text-xs text-muted-foreground truncate">{user.email}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setTrocarSenha(true)}>
                <KeyRound className="w-4 h-4" /> Trocar minha senha
              </DropdownMenuItem>
              {user.role === "admin" && (
                <DropdownMenuItem onClick={() => router.push("/dashboard/usuarios")}>
                  <UserCog className="w-4 h-4" /> Usuários e acessos
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                <LogOut className="w-4 h-4" /> Sair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <TrocarSenha aberto={trocarSenha} onFechar={() => setTrocarSenha(false)} />

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 sm:py-8">{children}</div>
        </main>
      </div>
    </div>
  )
}

function TrocarSenha({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const [atual, setAtual] = useState("")
  const [nova, setNova] = useState("")
  const [confirma, setConfirma] = useState("")
  const [salvando, setSalvando] = useState(false)

  const fechar = () => {
    if (salvando) return
    setAtual("")
    setNova("")
    setConfirma("")
    onFechar()
  }

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (nova !== confirma) return toast.error("A confirmação não confere com a nova senha.")
    setSalvando(true)
    try {
      const res = await fetch("/api/auth/senha", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ atual, nova }) })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error?.message || "Não foi possível trocar a senha.")
      toast.success("Senha alterada. Use a nova senha no próximo acesso.")
      setSalvando(false)
      fechar()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao trocar a senha.")
      setSalvando(false)
    }
  }

  return (
    <Modal open={aberto} onOpenChange={(o) => !o && fechar()} size="sm" icon={KeyRound} tone="brand" title="Trocar minha senha">
      <form onSubmit={salvar} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="s-atual">Senha atual</Label>
          <Input id="s-atual" type="password" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-nova">Nova senha</Label>
          <Input id="s-nova" type="password" autoComplete="new-password" minLength={8} value={nova} onChange={(e) => setNova(e.target.value)} required placeholder="Mínimo de 8 caracteres" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-conf">Confirme a nova senha</Label>
          <Input id="s-conf" type="password" autoComplete="new-password" minLength={8} value={confirma} onChange={(e) => setConfirma(e.target.value)} required />
        </div>
        <div className={RODAPE_FORM}>
          <Button type="button" variant="outline" onClick={fechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando}>
            {salvando ? "Salvando…" : "Trocar senha"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
