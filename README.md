# EducaIF

Projeto acadêmico estático para apresentar uma vitrine de cursos abertos, com identidade visual baseada nos PDFs de wireframe e guia de estilos.

## Abrir o site

No Windows, execute `iniciar-educaif.bat` e abra `http://127.0.0.1:8000/`. É necessário ter Python instalado. Alternativamente, nesta pasta, execute:

```bash
python -m http.server 8000 --bind 127.0.0.1
```

Mantenha o terminal aberto. O uso via `localhost` ativa a API de criptografia necessária ao login de demonstração.

## Páginas

- Início (`index.html`)
- Catálogo com busca, filtros por área, nível e duração e ordenação (`catalogo.html`)
- Detalhes do curso, módulos e acesso à oferta oficial (`curso.html?id=...`)
- Sobre e formulário de contato (`sobre.html`)
- Login (`login.html`)
- Cadastro de aluno (`cadastro-aluno.html`)
- Cadastro de instrutor (`cadastro-instrutor.html`)
- Área de aluno (`minha-area.html`)
- Painel de instrutor (`painel-instrutor.html`)

## Cursos

O catálogo usa ofertas reais das páginas oficiais da Fundação Bradesco | Escola Virtual e do IFMG. Cada página de curso contém conteúdo organizado e um link para consultar a instituição sobre disponibilidade e matrícula. A matrícula e as aulas acontecem na plataforma da instituição responsável; o botão EducaIF apenas salva um atalho na área do aluno.

## Limites desta versão

Não existe servidor, banco de dados ou serviço de e-mail. Contas, sessões, cursos salvos, progresso pessoal, mensagens e inscrição de novidades são guardados apenas no `localStorage` deste navegador. A área do aluno registra marcações pessoais, não substitui o progresso oficial ou certificado das instituições. Os rascunhos do instrutor também são locais e não são publicados no catálogo. Não use senhas reutilizadas nem dados pessoais reais nesta demonstração.

## Tecnologia e autoria

HTML, CSS e JavaScript, sem dependências de build. Projeto acadêmico de Allex Emannuel Ferreira Niza, 8º período de Sistemas de Informação. As ilustrações e cartões dos cursos são produzidos em CSS; o símbolo e as cores seguem os arquivos de identidade visual fornecidos para o projeto.