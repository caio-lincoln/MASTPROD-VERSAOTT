"use client"

import { useState, useMemo, useEffect } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Plus, Search, Eye, Edit, Trash2, Building2, Download, CloudDownload } from "lucide-react"
import { cn } from "@/lib/utils"
import { EmployeeModal } from "@/components/employee-modal"
import { EmployeeDetailsModal } from "@/components/employee-details-modal"
import { EmployeeCancelModal } from "@/components/employee-cancel-modal"
import EsocialImportModal from "@/components/esocial-import-modal"
import { EsocialBuscaTrabalhadorModal } from "@/components/esocial-busca-trabalhador-modal"
import { Pagination } from "@/components/pagination"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { db } from "@/lib/data-client"
import { DashboardHeader, StatusBadge } from "@/components/visual-components"

type EmployeeRow = {
  id: string
  nome: string
  email: string | null
  telefone: string | null
  cargo: string | null
  departamento: string | null
  status: "ativo" | "inativo" | "cancelado"
  empresa_id: string
  cpf: string
  data_admissao: string | null
  data_nascimento: string | null
  matricula_esocial: string | null
  endereco: string | null
}

type CompanyRow = { id: string; razao_social: string }

const mapear = (f: EmployeeRow) => ({
  id: f.id,
  name: f.nome,
  email: f.email || "",
  phone: f.telefone || "",
  position: f.cargo || "",
  department: f.departamento || "",
  status: f.status === "ativo" ? "Ativo" : f.status === "inativo" ? "Inativo" : "Cancelado",
  companyId: f.empresa_id,
  cpf: f.cpf,
  admission: f.data_admissao || "",
  matricula: f.matricula_esocial || "",
  birthDate: f.data_nascimento || "",
  address: f.endereco || "",
})

const fmtCpf = (cpf: string) => {
  const d = String(cpf || "").replace(/\D/g, "")
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf
}
const fmtData = (d: string) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—")
const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

const ITEMS_PER_PAGE = 25

