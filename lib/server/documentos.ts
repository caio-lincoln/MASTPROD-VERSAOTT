import "server-only"
import { getPool, query, queryOne, type Conexao } from "@/lib/server/db"
import { HttpError } from "@/lib/server/access"
import { CATALOGO, tipoDocumento, type Bloco, type Secao } from "@/lib/documentos/catalogo"
import { cargosDaEmpresa, chaveCargo, listarGhes } from "@/lib/server/ghe"

export interface Documento {
  id: string
  empresa_id: string
  tipo: string
  titulo: string
  versao: number
  status: "rascunho" | "emitido"
  data_emissao: string | null
  validade: string | null
  responsavel_nome: string | null
  responsavel_registro: string | null
  secoes: Secao[]
  quadros: Quadros | null
  created_at: string
  updated_at: string
}

const COLS = `id, empresa_id, tipo, titulo, versao, status, data_emissao::text, validade::text,
  responsavel_nome, responsavel_registro, secoes, quadros, created_at, updated_at`

export type Situacao = "nao_criado" | "rascunho" | "emitido" | "vencendo" | "vencido"

/** Situação de cada tipo do catálogo: a versão mais recente manda. */
export async function resumoDocumentos(empresaId: string) {
  const ultimos = await query<Documento>(
    `SELECT DISTINCT ON (tipo) ${COLS} FROM documentos_sst WHERE empresa_id = $1 ORDER BY tipo, versao DESC`,
    [empresaId]
  )
  const emitidos = await query<{ tipo: string; validade: string | null; data_emissao: string | null }>(
    `SELECT DISTINCT ON (tipo) tipo, validade::text, data_emissao::text FROM documentos_sst
      WHERE empresa_id = $1 AND status = 'emitido' ORDER BY tipo, versao DESC`,
    [empresaId]
  )
  const hoje = new Date().toISOString().slice(0, 10)
  const em30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)

  return CATALOGO.map((t) => {
    const ultimo = ultimos.find((d) => d.tipo === t.chave) ?? null
    const emitido = emitidos.find((d) => d.tipo === t.chave) ?? null
    let situacao: Situacao = "nao_criado"
    if (emitido) {
      situacao = emitido.validade && emitido.validade < hoje ? "vencido" : emitido.validade && emitido.validade <= em30 ? "vencendo" : "emitido"
    } else if (ultimo) situacao = "rascunho"
    return {
      tipo: t,
      situacao,
      versao: ultimo?.versao ?? null,
      rascunhoAberto: ultimo?.status === "rascunho",
      atualizadoEm: ultimo?.updated_at ?? null,
      validade: emitido?.validade ?? null,
    }
  })
}

export async function listarVersoes(empresaId: string, tipo: string) {
  return query<Documento>(`SELECT ${COLS} FROM documentos_sst WHERE empresa_id = $1 AND tipo = $2 ORDER BY versao DESC`, [empresaId, tipo])
}

export async function carregarDocumento(id: string) {
  return queryOne<Documento>(`SELECT ${COLS} FROM documentos_sst WHERE id = $1`, [id])
}

/** Novo rascunho: copia o texto da última versão; sem versão anterior, usa o modelo do catálogo. */
export async function criarDocumento(
  userId: string,
  empresaId: string,
  tipo: string,
  opcoes: { db?: Conexao; ajustarSecoes?: (secoes: Secao[]) => Secao[] } = {}
): Promise<Documento | null> {
  const db = opcoes.db ?? getPool()
  const queryOne = async (sql: string, params: unknown[]) => (await db.query(sql, params)).rows[0] ?? null
  const t = tipoDocumento(tipo)
  if (!t || t.link) throw new HttpError(400, "Tipo de documento inválido.")
  const aberto = await queryOne("SELECT id FROM documentos_sst WHERE empresa_id = $1 AND tipo = $2 AND status = 'rascunho'", [empresaId, tipo])
  if (aberto) throw new HttpError(409, "Já existe um rascunho deste documento. Termine ou exclua o rascunho antes de criar outra versão.")

  const anterior = (await listarVersoes(empresaId, tipo))[0]
  // Sugere como responsável o primeiro responsável técnico cadastrado
  const resp = anterior
    ? null
    : await queryOne(
        "SELECT nome, ide_oc, nr_oc, uf_oc FROM responsaveis_registros_ambientais WHERE empresa_id = $1 AND ativo AND nome NOT LIKE 'Responsável CPF%' ORDER BY nome LIMIT 1",
        [empresaId]
      )
  const conselho = (c: string | null) => (c === "1" ? "CRM" : c === "4" ? "CREA" : "Registro")

  return queryOne(
    `INSERT INTO documentos_sst (empresa_id, tipo, titulo, versao, secoes, responsavel_nome, responsavel_registro, created_by)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8) RETURNING ${COLS}`,
    [
      empresaId,
      tipo,
      anterior?.titulo ?? `${t.sigla.replace(/ \(.*\)$/, "")} - ${t.nome}`,
      (anterior?.versao ?? 0) + 1,
      JSON.stringify((opcoes.ajustarSecoes ?? ((x: Secao[]) => x))(anterior?.secoes ?? t.secoes)),
      anterior?.responsavel_nome ?? resp?.nome ?? null,
      anterior?.responsavel_registro ?? (resp?.nr_oc ? `${conselho(resp.ide_oc)} ${resp.nr_oc}${resp.uf_oc ? `/${resp.uf_oc}` : ""}` : null),
      userId,
    ]
  )
}

