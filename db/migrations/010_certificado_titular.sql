-- =============================================================================
-- MASTPROD - 010: titular do certificado (procuração eletrônica)
-- =============================================================================

-- Um mesmo certificado pode servir a várias empresas (company_certificates já é N:N).
-- Quando o titular não é a própria empresa, o envio vale por procuração eletrônica
-- no e-CAC: o eSocial recebe a empresa em ideEmpregador e o titular em ideTransmissor.
-- Os certificados já cadastrados têm o titular preenchido na primeira listagem (GET /api/certificates).
ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS titular_documento TEXT,
  ADD COLUMN IF NOT EXISTS titular_nome TEXT;
