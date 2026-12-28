-- Exclusão (S-3000) e retificação de eventos já aceitos pelo eSocial.
-- evento_alvo_id: o evento que um S-3000 exclui ou que uma retificação substitui.
-- Quando o eSocial aceita, o alvo passa a "excluido" ou "retificado".

ALTER TABLE public.esocial_eventos
  ADD COLUMN IF NOT EXISTS evento_alvo_id uuid REFERENCES public.esocial_eventos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS esocial_eventos_evento_alvo_idx ON public.esocial_eventos (evento_alvo_id);

ALTER TABLE public.esocial_eventos DROP CONSTRAINT IF EXISTS esocial_eventos_status_check;
ALTER TABLE public.esocial_eventos
  ADD CONSTRAINT esocial_eventos_status_check
  CHECK (status IN ('pendente', 'processando', 'enviado', 'processado', 'erro', 'rejeitado', 'excluido', 'retificado'));
