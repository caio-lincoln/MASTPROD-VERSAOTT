-- Plataforma fechada para a equipe (ver lib/plataforma.ts).
-- 1. Tudo o que foi cadastrado pelas contas de teste/configuração (@mastprod.local) passa
--    para caiolncoln@gmail.com, e essas contas são desativadas (não são apagadas).
-- 2. Cria a conta compartilhada mastprodeng@gmail.com como administradora. A senha gravada
--    aqui é aleatória e não é conhecida por ninguém: o Caio define a senha real em
--    Usuários > Editar > Nova senha.

DO $$
DECLARE
  destino UUID;
  origem  UUID[];
  r       RECORD;
BEGIN
  SELECT id INTO destino FROM public.app_users WHERE email = 'caiolncoln@gmail.com';
  SELECT array_agg(id) INTO origem FROM public.app_users WHERE email LIKE '%@mastprod.local';

  IF destino IS NOT NULL AND origem IS NOT NULL THEN
    -- Empresas importadas do eSocial têm trava contra edição; aqui só muda quem cadastrou
    ALTER TABLE public.empresas DISABLE TRIGGER prevent_imported_company_modification;

    FOR r IN
      SELECT kcu.table_name, kcu.column_name
        FROM information_schema.referential_constraints rc
        JOIN information_schema.key_column_usage kcu
          ON kcu.constraint_name = rc.constraint_name AND kcu.constraint_schema = rc.constraint_schema
        JOIN information_schema.key_column_usage pk
          ON pk.constraint_name = rc.unique_constraint_name AND pk.constraint_schema = rc.unique_constraint_schema
       WHERE pk.table_schema = 'public' AND pk.table_name = 'app_users'
         AND kcu.table_name <> 'usuarios_empresas'
    LOOP
      EXECUTE format('UPDATE public.%I SET %I = $1 WHERE %I = ANY($2)', r.table_name, r.column_name, r.column_name)
        USING destino, origem;
    END LOOP;

    ALTER TABLE public.empresas ENABLE TRIGGER prevent_imported_company_modification;

    INSERT INTO public.usuarios_empresas (user_id, empresa_id, role)
      SELECT destino, empresa_id, 'owner' FROM public.usuarios_empresas WHERE user_id = ANY(origem)
      ON CONFLICT (user_id, empresa_id) DO NOTHING;
    DELETE FROM public.usuarios_empresas WHERE user_id = ANY(origem);

    UPDATE public.app_users SET ativo = FALSE, updated_at = now() WHERE id = ANY(origem);
  END IF;

  INSERT INTO public.app_users (email, nome, senha_hash, role)
  VALUES ('mastprodeng@gmail.com', 'MASTPROD Engenharia', '$2b$12$Pgb4vr5dSZ7PXLTM/ust9OMMb9pjgD85uS3dpXuZDNh35mvTIH/U6', 'admin')
  ON CONFLICT (email) DO UPDATE SET role = 'admin', ativo = TRUE, updated_at = now();
END
$$;
