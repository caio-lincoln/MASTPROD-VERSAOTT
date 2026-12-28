import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE, verifySessionToken } from "@/lib/server/session"

// Rotas de API que não exigem login
const PUBLIC_API = ["/api/auth/login", "/api/auth/logout", "/api/uptimerobot"]

// Telas que passaram a ficar dentro da área de cada empresa (/empresa/[id]/...)
const ROTAS_ANTIGAS: Record<string, string> = {
  "/dashboard/employees": "funcionarios",
  "/dashboard/esocial": "eventos",
  "/dashboard/sst-cadastros": "ambientes",
  "/dashboard/risks": "riscos",
  "/dashboard/ppe": "epis",
  "/dashboard/trainings": "treinamentos",
  "/dashboard/library": "biblioteca",
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (PUBLIC_API.some((p) => pathname.startsWith(p))) {
    return NextResponse.next()
  }

  const user = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value)
  if (user) {
    // Endereços antigos: leva para a mesma tela na última empresa usada (o acesso é conferido lá)
    const nova = ROTAS_ANTIGAS[pathname.replace(/\/$/, "")]
    if (nova) {
      const ultima = req.cookies.get("mp_empresa")?.value
      const destino = ultima && UUID.test(ultima) ? `/empresa/${ultima}/${nova}` : "/dashboard"
      return NextResponse.redirect(new URL(destino, req.url))
    }
    return NextResponse.next()
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: { message: "Sessão expirada. Faça login novamente." } }, { status: 401 })
  }
  const loginUrl = new URL("/login", req.url)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  // A importação recebe arquivos grandes; fica fora do proxy (que limita o corpo da requisição)
  // e valida a sessão na própria rota.
  matcher: ["/dashboard/:path*", "/empresa/:path*", "/api/((?!esocial/import).*)"],
}
