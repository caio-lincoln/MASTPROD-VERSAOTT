import type { LinhaEmpresa } from "./server/painel"
import type { ItemAlerta } from "./server/alertas"

/**
 * O que falta resolver em uma empresa, do mais grave para o menos grave. Usado na visão
 * geral da empresa e na lista de todas as empresas.
 */

export type Gravidade = "critica" | "atencao" | "rotina"

export interface Pendencia {
  id: string
  gravidade: Gravidade
  titulo: string
  texto: string
  /** Caminho após /empresa/[id]/, ou endereço completo quando começa com "/" */
  destino: string
  acao: string
}

export interface CadastrosBase {
  ambientes: number
  responsaveis: number
  ghes: number
  riscos: number
  medicos: number
  coordenadores: number
  treinamentos: number
  epis: number
}

export interface DocumentoResumo {
  sigla: string
  situacao: "nao_criado" | "rascunho" | "emitido" | "vencendo" | "vencido"
}

const DIA = 24 * 60 * 60 * 1000
const num = (n: number) => n.toLocaleString("pt-BR")
const pl = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`
const lista = (itens: string[]) => (itens.length > 3 ? `${itens.slice(0, 3).join(", ")} e mais ${itens.length - 3}` : itens.join(", "))

export function diasDoCertificado(validoAte: string | Date | null, agora = Date.now()): number | null {
  return validoAte ? Math.floor((new Date(validoAte).getTime() - agora) / DIA) : null
}

export function montarPendencias(
  e: Pick<LinhaEmpresa, "ativos" | "sem_s2240" | "prontos" | "aguardando" | "com_erro" | "cert_valido_ate" | "cert_vencido_em">,
  alertas: Pick<ItemAlerta, "categoria" | "situacao">[],
  docs: DocumentoResumo[],
  base: Pick<CadastrosBase, "ambientes" | "responsaveis" | "coordenadores">,
  agora = Date.now()
): Pendencia[] {
  const p: Pendencia[] = []
  const add = (id: string, gravidade: Gravidade, titulo: string, texto: string, destino: string, acao: string) => p.push({ id, gravidade, titulo, texto, destino, acao })
  const conta = (cat: ItemAlerta["categoria"], sit: ItemAlerta["situacao"]) => alertas.filter((a) => a.categoria === cat && a.situacao === sit).length

  if (e.com_erro)
    add("erros", "critica", pl(e.com_erro, "evento recusado pelo eSocial", "eventos recusados pelo eSocial"), "Veja o motivo, corrija e envie de novo.", "eventos?situacao=erros", "Ver erros")

  const dias = diasDoCertificado(e.cert_valido_ate, agora)
  if (dias === null)
    add("certificado", "critica", e.cert_vencido_em ? "Certificado digital vencido" : "Sem certificado digital", "Sem ele, nenhum evento pode ser enviado.", "/dashboard/settings", "Cadastrar certificado")
  else if (dias <= 30)
    add("certificado", "atencao", dias <= 0 ? "Certificado digital vence hoje" : `Certificado digital vence em ${pl(dias, "dia", "dias")}`, "Cadastre o novo antes do vencimento para não parar os envios.", "/dashboard/settings", "Trocar certificado")

  if (!e.ativos)
    add("funcionarios", "critica", "Nenhum funcionário ativo", "Baixe os eventos no portal do eSocial e importe o arquivo.", "funcionarios?importar=1", "Importar do eSocial")

  const vencidos: [ItemAlerta["categoria"], string, string, string, string, string][] = [
    ["aso", "ASO vencido", "ASOs vencidos", "Agende o exame periódico e registre o novo ASO.", "eventos?novo=S-2220", "Registrar ASO"],
    ["toxicologico", "exame toxicológico vencido", "exames toxicológicos vencidos", "Registre o novo exame do motorista.", "eventos?novo=S-2221", "Registrar exame"],
    ["treinamento", "treinamento vencido", "treinamentos vencidos", "Programe a reciclagem.", "treinamentos", "Ver treinamentos"],
    ["epi_ca", "EPI com CA vencido", "EPIs com CA vencido", "Substitua o EPI ou atualize a validade do CA.", "epis", "Ver EPIs"],
  ]
  for (const [cat, um, varios, texto, destino, acao] of vencidos) {
    const n = conta(cat, "vencido")
    if (n) add(`${cat}-vencido`, "critica", pl(n, um, varios), texto, destino, acao)
  }

  const docsVencidos = docs.filter((d) => d.situacao === "vencido").map((d) => d.sigla)
  if (docsVencidos.length)
    add("documentos-vencidos", "critica", pl(docsVencidos.length, "documento vencido", "documentos vencidos"), `${lista(docsVencidos)}. Emita uma nova versão.`, "documentos", "Ver documentos")

  if (e.sem_s2240) {
    const falta = [!base.ambientes && "ambientes", !base.responsaveis && "responsáveis"].filter(Boolean).join(" e ")
    if (falta) add("s2240", "atencao", pl(e.sem_s2240, "vínculo sem S-2240", "vínculos sem S-2240"), `Antes de gerar, cadastre ${falta}.`, "ambientes", "Completar cadastro")
    else add("s2240", "atencao", pl(e.sem_s2240, "vínculo sem S-2240", "vínculos sem S-2240"), "Gere para vários trabalhadores de uma vez.", "eventos?novo=lote", "Gerar em lote")
  }

  const semAso = conta("aso", "sem_registro")
  if (semAso) add("sem-aso", "atencao", pl(semAso, "funcionário sem ASO", "funcionários sem ASO"), "Nenhum exame registrado na plataforma.", "eventos?novo=S-2220", "Registrar ASO")
  if (e.ativos && !base.coordenadores)
    add("coordenador", "atencao", "Sem médico coordenador do PCMSO", "Usado no ASO (S-2220) e no PCMSO.", "saude", "Cadastrar médico")

  const docsVencendo = docs.filter((d) => d.situacao === "vencendo").map((d) => d.sigla)
  if (docsVencendo.length)
    add("documentos-vencendo", "atencao", pl(docsVencendo.length, "documento perto de vencer", "documentos perto de vencer"), lista(docsVencendo), "documentos", "Ver documentos")
  const vencendo = alertas.filter((a) => a.situacao === "atencao" && a.categoria !== "epi_estoque").length
  if (vencendo) add("vencendo", "atencao", pl(vencendo, "vencimento próximo", "vencimentos próximos"), "Exames, treinamentos e EPIs dos próximos 30 dias.", "#vencimentos", "Ver lista")
  const estoque = conta("epi_estoque", "atencao")
  if (estoque) add("estoque", "atencao", pl(estoque, "EPI abaixo do estoque mínimo", "EPIs abaixo do estoque mínimo"), "Faça a reposição.", "epis", "Ver EPIs")

  if (e.prontos) add("prontos", "rotina", pl(e.prontos, "evento pronto para enviar", "eventos prontos para enviar"), "Confira e transmita ao eSocial.", "eventos?situacao=prontos", "Enviar")
  if (e.aguardando) add("aguardando", "rotina", pl(e.aguardando, "evento aguardando retorno", "eventos aguardando retorno"), "Consulte o resultado no eSocial.", "eventos?situacao=aguardando", "Consultar")

  const ordem: Gravidade[] = ["critica", "atencao", "rotina"]
  return p.sort((a, b) => ordem.indexOf(a.gravidade) - ordem.indexOf(b.gravidade))
}