export default function EmployeesPage() {
  const [search, setSearch] = useState("")
  const [companyFilter, setCompanyFilter] = useState<string>("all")
  const [statusFilter, setStatusFilter] = useState<"Ativo" | "Inativo" | "todos">("Ativo")
  const [modalOpen, setModalOpen] = useState(false)
  const [employees, setEmployees] = useState<any[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [viewingEmployee, setViewingEmployee] = useState<any | null>(null)
  const [editingEmployee, setEditingEmployee] = useState<any | null>(null)
  const [cancelingEmployee, setCancelingEmployee] = useState<any | null>(null)
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [buscandoEsocial, setBuscandoEsocial] = useState<any | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  // Atalhos: ?importar=1 abre a importação; ?busca=nome vem da busca rápida (inclui inativos)
  const parametros = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  useEffect(() => {
    const busca = parametros.get("busca")
    const importar = parametros.get("importar")
    if (busca) {
      setSearch(busca)
      setStatusFilter("todos")
      setCurrentPage(1)
    }
    if (importar) setImportOpen(true)
    if (busca || importar) router.replace(pathname, { scroll: false })
  }, [parametros, pathname, router])

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      setError(null)
      const { data: empresas } = await db.from("empresas").select("id, razao_social")
      setCompanies((empresas as CompanyRow[]).map((e) => ({ id: e.id, name: e.razao_social })))
      const { data: funcionarios } = await db.from("funcionarios").select("*").order("nome")
      const mapped = (funcionarios as EmployeeRow[]).map(mapear)
      setEmployees(mapped)
      setLoading(false)
    }
    load()
  }, [reloadKey])

  const filteredEmployees = useMemo(() => {
    const q = normalizar(search.trim())
    const qDigitos = search.replace(/\D/g, "")
    return employees.filter((e) => {
      const matchesSearch =
        !q ||
        normalizar(e.name).includes(q) ||
        normalizar(e.position).includes(q) ||
        normalizar(e.matricula).includes(q) ||
        (qDigitos.length >= 3 && String(e.cpf).includes(qDigitos))
      const matchesCompany = companyFilter === "all" || e.companyId === companyFilter
      const matchesStatus = statusFilter === "todos" || e.status === statusFilter
      return matchesSearch && matchesCompany && matchesStatus
    })
  }, [employees, search, companyFilter, statusFilter])

  const contagem = useMemo(() => {
    const base = employees.filter((e) => companyFilter === "all" || e.companyId === companyFilter)
    return {
      Ativo: base.filter((e) => e.status === "Ativo").length,
      Inativo: base.filter((e) => e.status === "Inativo").length,
      todos: base.length,
    }
  }, [employees, companyFilter])

  const totalPages = Math.ceil(filteredEmployees.length / ITEMS_PER_PAGE)

  const paginatedEmployees = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
    return filteredEmployees.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [filteredEmployees, currentPage])

  const handleSearch = (value: string) => {
    setSearch(value)
    setCurrentPage(1)
  }

  const handleCompanyFilter = (value: string) => {
    setCompanyFilter(value)
    setCurrentPage(1)
  }

  const handleCreateEmployee = async (data: any) => {
    await db.from("funcionarios").insert({
      nome: data.name,
      email: data.email,
      telefone: data.phone,
      cargo: data.position,
      departamento: data.department,
      status: "ativo",
      empresa_id: data.companyId,
      cpf: data.cpf,
      matricula_esocial: data.matricula || null,
      data_admissao: data.admission,
      data_nascimento: data.birthDate,
      endereco: data.address,
    })
    setModalOpen(false)
    const { data: funcionarios } = await db.from("funcionarios").select("*").order("nome")
    const mapped = (funcionarios as EmployeeRow[]).map(mapear)
    setEmployees(mapped)
  }

  const handleEditEmployee = async (data: any) => {
    if (!editingEmployee) return
    await db
      .from("funcionarios")
      .update({
        nome: data.name,
        email: data.email,
        telefone: data.phone,
        cargo: data.position,
        departamento: data.department,
        empresa_id: data.companyId,
        cpf: data.cpf,
        matricula_esocial: data.matricula || null,
        data_admissao: data.admission,
        data_nascimento: data.birthDate,
        endereco: data.address,
      })
      .eq("id", editingEmployee.id)
    setEditingEmployee(null)
    const { data: funcionarios } = await db.from("funcionarios").select("*").order("nome")
    const mapped = (funcionarios as EmployeeRow[]).map(mapear)
    setEmployees(mapped)
  }

  const handleCancelEmployee = async (reason: string) => {
    if (!cancelingEmployee) return
    await db.from("funcionarios").update({ status: "cancelado" }).eq("id", cancelingEmployee.id)
    setCancelingEmployee(null)
    const { data: funcionarios } = await db.from("funcionarios").select("*").order("nome")
    const mapped = (funcionarios as EmployeeRow[]).map(mapear)
    setEmployees(mapped)
  }

  const getCompanyName = (companyId: string) => {
    return companies.find((c) => c.id === companyId)?.name || "N/A"
  }

  return (
    <div className="space-y-6">
      <DashboardHeader title="Funcionários" subtitle="Trabalhadores da empresa, com vínculos e matrículas vindos do eSocial.">
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Download className="w-4 h-4" />
          Importar do eSocial
        </Button>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="w-4 h-4" />
          Novo funcionário
        </Button>
      </DashboardHeader>

      <div className="bg-card border border-border rounded-xl shadow-card overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col lg:flex-row gap-3 lg:items-center">
          <div className="inline-flex rounded-lg bg-muted p-1 shrink-0">
            {([
              ["Ativo", "Ativos"],
              ["Inativo", "Inativos"],
              ["todos", "Todos"],
            ] as const).map(([v, rotulo]) => (
              <button
                key={v}
                onClick={() => {
                  setStatusFilter(v)
                  setCurrentPage(1)
                }}
                className={cn(
                  "px-3 h-8 rounded-md text-sm transition-colors",
                  statusFilter === v ? "bg-card text-foreground font-medium shadow-card" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {rotulo} <span className="tabular-nums text-muted-foreground">{contagem[v]}</span>
              </button>
            ))}
          </div>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, CPF, matrícula ou cargo"
              value={search}
              onChange={(e) => handleSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {companies.length > 1 && (
            <Select value={companyFilter} onValueChange={handleCompanyFilter}>
              <SelectTrigger className="w-full lg:w-[260px]">
                <Building2 className="w-4 h-4 text-muted-foreground" />
                <SelectValue placeholder="Filtrar por empresa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as empresas</SelectItem>
                {companies.map((company) => (
                  <SelectItem key={company.id} value={company.id}>
                    {company.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {loading ? (
          <p className="px-6 py-16 text-center text-sm text-muted-foreground">Carregando funcionários…</p>
        ) : !filteredEmployees.length ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">Nenhum funcionário encontrado</p>
            <p className="text-sm text-muted-foreground mt-1">
              {employees.length ? "Ajuste a busca ou os filtros." : "Importe os trabalhadores a partir dos arquivos baixados do eSocial."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-xs uppercase tracking-[0.04em] text-muted-foreground bg-muted/60">
                  <th className="px-5 py-3 font-medium">Nome</th>
                  <th className="px-3 py-3 font-medium">CPF</th>
                  <th className="px-3 py-3 font-medium">Matrícula</th>
                  <th className="px-3 py-3 font-medium">Cargo</th>
                  {companies.length > 1 && <th className="px-3 py-3 font-medium">Empresa</th>}
                  <th className="px-3 py-3 font-medium">Admissão</th>
                  <th className="px-3 py-3 font-medium">Situação</th>
                  <th className="px-5 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedEmployees.map((employee) => (
                  <tr key={employee.id} className="hover:bg-muted/40">
                    <td className="px-5 py-3">
                      <button onClick={() => setViewingEmployee(employee)} className="font-medium text-foreground hover:text-brand-strong text-left">
                        {employee.name}
                      </button>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">{fmtCpf(employee.cpf)}</td>
                    <td className="px-3 py-3 text-foreground">{employee.matricula || "—"}</td>
                    <td className="px-3 py-3 text-muted-foreground max-w-[220px] truncate" title={employee.position}>
                      {employee.position || "—"}
                    </td>
                    {companies.length > 1 && (
                      <td className="px-3 py-3 text-muted-foreground max-w-[200px] truncate">{getCompanyName(employee.companyId)}</td>
                    )}
                    <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">{fmtData(employee.admission)}</td>
                    <td className="px-3 py-3">
                      <StatusBadge status={employee.status} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" title="Detalhes" aria-label="Detalhes" onClick={() => setViewingEmployee(employee)}>
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Buscar no eSocial"
                          aria-label="Buscar no eSocial"
                          onClick={() => setBuscandoEsocial(employee)}
                        >
                          <CloudDownload className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Editar"
                          aria-label="Editar"
                          onClick={() => {
                            setEditingEmployee(employee)
                            setModalOpen(true)
                          }}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                        {employee.status !== "Cancelado" && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Inativar"
                            aria-label="Inativar"
                            className="hover:text-destructive hover:bg-destructive/8"
                            onClick={() => setCancelingEmployee(employee)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filteredEmployees.length > ITEMS_PER_PAGE && (
          <div className="px-5 py-3 border-t border-border">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              itemsPerPage={ITEMS_PER_PAGE}
              totalItems={filteredEmployees.length}
            />
          </div>
        )}
      </div>

      <EsocialImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => setReloadKey((k) => k + 1)}
      />

      <EsocialBuscaTrabalhadorModal
        open={!!buscandoEsocial}
        onOpenChange={(open) => !open && setBuscandoEsocial(null)}
        employee={buscandoEsocial}
        onImported={() => setReloadKey((k) => k + 1)}
      />

      <EmployeeModal
        open={modalOpen || !!editingEmployee}
        onOpenChange={(open) => {
          if (!open) {
            setModalOpen(false)
            setEditingEmployee(null)
          }
        }}
        onSubmit={editingEmployee ? handleEditEmployee : handleCreateEmployee}
        initialData={editingEmployee}
        mode={editingEmployee ? "edit" : "create"}
        companies={companies}
      />

      <EmployeeDetailsModal
        open={!!viewingEmployee}
        onOpenChange={(open) => !open && setViewingEmployee(null)}
        employee={viewingEmployee}
        companyName={viewingEmployee ? getCompanyName(viewingEmployee.companyId) : ""}
      />

      <EmployeeCancelModal
        open={!!cancelingEmployee}
        onOpenChange={(open) => !open && setCancelingEmployee(null)}
        onConfirm={handleCancelEmployee}
        employeeName={cancelingEmployee?.name ?? ""}
      />
    </div>
  )
}
