-- =============================================================================
-- MASTPROD - 013: documentos de SST (PGR, LTCAT, PCMSO, laudos...)
-- =============================================================================
-- Cada linha é uma versão de um documento. O texto fica em seções editáveis; os quadros
-- (GHEs, riscos, médicos...) são montados na hora a partir dos cadastros da empresa.

CREATE TABLE IF NOT EXISTS public.documentos_sst (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id            UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  tipo                  TEXT NOT NULL,          -- chave do catálogo (pgr, ltcat, pcmso...)
  titulo                TEXT NOT NULL,
  versao                INTEGER NOT NULL DEFAULT 1,
  status                TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'emitido')),
  data_emissao          DATE,
  validade              DATE,
  responsavel_nome      TEXT,
  responsavel_registro  TEXT,                   -- ex.: CREA 12345/SE
  secoes                JSONB NOT NULL DEFAULT '[]',
  -- Cópia dos quadros automáticos no momento da emissão (a versão emitida não muda depois)
  quadros               JSONB,
  created_by            UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (empresa_id, tipo, versao),
  CHECK (validade IS NULL OR data_emissao IS NULL OR validade >= data_emissao)
);

ALTER TABLE public.documentos_sst ADD COLUMN IF NOT EXISTS quadros JSONB;

CREATE INDEX IF NOT EXISTS idx_documentos_sst_empresa ON public.documentos_sst (empresa_id, tipo);

DROP TRIGGER IF EXISTS trg_documentos_sst_updated_at ON public.documentos_sst;
CREATE TRIGGER trg_documentos_sst_updated_at
  BEFORE UPDATE ON public.documentos_sst
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
