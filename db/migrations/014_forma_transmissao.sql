-- =============================================================================
-- MASTPROD - 014: forma de transmissão ao eSocial por empresa
-- =============================================================================

-- Cada empresa (ou órgão) escolhe como envia ao eSocial:
--   'proprio'    = com o certificado A1 dela mesma (titular com a mesma raiz de CNPJ)
--   'procuracao' = com o certificado de um procurador (procuração eletrônica no e-CAC)
-- NULL = ainda não escolhido: o envio usa o certificado padrão, seja qual for o titular
-- (comportamento anterior a esta migração). Nada muda para quem não escolher.
ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS esocial_forma_transmissao TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'empresas_esocial_forma_transmissao_check') THEN
    ALTER TABLE public.empresas
      ADD CONSTRAINT empresas_esocial_forma_transmissao_check
      CHECK (esocial_forma_transmissao IS NULL OR esocial_forma_transmissao IN ('proprio', 'procuracao'));
  END IF;
END $$;

-- Já usa certificado de outro titular (raiz do CNPJ diferente): grava 'procuracao'.
-- Só onde o titular já é conhecido; o resto continua NULL (automático).
UPDATE public.empresas e
   SET esocial_forma_transmissao = 'procuracao'
  FROM public.company_certificates cc
  JOIN public.certificates c ON c.id = cc.certificate_id
 WHERE cc.company_id = e.id
   AND cc.is_default
   AND e.esocial_forma_transmissao IS NULL
   AND c.titular_documento IS NOT NULL
   AND length(regexp_replace(upper(e.cnpj), '[^0-9A-Z]', '', 'g')) = 14
   AND left(regexp_replace(upper(c.titular_documento), '[^0-9A-Z]', '', 'g'), 8)
       <> left(regexp_replace(upper(e.cnpj), '[^0-9A-Z]', '', 'g'), 8);
