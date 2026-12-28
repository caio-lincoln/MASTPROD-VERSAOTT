-- =============================================================================
-- MASTPROD - 012: GHE (grupo homogêneo de exposição)
-- =============================================================================
-- Um GHE reúne os cargos que têm a mesma condição de trabalho: ambiente, atividades,
-- agentes nocivos (com EPC/EPI) e responsáveis. Serve de modelo para gerar o S-2240
-- em lote: cada trabalhador recebe o GHE do seu cargo.

CREATE TABLE IF NOT EXISTS public.ghes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id       UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome             TEXT NOT NULL,
  descricao        TEXT,
  ambiente_id      UUID NOT NULL REFERENCES public.ambientes_trabalho(id) ON DELETE RESTRICT,
  dsc_ativ_des     TEXT NOT NULL,
  obs_compl        TEXT,
  -- Cargos (texto como está no cadastro do trabalhador) que pertencem a este GHE
  cargos           TEXT[] NOT NULL DEFAULT '{}',
  responsavel_ids  UUID[] NOT NULL DEFAULT '{}',
  -- Agentes no formato de entrada do S-2240 (codAgNoc, tpAval, utilizEPC, epis...)
  agentes          JSONB NOT NULL DEFAULT '[]',
  ativo            BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (empresa_id, nome)
);

CREATE INDEX IF NOT EXISTS idx_ghes_empresa ON public.ghes (empresa_id);

DROP TRIGGER IF EXISTS trg_ghes_updated_at ON public.ghes;
CREATE TRIGGER trg_ghes_updated_at
  BEFORE UPDATE ON public.ghes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
