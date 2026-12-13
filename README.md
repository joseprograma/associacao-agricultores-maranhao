# Associação dos Agricultores do Estado do Maranhão

Site institucional da Associação dos Agricultores do Estado do Maranhão (CNPJ 02.078.577/0001-41), com sede na Matinha, São Luís/MA.

Site em HTML, CSS e JavaScript, com painel de administração e publicação na Vercel.

## Publicar na Vercel

O projeto usa duas lojas Vercel Blob conectadas ao mesmo projeto:

1. Crie uma loja **Public** para fotos e vídeos. Conecte-a ao projeto com a variável padrão `BLOB_READ_WRITE_TOKEN`.
2. Crie uma loja **Private** para a galeria e a senha. Conecte-a ao projeto com o prefixo `PRIVATE`, que cria a variável `PRIVATE_READ_WRITE_TOKEN`.
3. No computador, execute `npm.cmd run vercel:env` após configurar a senha inicial. Copie `ADMIN_SALT`, `ADMIN_HASH` e `ADMIN_SESSION_SECRET` exibidos para **Settings → Environment Variables** na Vercel. Use os ambientes Production e Preview conforme necessário. Nunca publique esses valores no Git.
4. Faça uma nova implantação. O build gera somente os arquivos públicos na pasta `public/`; as rotas `/api/*` são Vercel Functions.
5. Abra `https://SEU-DOMINIO/admin` e entre com o usuário `admin` e a senha configurada. A senha em uso fica no arquivo `admin/site-state.json` da loja Private (campos `salt` e `hash`, calculados com scrypt). Para trocá-la, gere um novo `salt`/`hash` e substitua esse arquivo pelo painel da Vercel, sem alterar a galeria.

Sem as duas lojas Blob e as variáveis, o painel retorna erro de configuração e o site exibe as fotos originais. Alterações em produção ficam na loja Private; arquivos enviados ficam na loja Public.

## Administrar fotos e vídeos

1. No terminal do VS Code, execute `node server.js setup` uma única vez. Guarde a senha exibida. O arquivo `.env` contém apenas o hash e não deve ser publicado.
2. Execute `node server.js` (ou `npm.cmd start` no PowerShell do Windows).
3. Abra `http://127.0.0.1:3000/admin` e entre com o usuário `admin` e a senha configurada.
4. Adicione fotos JPG, PNG, WebP ou GIF de até 12 MB, ou vídeos MP4/WebM de até 80 MB. Escolha a categoria e preencha a descrição.
   O painel confere se a mídia abre antes do envio. As miniaturas se ajustam ao mesmo tamanho na galeria; ao abrir, o arquivo aparece inteiro e se adapta à tela.
5. Para editar legendas, categorias, ordem ou remover itens, clique em **Salvar alterações**.

No servidor local, as alterações ficam em `content/gallery.json` e os arquivos em `uploads/`. Na Vercel, ficam nas lojas Blob. Faça backup do conteúdo dessas lojas.

- `index.html`: página principal
- `politica-de-privacidade.html` e `termos-de-uso.html`: páginas de privacidade e termos
- `assets/css/style.css`: estilos
- `assets/js/main.js`: interações (animações, galeria, menu, aviso de cookies)
- `assets/img/`: logo, ícones e fotos
- `admin.html`: painel de administração
- `server.js`: servidor, autenticação e envio de mídia
- `content/gallery.json`: itens da galeria

© Associação dos Agricultores do Estado do Maranhão. Todos os direitos reservados.
