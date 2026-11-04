"use client"

import type React from "react"

import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { getCurrentUser, signOut } from "@/lib/auth-client"
import { Sidebar, itemAtivo } from "@/components/sidebar"
import { LogOut, Menu } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<{ name: string; email: string } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [menuAberto, setMenuAberto] = useState(false)

  useEffect(() => {
    const checkUser = async () => {
      try {
        const current = await getCurrentUser()
        if (!current) {
          router.push("/login")
          return
        }
        setUser({ name: current.nome || "Usuário", email: current.email })
      } catch (error) {
        console.error("Error checking session:", error)
        router.push("/login")
      } finally {
        setIsLoading(false)
      }
    }
    checkUser()
  }, [router])

  const handleLogout = async () => {
    await signOut()
    router.push("/login")
  }

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background text-muted-foreground text-sm">
        Carregando…
      </div>
    )
  }

  if (!user) return null

  const atual = itemAtivo(pathname)
  const iniciais = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("")

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar mobileOpen={menuAberto} onMobileClose={() => setMenuAberto(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 shrink-0 bg-card/80 backdrop-blur border-b border-border px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <Button variant="ghost" size="icon" className="lg:hidden -ml-2 shrink-0" aria-label="Abrir menu" onClick={() => setMenuAberto(true)}>
            <Menu className="w-5 h-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground truncate">{atual?.label ?? "MASTPROD SST"}</p>
            {atual?.description && <p className="text-xs text-muted-foreground truncate hidden sm:block">{atual.description}</p>}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-3 sm:pl-3 pr-1">
              <div className="text-right hidden sm:block leading-tight">
                <p className="text-sm font-medium text-foreground">{user.name}</p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
              </div>
              <div className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-semibold">
                {iniciais || "U"}
              </div>
            </div>
            <Button
              onClick={handleLogout}
              variant="ghost"
              size="icon"
              aria-label="Sair"
              title="Sair"
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 sm:py-8">{children}</div>
        </main>
      </div>
    </div>
  )
}
