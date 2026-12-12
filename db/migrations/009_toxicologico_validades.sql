-- =============================================================================
-- MASTPROD - 009: exame toxicológico (S-2221) e validade dos treinamentos
-- =============================================================================

-- Exame toxicológico do motorista profissional empregado (S-2221). Mesmo padrão de asos/cats:
-- "dados" guarda o conteúdo no vocabulário do leiaute; as colunas soltas servem para listar.
CREATE TABLE IF NOT EXISTS public.toxicologicos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id      UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  funcionario_id  UUID NOT NULL REFERENCES public.funcionarios(id) ON DELETE CASCADE,
  matricula       TEXT,
  dt_exame        DATE NOT NULL,
  cnpj_lab        TEXT NOT NULL,
  cod_seq_exame   TEXT NOT NULL,
  medico_nome     TEXT,
  dados           JSONB NOT NULL,
  origem          TEXT NOT NULL DEFAULT 'mastprod' CHECK (origem IN ('mastprod', 'esocial')),
  created_by      UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_toxicologicos_funcionario ON public.toxicologicos (funcionario_id, dt_exame DESC);
CREATE INDEX IF NOT EXISTS idx_toxicologicos_empresa ON public.toxicologicos (empresa_id, dt_exame DESC);

DROP TRIGGER IF EXISTS trg_toxicologicos_updated_at ON public.toxicologicos;
CREATE TRIGGER trg_toxicologicos_updated_at
  BEFORE UPDATE ON public.toxicologicos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Excluir um S-2221 ainda não aceito apaga o exame de origem (mesma regra da 007)
CREATE OR REPLACE FUNCTION excluir_origem_do_evento() RETURNS trigger AS $$
BEGIN
  IF OLD.referencia_id IS NULL THEN
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM esocial_eventos e WHERE e.referencia_id = OLD.referencia_id AND e.id <> OLD.id) THEN
    RETURN OLD;
  END IF;
  IF OLD.tipo_evento = 'S-2240' THEN
    DELETE FROM exposicoes_trabalhador WHERE id = OLD.referencia_id;
  ELSIF OLD.tipo_evento = 'S-2220' THEN
    DELETE FROM asos WHERE id = OLD.referencia_id;
  ELSIF OLD.tipo_evento = 'S-2210' THEN
    DELETE FROM cats WHERE id = OLD.referencia_id;
  ELSIF OLD.tipo_evento = 'S-2221' THEN
    DELETE FROM toxicologicos WHERE id = OLD.referencia_id;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Data prevista do próximo exame (definida pelo PCMSO). Não vai para o S-2220: serve só para
-- os alertas de vencimento; sem ela, o ASO é considerado válido por 1 ano.
ALTER TABLE public.asos ADD COLUMN IF NOT EXISTS dt_proximo_exame DATE;

-- Validade do treinamento (data até quando o certificado vale), base dos alertas de vencimento
ALTER TABLE public.treinamentos ADD COLUMN IF NOT EXISTS validade DATE;
