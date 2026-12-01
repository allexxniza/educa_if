# EducaIF

Plataforma educacional responsiva com catálogo de cursos, páginas de conteúdo, áreas para alunos e instrutores e tema claro/escuro. Projeto acadêmico feito com HTML, CSS e JavaScript e integração opcional com Supabase.

## Organização

```text
frontend/                 Páginas e arquivos estáticos do site
  assets/                 CSS, JavaScript e identidade visual
backend/                  Estrutura do backend gerenciado pelo Supabase
  supabase/
    config.toml           Configuração local do Supabase CLI
    migrations/           Esquema SQL, políticas e dados iniciais
    functions/            Espaço para funções Edge quando forem necessárias
iniciar-educaif.bat       Inicia o site local no Windows
```

## Abrir o site

No Windows, execute `iniciar-educaif.bat` e acesse <http://127.0.0.1:8000/>. É necessário ter Python instalado. Ou rode a partir da raiz do projeto:

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
```

## Supabase

O esquema inicial está em `backend/supabase/migrations/`. Ele define perfis ligados ao Supabase Auth, catálogo público, cursos salvos, progresso, rascunhos de instrutor e mensagens de contato, com Row Level Security (RLS).

1. Crie um projeto no Supabase.
2. Confirme no Table Editor se a migração criou as tabelas. Com a integração GitHub configurada para `backend/`, os arquivos em `backend/supabase/` são aplicados ao projeto conforme as opções de implantação da integração.
3. Edite `frontend/assets/supabase-config.js` com a URL e a chave **publishable** do projeto. Essa chave é feita para uso público no navegador; com RLS ativo, pode acompanhar o frontend publicado.
4. Cadastro, login, cursos salvos, progresso, rascunhos e contato usam Supabase quando a configuração está preenchida. Sem ela, o site conserva o modo de demonstração local. A inscrição da newsletter continua salva somente neste navegador.

Nunca coloque uma chave `secret`/`service_role` no frontend ou no GitHub. A chave `publishable` pode estar no cliente quando as políticas RLS estiverem ativas.

## Páginas

- Início (`frontend/index.html`)
- Catálogo com busca e filtros (`frontend/catalogo.html`)
- Detalhes do curso e módulos (`frontend/curso.html`)
- Sobre e contato (`frontend/sobre.html`)
- Login (`frontend/login.html`)
- Cadastro de aluno (`frontend/cadastro-aluno.html`)
- Cadastro de instrutor (`frontend/cadastro-instrutor.html`)
- Área de aluno (`frontend/minha-area.html`)
- Painel de instrutor (`frontend/painel-instrutor.html`)

Os cursos apontam para ofertas de instituições parceiras. Matrícula e aulas ocorrem nas plataformas responsáveis.

## Tecnologia e autoria

HTML, CSS e JavaScript no frontend; PostgreSQL, Auth e RLS do Supabase no backend gerenciado. Projeto acadêmico de Allex Emannuel Ferreira Niza.