export interface DocumentoInput {
  titulo: string
  responsavel_nome?: string | null
  responsavel_registro?: string | null
  data_emissao?: string | null
  validade?: string | null
  secoes: Secao[]
  /** true: emite (congela a versão) */
  emitir?: boolean
}

const DATA = /^\d{4}-\d{2}-\d{2}$/

export async function salvarDocumento(doc: Documento, input: DocumentoInput) {
  if (doc.status === "emitido") throw new HttpError(409, "Documento emitido não pode ser alterado. Crie uma nova versão.")
  const titulo = input.titulo?.trim()
  if (!titulo) throw new HttpError(422, "Informe o título.")
  if (!Array.isArray(input.secoes)) throw new HttpError(400, "Seções inválidas.")
  const secoes = input.secoes
    .filter((x) => x && typeof x.titulo === "string")
    .map((x) => ({ titulo: x.titulo.trim().slice(0, 200), texto: String(x.texto ?? "").slice(0, 50000) }))
    .filter((x) => x.titulo)
  for (const d of [input.data_emissao, input.validade]) if (d && !DATA.test(d)) throw new HttpError(422, "Data inválida.")

  let dataEmissao = input.data_emissao || null
  let validade = input.validade || null
  if (input.emitir) {
    const erros: string[] = []
    if (!input.responsavel_nome?.trim()) erros.push("Informe o responsável técnico.")
    if (!secoes.some((x) => x.texto.trim())) erros.push("Preencha ao menos uma seção.")
    if (erros.length) throw new HttpError(422, erros.join("\n"))
    dataEmissao ??= new Date().toISOString().slice(0, 10)
    const meses = tipoDocumento(doc.tipo)?.validadeMeses
    if (!validade && meses) {
      const d = new Date(`${dataEmissao}T12:00:00`)
      d.setMonth(d.getMonth() + meses)
      validade = d.toISOString().slice(0, 10)
    }
  }
  if (dataEmissao && validade && validade < dataEmissao) throw new HttpError(422, "A validade não pode ser anterior à emissão.")
  const quadros = input.emitir ? await dadosDosBlocos(doc.empresa_id, tipoDocumento(doc.tipo)?.blocos ?? []) : null

  return queryOne<Documento>(
    `UPDATE documentos_sst SET titulo=$1, responsavel_nome=$2, responsavel_registro=$3, data_emissao=$4, validade=$5,
            secoes=$6::jsonb, status=$7, quadros=$9::jsonb WHERE id=$8 AND status = 'rascunho' RETURNING ${COLS}`,
    [
      titulo,
      input.responsavel_nome?.trim() || null,
      input.responsavel_registro?.trim() || null,
      dataEmissao,
      validade,
      JSON.stringify(secoes),
      input.emitir ? "emitido" : "rascunho",
      doc.id,
      quadros ? JSON.stringify(quadros) : null,
    ]
  )
}

export async function excluirRascunho(doc: Documento) {
  if (doc.status !== "rascunho") throw new HttpError(409, "Só rascunhos podem ser excluídos.")
  await query("DELETE FROM documentos_sst WHERE id = $1 AND status = 'rascunho'", [doc.id])
}

