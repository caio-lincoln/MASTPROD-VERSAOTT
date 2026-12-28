import "server-only"
import { queryOne, withTransaction } from "@/lib/server/db"
import { HttpError } from "@/lib/server/access"
import { empregadorIde } from "../events/common"
import { buildS3000XML, validateS3000 } from "../events/S-3000"
import { ValidationError } from "./s2240"

/** Tipos de SST que podem ser excluídos ou retificados pela plataforma. */
export const TIPOS_SST = ["S-2210", "S-2220", "S-2221", "S-2240"]

/**
 * Evento que pode receber exclusão ou retificação: aceito pelo eSocial (com recibo),
 * ainda vigente (não excluído/retificado) e sem outra exclusão/retificação em andamento.
 */
export async function eventoAlvo(eventoId: string) {
  const alvo = await queryOne<{
    id: string
    empresa_id: string
    funcionario_id: string | null
    tipo_evento: string
    status: string
    recibo: string | null
    cnpj: string
    natureza_juridica: string | null
    cpf: string | null
  }>(
    `SELECT ev.id, ev.empresa_id, ev.funcionario_id, ev.tipo_evento, ev.status, ev.recibo,
            e.cnpj, e.natureza_juridica, f.cpf
       FROM esocial_eventos ev
       JOIN empresas e ON e.id = ev.empresa_id
       LEFT JOIN funcionarios f ON f.id = ev.funcionario_id
      WHERE ev.id = $1`,
    [eventoId]
  )
  if (!alvo) throw new HttpError(404, "Evento não encontrado.")
  if (!TIPOS_SST.includes(alvo.tipo_evento)) throw new HttpError(400, `Exclusão/retificação não disponível para ${alvo.tipo_evento}.`)
  if (alvo.status === "excluido") throw new HttpError(409, "Este evento já foi excluído no eSocial.")
  if (alvo.status === "retificado") throw new HttpError(409, "Este evento já foi substituído por uma retificação; use a versão mais recente.")
  if (alvo.status !== "processado" || !alvo.recibo) {
    throw new HttpError(409, "Só é possível excluir ou retificar eventos já aceitos pelo eSocial (com recibo). Eventos ainda não enviados podem ser excluídos direto da lista.")
  }
  const pendente = await queryOne<{ tipo_evento: string; status: string }>(
    `SELECT tipo_evento, status FROM esocial_eventos
      WHERE evento_alvo_id = $1 AND status IN ('pendente', 'enviado', 'processando')
      LIMIT 1`,
    [eventoId]
  )
  if (pendente) {
    throw new HttpError(
      409,
      `Já existe ${pendente.tipo_evento === "S-3000" ? "uma exclusão" : "uma retificação"} deste evento ${pendente.status === "pendente" ? "pronta para enviar" : "aguardando retorno"}.`
    )
  }
  return alvo
}

/** Gera o S-3000 (pendente de envio) que exclui o evento informado. */
export async function criarExclusao(userId: string, eventoId: string) {
  const alvo = await eventoAlvo(eventoId)
  const dados = {
    empregador: empregadorIde(alvo.cnpj, alvo.natureza_juridica),
    tpEvento: alvo.tipo_evento,
    nrRecEvt: alvo.recibo!,
    cpfTrab: alvo.cpf,
  }
  const erros = validateS3000(dados)
  if (erros.length) throw new ValidationError(erros)
  const { id, xml } = buildS3000XML(dados)
  return withTransaction(async (client) => {
    const { rows: [ev] } = await client.query(
      `INSERT INTO esocial_eventos
         (empresa_id, funcionario_id, tipo_evento, id_evento, ind_retif, xml_envio, status, created_by, evento_alvo_id)
       VALUES ($1, $2, 'S-3000', $3, '1', $4, 'pendente', $5, $6)
       RETURNING id, id_evento`,
      [alvo.empresa_id, alvo.funcionario_id, id, xml, userId, alvo.id]
    )
    return ev as { id: string; id_evento: string }
  })
}

/**
 * Depois que o eSocial aceita um S-3000 ou uma retificação, o evento alvo deixa de valer.
 * Chamado pela consulta do processamento.
 */
export async function aplicarResultadoNoAlvo(eventoId: string) {
  const ev = await queryOne<{ tipo_evento: string; ind_retif: string; evento_alvo_id: string | null }>(
    "SELECT tipo_evento, ind_retif, evento_alvo_id FROM esocial_eventos WHERE id = $1",
    [eventoId]
  )
  if (!ev?.evento_alvo_id) return
  const novo = ev.tipo_evento === "S-3000" ? "excluido" : ev.ind_retif === "2" ? "retificado" : null
  if (!novo) return
  await queryOne("UPDATE esocial_eventos SET status = $1 WHERE id = $2 RETURNING id", [novo, ev.evento_alvo_id])
}
