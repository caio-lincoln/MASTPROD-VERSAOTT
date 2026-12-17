-- =============================================================================
-- MASTPROD - 015: busca de eventos no eSocial (consulta de identificadores e download)
-- =============================================================================

-- Cada linha é um acesso aos webservices de consulta/download do eSocial
-- (Manual do Desenvolvedor v1.16, seções 7.7 e 7.8). O eSocial permite, por empregador:
--   - no máximo 10 acessos por dia, somando consulta e download;
--   - nenhum acesso entre os dias 1 e 7 do mês;
--   - um acesso por vez.
-- O empregador é a inscrição enviada em ideEmpregador (raiz do CNPJ, ou CNPJ completo
-- para os órgãos que o exigem): filiais da mesma raiz dividem a mesma cota.
CREATE TABLE IF NOT EXISTS public.esocial_downloads (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  funcionario_id      UUID REFERENCES public.funcionarios(id) ON DELETE SET NULL,
  empregador_nr_insc  TEXT NOT NULL,
  ambiente            TEXT NOT NULL CHECK (ambiente IN ('production', 'homologation')),
  operacao            TEXT NOT NULL CHECK (operacao IN ('consulta_trabalhador', 'download_id')),
  filtro              JSONB NOT NULL DEFAULT '{}'::jsonb,
  status              TEXT NOT NULL DEFAULT 'em_andamento' CHECK (status IN ('em_andamento', 'concluido', 'erro')),
  cd_resposta         INTEGER,
  mensagem            TEXT,
  qtde_total          INTEGER,
  -- Consulta: [{ id, nrRec }]. Download: [{ id, cdResposta, descResposta, xml }]
  resultado           JSONB,
  certificate_id      UUID REFERENCES public.certificates(id) ON DELETE SET NULL,
  -- Busca (consulta + download) a que este acesso pertence, para importar depois sem baixar de novo
  busca_id            UUID,
  importado_em        TIMESTAMPTZ,
  created_by          UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  concluido_em        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_esocial_downloads_empregador
  ON public.esocial_downloads (ambiente, empregador_nr_insc, created_at);
CREATE INDEX IF NOT EXISTS idx_esocial_downloads_empresa
  ON public.esocial_downloads (empresa_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_esocial_downloads_busca
  ON public.esocial_downloads (busca_id);

-- Um acesso em andamento por empregador e ambiente (o eSocial não aceita paralelismo)
CREATE UNIQUE INDEX IF NOT EXISTS uq_esocial_downloads_em_andamento
  ON public.esocial_downloads (ambiente, empregador_nr_insc) WHERE status = 'em_andamento';