// ---------------------------------------------------------------------------
// Quadros automáticos
// ---------------------------------------------------------------------------

export type Quadros = Awaited<ReturnType<typeof dadosDosBlocos>>

export async function dadosDosBlocos(empresaId: string, blocos: Bloco[]) {
  const quer = new Set(blocos)
  const empresa = await queryOne<{ razao_social: string; cnpj: string; cnae: string | null; endereco: string | null; cidade: string | null; estado: string | null; atividade_principal: string | null }>(
    "SELECT razao_social, cnpj, cnae, endereco, cidade, estado, atividade_principal FROM empresas WHERE id = $1",
    [empresaId]
  )
  if (!empresa) throw new HttpError(404, "Empresa não encontrada.")

  const cargos = quer.has("cargos") || quer.has("ghes") ? await cargosDaEmpresa(empresaId) : []

  const ghes = quer.has("ghes")
    ? await (async () => {
        const lista = await listarGhes(empresaId, true)
        const ambientes = await query<{ id: string; dsc_setor: string }>("SELECT id, dsc_setor FROM ambientes_trabalho WHERE empresa_id = $1", [empresaId])
        const porCargo = new Map(cargos.map((c) => [chaveCargo(c.cargo), c.total]))
        return lista.map((g) => ({
          nome: g.nome,
          setor: ambientes.find((a) => a.id === g.ambienteId)?.dsc_setor ?? "—",
          atividades: g.dscAtivDes,
          cargos: g.cargos,
          trabalhadores: g.cargos.reduce((s, c) => s + (porCargo.get(chaveCargo(c)) ?? 0), 0),
          agentes: g.agentes.map((a) => ({
            codigo: a.codAgNoc,
            descricao: a.dscAgNoc ?? null,
            avaliacao: a.tpAval === "1" ? `${String(a.intConc ?? "").replace(".", ",")} (quantitativa)` : a.tpAval === "2" ? "Qualitativa" : null,
            epc: a.utilizEPC === "2" ? (a.eficEpc === "S" ? "Eficaz" : "Não eficaz") : a.utilizEPC === "1" ? "Não adota" : null,
            epi: a.utilizEPI === "2" ? `${a.eficEpi === "S" ? "Eficaz" : "Não eficaz"}${a.epis?.length ? ` · CA ${a.epis.join(", ")}` : ""}` : a.utilizEPI === "1" ? "Não usa" : null,
          })),
        }))
      })()
    : []

  const riscos = quer.has("riscos")
    ? await query<{ nome_risco: string; tipo: string | null; setor: string | null; severidade: string | null; probabilidade: string | null; fonte_geradora: string | null; medidas_controle: string | null }>(
        `SELECT nome_risco, tipo, setor, severidade, probabilidade, fonte_geradora, medidas_controle
           FROM riscos_ocupacionais WHERE empresa_id = $1 AND status = 'ativo' ORDER BY setor NULLS LAST, nome_risco`,
        [empresaId]
      )
    : []

  const medicos = quer.has("medicos")
    ? await query<{ nome: string; crm: string; uf_crm: string; coordenador_pcmso: boolean; clinica: string | null }>(
        `SELECT m.nome, m.crm, m.uf_crm, m.coordenador_pcmso, c.nome AS clinica
           FROM medicos m LEFT JOIN clinicas c ON c.id = m.clinica_id
          WHERE m.empresa_id = $1 AND m.ativo ORDER BY m.coordenador_pcmso DESC, m.nome`,
        [empresaId]
      )
    : []

  const responsaveis = quer.has("responsaveis")
    ? await query<{ nome: string; cpf: string; ide_oc: string | null; nr_oc: string | null; uf_oc: string | null }>(
        "SELECT nome, cpf, ide_oc, nr_oc, uf_oc FROM responsaveis_registros_ambientais WHERE empresa_id = $1 AND ativo ORDER BY nome",
        [empresaId]
      )
    : []

  const epis = quer.has("epis")
    ? await query<{ nome: string; tipo_protecao: string | null; certificado_aprovacao: string | null; validade: string | null }>(
        "SELECT nome, tipo_protecao, certificado_aprovacao, validade::text FROM epis WHERE empresa_id = $1 AND status = 'ativo' ORDER BY nome",
        [empresaId]
      )
    : []

  return { empresa, ghes, riscos, medicos, responsaveis, cargos: quer.has("cargos") ? cargos : [], epis }
}
