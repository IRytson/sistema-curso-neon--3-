# Sistema de curso de POO (banco Neon)

## 1. Banco
1. Crie um projeto em https://neon.com.
2. No **SQL Editor**, cole o conteúdo de `banco.sql` e clique em **Run**.
3. Em **Connect**, copie a *connection string* (a opção com *pooling*). Ela contém a senha do banco: não publique.

## 2. Publicar na Vercel

### Pelo terminal (sem GitHub)
Precisa do Node instalado. Extraia o zip, abra o terminal **dentro da pasta** e rode:

    npx vercel                               # faz login e cria o projeto (aceite as opções sugeridas)
    npx vercel env add DATABASE_URL production   # cole a connection string do Neon
    npx vercel --prod                        # publica; o endereço aparece no final

### Pelo GitHub
1. Crie um repositório e envie o conteúdo da pasta (o `vercel.json` precisa ficar na raiz).
2. Em https://vercel.com, **Add New > Project**, importe o repositório.
3. Em **Environment Variables**, crie `DATABASE_URL` com a connection string do Neon.
4. Clique em **Deploy**.

Se mudar uma variável depois, publique de novo para ela valer.

### Ou rodar no seu computador (Node 22)
    npm install
    copie .env.exemplo para .env e cole a connection string
    npm start
Abra http://localhost:3000.

## 3. Virar professor
Crie sua conta no site e rode no SQL Editor do Neon:

    update perfis set papel = 'professor' where email = 'lazaro@gmail.com';

Atualize a página. Use o e-mail em letras minúsculas. Todo cadastro novo entra como aluno.

## 4. Carregar o curso de POO
Abra `curso-poo.sql`, confira o e-mail do professor no início do arquivo e troque pelo seu (minúsculas) e rode no SQL Editor.

## Corretor de código
O Python é executado no Judge0 (https://ce.judge0.com). Se ele recusar os envios ou a turma passar
do limite, configure na Vercel: `JUDGE0_URL`, `JUDGE0_KEY` e, se o número do Python não for 71, `JUDGE0_PYTHON_ID`.

## Senhas
Não há envio de e-mail. Quem esquecer a senha pede ao professor, que gera uma temporária na tela do curso.
Os e-mails dos alunos não são verificados.

## Vídeos do YouTube
- **Um vídeo por aula:** na tela da aula, cole o link no campo de vídeo. A prévia aparece, e o botão
  **Usar título do YouTube** preenche o título. O aluno assiste dentro da própria aula.
- **Playlist inteira:** na tela do curso, use **Importar playlist do YouTube**. Cada vídeo vira uma aula, na
  ordem da playlist. Vídeos privados ou removidos são ignorados. Depois, preencha o exercício de cada aula:
  o curso volta a rascunho e só publica quando todos os exercícios estiverem completos.

A importação de playlist precisa de uma chave gratuita da YouTube Data API:
1. Em https://console.cloud.google.com crie um projeto e ative a **YouTube Data API v3**.
2. Em **Credenciais > Criar credencial > Chave de API**. Se quiser, restrinja a chave à YouTube Data API.
3. Na Vercel, crie a variável `YOUTUBE_API_KEY` com essa chave e publique de novo.

A playlist precisa ser pública ou não listada. Vídeos com incorporação desativada pelo dono não tocam dentro
do site, e o aluno vê só o aviso do YouTube. Teste cada vídeo antes de liberar a turma.

## Curso conforme a ementa oficial
Execute curso-poo.sql no Neon existente, após conferir o e-mail do professor no início do SQL. Cria um curso novo em rascunho com 60 aulas, 50 horas-relógio e cinco módulos. Não altera o curso anterior nem o progresso. Se já existir o novo curso, não duplica. As videoaulas ficam vazias para você inserir os links na edição de cada aula. Os exercícios iniciais são questões objetivas autorais; você pode trocar para código pelo editor. As atividades Tkinter devem ser executadas localmente, pois Judge0 não oferece janela gráfica. Publique pelo painel após revisar. Este pacote é uma atualização para o banco existente, não inclui o esquema inicial do banco. Preserve suas variáveis de ambiente.
