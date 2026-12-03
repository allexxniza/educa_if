from pathlib import Path
from datetime import datetime, timezone, timedelta
import json, math, re, textwrap, html
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT=Path(__file__).resolve().parents[2]
TMP=ROOT/'tmp/pdfs'; OUT=ROOT/'output/pdf'; OUT.mkdir(parents=True,exist_ok=True)
FONT=Path('C:/Windows/Fonts')
for name,file in [('Body','arial.ttf'),('Bold','arialbd.ttf'),('Mono','consola.ttf')]:
    pdfmetrics.registerFont(TTFont(name,str(FONT/file)))
AUTHOR='Allex Emannuel Ferreira Niza'
CLASS='8º período'
W,H=595.28,841.89
BLUE=HexColor('#0F6CBF'); ORANGE=HexColor('#F98012'); INK=HexColor('#172A3A')
STAMP='03/12/2026'
S=ParagraphStyle('body',fontName='Body',fontSize=10.2,leading=15,textColor=INK,spaceAfter=10)
SM=ParagraphStyle('small',parent=S,fontSize=8.5,leading=12)
TITLE=ParagraphStyle('title',parent=S,fontName='Bold',fontSize=24,leading=29)

def para(c,text,x,y,width=519,style=S):
    p=Paragraph(text,style); _,h=p.wrap(width,1000); p.drawOn(c,x,y-h); return y-h-10
def base(c,title,subtitle=''):
    c.setFillColor(BLUE);c.rect(0,H-9,W,9,fill=1,stroke=0)
    c.setFillColor(INK);c.setFont('Bold',17);c.drawString(38,H-43,title)
    if subtitle: para(c,html.escape(subtitle),38,H-56,519,SM)
    c.setStrokeColor(HexColor('#D9E3EA'));c.line(38,43,W-38,43)
    c.setFont('Body',8);c.setFillColor(INK);c.drawString(38,29,AUTHOR+' | '+CLASS)
    c.drawRightString(W-38,29,str(c.getPageNumber()))
def imagefit(c,im,x,y,w,h):
    if not isinstance(im,Image.Image):im=Image.open(im)
    scale=min(w/im.width,h/im.height);dw=im.width*scale;dh=im.height*scale
    c.drawImage(ImageReader(im),x,y-dh,width=dw,height=dh)
    return dh
def page(c):c.showPage()

