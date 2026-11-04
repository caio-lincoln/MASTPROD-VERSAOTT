-- Ao excluir um evento ainda não aceito, o registro de origem (exposição do S-2240,
-- ASO do S-2220, CAT do S-2210) é excluído junto. Sem isso o registro ficava órfão e
-- passava a ser usado como "S-2240 anterior" do trabalhador na geração em lote.

CREATE OR REPLACE FUNCTION excluir_origem_do_evento() RETURNS trigger AS $$
BEGIN
  IF OLD.referencia_id IS NULL THEN
    RETURN OLD;
  END IF;
  -- Outro evento (ex.: retificação) ainda usa o mesmo registro: mantém
  IF EXISTS (SELECT 1 FROM esocial_eventos e WHERE e.referencia_id = OLD.referencia_id AND e.id <> OLD.id) THEN
    RETURN OLD;
  END IF;
  IF OLD.tipo_evento = 'S-2240' THEN
    DELETE FROM exposicoes_trabalhador WHERE id = OLD.referencia_id;
  ELSIF OLD.tipo_evento = 'S-2220' THEN
    DELETE FROM asos WHERE id = OLD.referencia_id;
  ELSIF OLD.tipo_evento = 'S-2210' THEN
    DELETE FROM cats WHERE id = OLD.referencia_id;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_excluir_origem_do_evento ON esocial_eventos;
CREATE TRIGGER trg_excluir_origem_do_evento
  AFTER DELETE ON esocial_eventos
  FOR EACH ROW EXECUTE FUNCTION excluir_origem_do_evento();

-- Limpa registros já órfãos criados pelo sistema (os importados do eSocial não são tocados)
DELETE FROM exposicoes_trabalhador x
 WHERE x.origem = 'mastprod'
   AND NOT EXISTS (SELECT 1 FROM esocial_eventos e WHERE e.referencia_id = x.id);
