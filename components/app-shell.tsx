"use client"

import type React from "react"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { getCurrentUser, signOut } from "@/lib/auth-client"
import { BrandLogo } from "@/components/brand-logo"
import { AbasDaArea, MenuCentral } from "@/components/navegacao/menu-central"
import { MenuCelular } from "@/components/navegacao/menu-celular"
import { SeletorEmpresa } from "@/components/navegacao/seletor-empresa"
import { BuscaRapida } from "@/components/navegacao/busca-rapida"
import type { Contadores, EmpresaResumo } from "@/lib/navegacao"
import { LogOut, Menu, KeyRound, UserCog, Search } from "lucide-react"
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
 * Estrutura das telas logadas: barra com empresa, busca e conta; menu central; conteúdo.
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
  const [buscaAberta, setBuscaAberta] = useState(false)
  const [contadores, setContadores] = useState<{ empresaId: string; valores: Contadores } | null>(null)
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

  // Empresa do menu: a da rota; nas telas gerais, a última usada (ou a única)
  const empresaMenu =
    empresa ?? empresas.find((e) => e.id === ultimaId) ?? (empresas.length === 1 ? empresas[0] : null)
  const empresaMenuId = empresaMenu?.id ?? null

  // Números do menu: atualizados a cada troca de tela ou de empresa
  useEffect(() => {
    if (!empresaMenuId) return
    const ctrl = new AbortController()
    fetch(`/api/empresas/${empresaMenuId}/resumo`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => b && setContadores({ empresaId: empresaMenuId, valores: b.contadores }))
      .catch(() => {})
    return () => ctrl.abort()
  }, [empresaMenuId, pathname])

  const abrirMenu = useCallback((v: boolean) => setMenuAberto(v), [])

  if (isLoading) {
    return <div className="h-screen w-screen flex items-center justify-center bg-background text-muted-foreground text-sm">Carregando…</div>
  }
  if (!user) return null

  const isAdmin = user.role === "admin"
  const numeros = contadores?.empresaId === empresaMenuId ? contadores.valores : null
  const iniciais = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("")

  return (
    <div className="app-shell flex h-dvh flex-col overflow-hidden bg-background">
      <header className="no-print relative z-40 shrink-0">
        <div className="bg-sidebar">
          <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center gap-2 px-3 sm:px-6 lg:gap-4 lg:px-8">
            <button
              className="shrink-0 rounded-lg p-2 text-sidebar-foreground outline-none hover:bg-sidebar-accent hover:text-white focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
              aria-label="Abrir menu"
              onClick={() => setMenuAberto(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/dashboard" aria-label="MASTPROD, todas as empresas" className="hidden shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring sm:block">
              <BrandLogo variant="white-short" width={126} height={29} />
            </Link>
            <span className="hidden h-6 w-px shrink-0 bg-sidebar-border sm:block" aria-hidden />
            <div className="flex min-w-0 flex-1">
              <SeletorEmpresa empresas={empresas} atual={empresaMenu} />
            </div>

            <button
              onClick={() => setBuscaAberta(true)}
              className="flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm text-sidebar-foreground outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-ring md:w-60 md:bg-sidebar-accent md:px-3"
              aria-label="Buscar tela, funcionário ou empresa"
            >
              <Search className="h-[18px] w-[18px] md:h-4 md:w-4" />
              <span className="hidden flex-1 text-left md:block">Buscar</span>
              <kbd className="hidden font-sans text-xs md:block">Ctrl K</kbd>
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-primary outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
                  aria-label={`Minha conta: ${user.name}`}
                >
                  {iniciais || "U"}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} className="w-60">
                <DropdownMenuLabel className="font-normal">
                  <span className="block text-sm font-medium text-foreground truncate">{user.name}</span>
                  <span className="block text-xs text-muted-foreground truncate">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setTrocarSenha(true)}>
                  <KeyRound className="w-4 h-4" /> Trocar minha senha
                </DropdownMenuItem>
                {isAdmin && (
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
          </div>
        </div>
        <div className="hidden border-b border-border bg-card lg:block">
          <MenuCentral empresa={empresaMenu} contadores={numeros} isAdmin={isAdmin} />
        </div>
      </header>

      <MenuCelular aberto={menuAberto} onAbertoChange={abrirMenu} empresa={empresaMenu} contadores={numeros} isAdmin={isAdmin} />
      <BuscaRapida aberta={buscaAberta} onAbertaChange={setBuscaAberta} empresa={empresaMenu} empresas={empresas} isAdmin={isAdmin} />
      <TrocarSenha aberto={trocarSenha} onFechar={() => setTrocarSenha(false)} />

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <AbasDaArea empresaId={empresaMenuId} isAdmin={isAdmin} />
          {children}
        </div>
      </main>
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