captures=json.loads((TMP/'captures.json').read_text(encoding='utf8'))
names={'catalogo':'Catálogo de cursos','curso':'Página do curso','sobre':'Sobre / contato','login':'Login','cadastro-aluno':'Cadastro de aluno','cadastro-instrutor':'Cadastro de instrutor'}
devices={'desktop':'Computador','tablet':'Tablet','celular':'Celular'}
c=canvas.Canvas(str(OUT/'EducaIF-evidencias.pdf'),pagesize=(W,H))
c.setTitle('EducaIF - PDF de evidências');c.setAuthor(AUTHOR)
c.setFillColor(BLUE);c.rect(0,H-210,W,210,fill=1,stroke=0)
c.setFillColor(white);c.setFont('Bold',42);c.drawString(38,H-85,'EducaIF')
c.setFont('Body',23);c.drawString(38,H-127,'PDF de evidências')
c.setFont('Body',12);c.drawString(38,H-159,'Implementação acadêmica e comparação com o Figma')
y=H-260
y=para(c,'<b>'+AUTHOR+'</b><br/>'+CLASS+'<br/>'+STAMP,38,y)
y=para(c,'<b>Tecnologia escolhida</b><br/>HTML, CSS e JavaScript; Supabase para autenticação e dados; Node.js para servir o site localmente. Desenvolvimento com apoio de IA.',38,y-16)
y=para(c,'<b>Conteúdo</b><br/>Comparação com os dois PDFs de referência; registros das seis páginas em computador, tablet e celular; verificações de navegação e conteúdo; estrutura e trechos dos arquivos do projeto.',38,y-10)
y=para(c,'<b>Identificação dos prints</b><br/>Capturas reais do navegador em 03/12/2026, com horário de Brasília. O parâmetro <b>evidencia=1</b> exibe nome, data e hora dentro do site. Imagens longas foram divididas em faixas sequenciais, sem reconstruir a interface.',38,y-10)
y=para(c,'<b>Arquivos complementares</b><br/>O repositório/ZIP e a conversa com a IA serão enviados separadamente pelo autor. Este PDF documenta o estado observado; não substitui o histórico da construção.',38,y-10)
page(c)
base(c,'Comparação com o Figma','Referências: project.pdf (10 páginas) e project (1).pdf (7 páginas).')
y=H-102
for title,body in [
('Identidade visual preservada','A família Montserrat, o laranja #F98012, o azul #0F6CBF, os tons de texto e as versões colorida/branca da marca seguem a guia. Os wireframes em cinza foram convertidos para a paleta da identidade visual.'),
('Composição adaptada','Busca, filtros, cartões, módulos e formulários mantêm a organização principal. O site acrescenta rodapé nas páginas internas, gradientes, ilustrações geométricas, atalhos de categoria e modo escuro. Não é uma reprodução pixel a pixel.'),
('Escala e grade diferentes','A guia indica H1 de 48 px no desktop e 32 px no mobile. O CSS usa tamanhos fluidos e exceções por seção; o H1 geral pode chegar a 56 px. A grade de 12 colunas e gutters de 8%/5% foi traduzida para CSS Grid, limites de largura e margens responsivas, sem equivalência numérica estrita.'),
('Cursos e matrícula','Os exemplos fictícios deram lugar a seis ofertas de instituições parceiras. Na captura havia também um curso da comunidade carregado do Supabase. Nos cursos parceiros, o botão leva à matrícula oficial e a instituição ocupa a seção de responsável; não há promessa de certificado emitido pelo EducaIF.'),
('Navegação, acesso e contato','Sobre e contato foram reunidos. O cadastro único com alternância do Figma virou duas páginas, como pede a atividade; o instrutor informa área e apresentação. O link “Esqueci minha senha” do protótipo não foi implementado. Contato registra mensagens, sem envio automático de e-mail; o aviso de cadastro informa o uso dos dados, sem páginas próprias de termos.'),
('Ajustes feitos nesta revisão','O contato em celular foi corrigido para uma coluna; os títulos do rodapé receberam branco para leitura no fundo escuro. A identificação das evidências usa o horário de abertura da página, estável durante a captura.')]:
    y=para(c,'<b>'+title+'</b><br/>'+body,38,y)
page(c)
base(c,'Responsividade e verificações','Teste em navegador com larguras simuladas, não em aparelhos físicos.')
y=H-100
y=para(c,'<b>18 combinações conferidas</b><br/>Seis páginas em 1440 × 1000 px (computador), 768 × 1024 px (tablet) e 390 × 844 px (celular). As capturas de página inteira podem ser mais altas que a janela de teste.',38,y)
for title,body in [
('Computador','Catálogo em três colunas; conteúdo e formulário de autenticação lado a lado; contato em duas colunas.'),
('Tablet','Menu compacto; catálogo em duas colunas; formulários de autenticação ainda lado a lado. A coluna de contato se mantém dupla em 768 px, com espaçamento reduzido.'),
('Celular','Catálogo em uma coluna; busca e formulário de acesso empilhados; detalhes do curso em sequência vertical. Contato corrigido para uma coluna, com campos ocupando a largura disponível. O menu foi aberto com sucesso.'),
('Resultados confirmados','Nenhuma das 18 combinações apresentou largura de documento maior que a janela. Nenhuma imagem quebrada foi detectada. A inspeção visual complementou a medição, pois overflow oculto não garante ausência de conteúdo comprimido.'),
('Interações observadas','Busca por “Excel”: dois resultados. Filtro “Tecnologia”: o curso de impressão 3D e o curso da comunidade. A página de impressão 3D apresenta três módulos com tópicos preenchidos. As nove páginas do projeto responderam HTTP 200 na revisão anterior desta conversa.'),
('Limite da comprovação','Os formulários de login e dos dois cadastros foram inspecionados, e a integração Supabase está no código. Esta revisão não criou contas nem comprovou confirmação de e-mail, login autenticado ou envio de contato ponta a ponta. O carregamento público do curso da comunidade foi observado. A validação de contas deve ser feita antes da avaliação, se ainda não foi realizada pelo autor.')]:
    y=para(c,'<b>'+title+'</b><br/>'+body,38,y)
