# Backend EducaIF — Supabase

Este diretório guarda a configuração e as migrações SQL do Supabase. O frontend é estático e conversa com o banco usando a chave publishable; autenticação é gerenciada pelo Supabase Auth. Não há servidor próprio nesta etapa.

## Aplicar o esquema pelo painel (caminho mais simples)

Em um projeto novo, abra **SQL Editor → New query**, copie todo o conteúdo de `supabase/migrations/202612010001_initial_schema.sql`, cole e clique em **Run**. Isso cria as tabelas, políticas de acesso e os seis cursos iniciais. Faça isso uma única vez; não aplique a mesma migração de novo pelo CLI.

## Alternativa: Supabase CLI

Use esta opção se quiser manter as migrações aplicadas pelo terminal:

- Projeto criado no Supabase.
- Supabase CLI instalado e autenticado (`supabase login`).
- Na raiz `backend/`, vincule o projeto: `supabase link --project-ref SEU_PROJECT_REF`.
- Confira o projeto que será alterado e aplique: `supabase db push --remote`.

Para desenvolvimento local, a partir de `backend/`, use `supabase start` e `supabase db reset`. Consulte a saída do CLI para as URLs e chaves locais.

## Configuração do cliente

Edite `../frontend/assets/supabase-config.js` e preencha `url` e `publishableKey` com os valores do painel do Supabase. O módulo `../frontend/assets/supabase-client.js` carrega esse arquivo e cria o cliente sob demanda. A URL e a chave publishable são públicas e podem ser publicadas junto do site; a chave `secret`/`service_role` é privada e nunca deve ir ao navegador ou ao GitHub.

## Estado da integração

Com a URL e a chave publishable configuradas, cadastro/login, cursos salvos, progresso, rascunhos de instrutor e mensagens de contato usam Supabase. A inscrição da newsletter ainda é apenas local. Sem a configuração do frontend, o site mantém os fluxos locais de demonstração.
