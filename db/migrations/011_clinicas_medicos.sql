-- =============================================================================
-- MASTPROD - 011: clínicas e médicos (PCMSO, ASO e exame toxicológico)
-- =============================================================================
-- Engenheiros e técnicos que assinam LTCAT/PGR continuam em responsaveis_registros_ambientais (S-2240).

CREATE TABLE IF NOT EXISTS public.clinicas (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id      UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome            TEXT NOT NULL,
  cnpj            TEXT,
  telefone        TEXT,
  email           TEXT,
  endereco        TEXT,
  municipio       TEXT,
  uf              TEXT,
  observacoes     TEXT,
  ativo           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clinicas_empresa ON public.clinicas (empresa_id);

DROP TRIGGER IF EXISTS trg_clinicas_updated_at ON public.clinicas;
CREATE TRIGGER trg_clinicas_updated_at
  BEFORE UPDATE ON public.clinicas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.medicos (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id         UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  clinica_id         UUID REFERENCES public.clinicas(id) ON DELETE SET NULL,
  nome               TEXT NOT NULL,
  cpf                TEXT,
  crm                TEXT NOT NULL,
  uf_crm             TEXT NOT NULL,
  -- Coordenador do PCMSO (respMonit do S-2220); os demais são examinadores (emitem ASO)
  coordenador_pcmso  BOOLEAN NOT NULL DEFAULT FALSE,
  telefone           TEXT,
  email              TEXT,
  ativo              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (empresa_id, crm, uf_crm)
);

CREATE INDEX IF NOT EXISTS idx_medicos_empresa ON public.medicos (empresa_id);

DROP TRIGGER IF EXISTS trg_medicos_updated_at ON public.medicos;
CREATE TRIGGER trg_medicos_updated_at
  BEFORE UPDATE ON public.medicos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