page(c)

# Capturas integrais em faixas, preservando legibilidade e ordem de leitura.
for name in names:
 for device in devices:
    row=next(x for x in captures if x['name']==name and x['device']==device)
    im=Image.open(row['file'])
    cols=1 if device=='desktop' else 2
    gap=16; colw=(519-gap*(cols-1))/cols
    maxh=650; sourceh=int(maxh*im.width/colw)
    strips=math.ceil(im.height/sourceh)
    # Evitar uma página extra contendo só poucos pixels do rodapé.
    if strips>1 and (strips-1)%cols==0 and im.height/sourceh-(strips-1)<0.2:
        strips-=1
        colw=min(colw,maxh*strips*im.width/im.height)
    sourceh=math.ceil(im.height/strips)
    for group in range(math.ceil(strips/cols)):
        part=group+1;parts=math.ceil(strips/cols)
        base(c,names[name]+' | '+devices[device],f"Janela: {row['width']} px de largura | {row['url']} | parte {part}/{parts}")
        y=H-105
        for j in range(cols):
            idx=group*cols+j
            if idx>=strips:break
            top=idx*sourceh;bottom=min(im.height,top+sourceh)
            c.setFont('Body',7.5);c.setFillColor(INK);c.drawString(38+j*(colw+gap),y+8,f'Faixa {idx+1}/{strips} - leitura de cima para baixo')
            imagefit(c,im.crop((0,top,im.width,bottom)),38+j*(colw+gap),y,colw,maxh)
        page(c)

base(c,'Como foi feito | estrutura','Arquivos reais do projeto; textos e código exibidos como transcrição, não como captura de editor.')
y=H-103
tree='''educa-if/
  frontend/
    index.html
    catalogo.html
    curso.html
    sobre.html
    login.html
    cadastro-aluno.html
    cadastro-instrutor.html
    minha-area.html
    painel-instrutor.html
    assets/
      styles.css
      site.js
      enhancements.js
      theme.js
      supabase-config.js
      supabase-client.js
      supabase-integration.js
      brand/
  backend/supabase/
    migrations/  (4 arquivos SQL)
    config.toml
  serve.mjs
  iniciar-educaif.bat
  README.md'''
c.setFont('Mono',10);c.setFillColor(INK)
for line in tree.splitlines():c.drawString(45,y,line);y-=15
y=para(c,'<b>Responsabilidades</b><br/>HTML define páginas e formulários; CSS compartilha a identidade e os breakpoints; site.js renderiza navegação, catálogo e módulos; supabase-integration.js conecta autenticação, dados, cursos publicados e matrículas.',38,y-16)
y=para(c,'<b>Execução local</b><br/>Na raiz, executar <b>node serve.mjs</b> e abrir <b>http://127.0.0.1:8788/</b>. Node.js é necessário; a integração Supabase e as fontes externas dependem de internet.',38,y)
page(c)

for name in names:
    file=ROOT/'frontend'/f'{name}.html'
    source=file.read_text(encoding='utf-8-sig')
    base(c,'Código | '+names[name],'Arquivo: frontend/'+name+'.html | trechos reais com quebras de linha para leitura.')
    y=H-105
    if name in ('catalogo','curso'):
        chunks=re.findall(r'<(?:form|div|select|input|main)\b[^>]*(?:id=|name=)[^>]*>',source)
        code='\n'.join(chunks)
        if name=='curso':
            js=(ROOT/'frontend/assets/site.js').read_text(encoding='utf-8-sig')
            excerpt=js[js.index('function renderCourse()'):js.index('function renderCourse()')+700]
            code+='\n\n/* assets/site.js - início de renderCourse */\n'+excerpt+'\n/* trecho continua no arquivo */'
    else:
        # Elementos de entrada e estrutura distinguem os três formulários.
        chunks=re.findall(r'<(?:body|main|form|input|textarea|select|button)\b[^>]*>|<h[12][^>]*>.*?</h[12]>|<script\b[^>]*>',source)
        code='\n'.join(chunks)
    lines=[]
    for line in code.splitlines():lines.extend(textwrap.wrap(line,83,replace_whitespace=False,drop_whitespace=False) or [''])
    c.setFillColor(HexColor('#F3F7FA'));c.roundRect(38,190,519,H-290,8,fill=1,stroke=0)
    c.setFillColor(INK);c.setFont('Mono',8.1)
    for line in lines[:47]:c.drawString(49,y,line);y-=11
    note={
    'catalogo':'O formulário catalog-search e os controles course-query, filter-category, filter-level e filter-duration são ligados ao JavaScript. O contêiner catalog-courses recebe os cartões.',
    'curso':'A página usa course-detail como ponto de montagem. A função renderCourse em assets/site.js busca o curso pelo parâmetro id e gera descrição, módulos e responsável. Cursos da comunidade são carregados pelo módulo Supabase.',
    'sobre':'O formulário contact-form contém nome, e-mail, assunto e mensagem. A integração configurada registra os dados em contact_messages no Supabase.',
    'login':'O formulário login-form usa e-mail e senha. A implementação chama supabase.auth.signInWithPassword e direciona o usuário à área correspondente.',
    'cadastro-aluno':'O formulário register-form tem data-role="aluno", confirmação de senha e mínimo de oito caracteres. A integração envia o perfil aluno para o Supabase Auth.',
    'cadastro-instrutor':'O formulário register-form tem data-role="instrutor" e acrescenta expertise e bio. A integração diferencia o perfil no cadastro.'}[name]
    para(c,note,38,166)
    para(c,'Os arquivos completos acompanham o repositório/ZIP. Estes trechos comprovam a estrutura implementada; não representam um teste autenticado.',38,99,519,SM)
    page(c)

base(c,'Registro dos ajustes','Mudanças locais realizadas em 03/12/2026 durante esta revisão.')
y=H-105
y=para(c,'<b>Dificuldade encontrada e solução aplicada</b><br/>Uma regra geral de .contact-layout estava depois da regra mobile e voltava a impor duas colunas. A solução foi adicionar a regra de uma coluna após a configuração geral. O problema foi verificado visualmente, corrigido no CSS e conferido em nova captura de 390 px.',38,y)
code='''/* frontend/assets/styles.css */
@media(max-width:760px) {
  .contact-layout {
    grid-template-columns:minmax(0,1fr);
    gap:30px;
  }
}
.site-footer .footer-col h3 { color:#fff; }'''
c.setFillColor(HexColor('#F3F7FA'));c.roundRect(38,y-145,519,145,8,fill=1,stroke=0);c.setFillColor(INK);c.setFont('Mono',9)
for i,line in enumerate(code.splitlines()):c.drawString(50,y-20-i*14,line)
y-=170
y=para(c,'<b>Identificação</b><br/>O modo de evidências já existente foi usado em todas as dezoito telas. Seu relógio passou a registrar o horário de abertura, evitando atualização a cada segundo durante a captura. Nome e horário aparecem no próprio site; as legendas do PDF apenas identificam cada registro.',38,y)
y=para(c,'<b>Apoio de IA</b><br/>A conversa atual registra a revisão, as diferenças apontadas, a correção responsiva e a produção dos documentos. A conversa anterior compartilhada não ficou acessível nesta revisão; seu conteúdo não foi usado como prova de testes. Para comprovar geração inicial e ajustes anteriores, anexar também a conversa de construção quando disponível.',38,y)
y=para(c,'<b>Escopo acadêmico</b><br/>O material documenta a implementação e suas adaptações. Recuperação de senha não implementada e a confirmação dos fluxos autenticados são limitações declaradas. A revisão anterior também apontou melhorias de segurança/cache; esta etapa se concentrou na apresentação, responsividade e documentação pedidas.',38,y)
page(c)
c.save()

report=[
'O EducaIF foi implementado como projeto acadêmico em HTML, CSS e JavaScript, com Node.js para execução local e Supabase para autenticação e armazenamento. O desenvolvimento contou com apoio de IA. A aplicação reúne catálogo, página do curso, sobre/contato, login e cadastros separados para aluno e instrutor, ligados à navegação da home. A comparação foi feita com os dois PDFs exportados do Figma enviados como referência.',
'A identidade preserva a família Montserrat, o laranja #F98012, o azul #0F6CBF e as versões colorida e branca da marca. Os desenhos predominantemente cinza receberam a paleta da guia, gradientes, ilustrações geométricas e cartões com destaque visual. A composição principal foi mantida, mas não há reprodução pixel a pixel: a escala fixa dos títulos foi adaptada com tamanhos fluidos, e a grade de 12 colunas foi traduzida para CSS Grid, margens e limites de largura. Essas escolhas acomodam textos reais e diferentes telas.',
'Os cursos fictícios do protótipo foram substituídos por seis ofertas de instituições parceiras, com descrição, módulos e identificação da instituição responsável. Também há suporte a cursos publicados pela comunidade. Para as ofertas externas, a matrícula abre a plataforma oficial; salvar um curso no EducaIF apenas organiza um atalho. Foram retiradas promessas de certificado próprio. Os números e textos institucionais foram adaptados à proposta de vitrine acadêmica, em vez de reproduzir as salas e os exemplos do desenho.',
'Sobre e contato foram reunidos no menu. O cadastro com alternância de perfil do Figma foi separado em duas páginas, atendendo ao enunciado; o instrutor informa área de atuação e apresentação. Foram acrescentados rodapé, atalhos de categoria, painéis e tema escuro. O contato registra a mensagem sem enviar e-mail automático. O aviso de cadastro explica o uso dos dados, sem páginas próprias de termos. A recuperação de senha mostrada no Figma não foi implementada nesta etapa.',
'A responsividade foi conferida nas seis páginas em 1440, 768 e 390 pixels de largura. O catálogo passa de três para duas e depois uma coluna; o menu se torna compacto e os formulários se empilham no celular. Uma dificuldade identificada na revisão foi a sobreposição de regras CSS: o contato continuava em duas colunas no mobile. A regra de uma coluna foi reposicionada ao final da cascata, e novas capturas confirmaram a correção. Também foi melhorado o contraste dos títulos do rodapé.',
'O PDF de evidências registra as telas com nome, data e hora, a estrutura e trechos dos arquivos. Busca e filtro foram conferidos. A inspeção dos formulários e do código de autenticação não equivale a um teste completo de cadastro, confirmação de e-mail e login: esses fluxos não foram comprovados nesta revisão. O repositório e a conversa com a IA complementam a entrega e o registro da construção.'
]
r=canvas.Canvas(str(OUT/'EducaIF-relatorio-uma-lauda.pdf'),pagesize=(W,H));r.setTitle('EducaIF - Relatório de uma lauda');r.setAuthor(AUTHOR)
base(r,'EducaIF | relatório de implementação',AUTHOR+' | '+CLASS+' | '+STAMP)
y=H-93
RS=ParagraphStyle('report',parent=S,fontSize=11.2,leading=16.2,alignment=4)
for text in report:y=para(r,html.escape(text),38,y,519,RS)
assert y>52, f'Relatório ultrapassou a página: {y}'
r.save()
(OUT/'EducaIF-relatorio-editavel.txt').write_text('EducaIF - Relatório de implementação\n'+AUTHOR+' | '+CLASS+' | '+STAMP+'\n\n'+'\n\n'.join(report),encoding='utf8')
print('Relatório: uma página; posição final:',y)
print('Evidências:',OUT/'EducaIF-evidencias.pdf')

