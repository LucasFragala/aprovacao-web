# Publicação na HostGator (cPanel + PHP 8 + MySQL)

Este pacote contém tudo o que é necessário para colocar o **Portal de Aprovação de Social Media** no ar em uma hospedagem compartilhada ou VPS da HostGator com cPanel.

---

## Estrutura de Arquivos no Servidor

Ao final da instalação, a pasta raiz do domínio ou subdomínio (ex.: `public_html` ou `aprovacao.seudominio.com.br`) deve ficar assim:

```text
raiz-do-site/
├── .htaccess
├── index.html               # Gerado pelo `npm run build` (pasta dist/)
├── assets/                  # Gerado pelo `npm run build` (pasta dist/)
├── uploads/                 # Criada manualmente ou automaticamente (permissão 755)
└── api/
    ├── config.php           # Criado a partir de config.example.php
    ├── db.php
    └── index.php
```

> **Importante:** Não envie `schema.sql`, `config.example.php` nem este `README-HOSTGATOR.md` para a pasta pública (ou mantenha o `.htaccess` bloqueando-os).

---

## Passo 1 — Gerar o build do frontend React

No seu computador, dentro da pasta `aprovacao-web/`:

```bash
npm install
npm run build
```

Isso irá gerar a pasta `aprovacao-web/dist/` contendo `index.html` e `assets/`.

---

## Passo 2 — Criar o banco de dados MySQL no cPanel

1. Acesse o **cPanel** da HostGator.
2. Abra **Bancos de Dados MySQL** (ou *Assistente de Banco de Dados MySQL*).
3. Crie um novo banco de dados (ex.: `seuuser_aprovacao`).
4. Crie um usuário MySQL com senha forte (ex.: `seuuser_aprov`) e anote o nome completo do banco, do usuário e a senha.
5. Vincule o usuário ao banco e marque **TODOS OS PRIVILÉGIOS** (*All Privileges*).

---

## Passo 3 — Importar o `schema.sql` no phpMyAdmin

1. No cPanel, abra o **phpMyAdmin**.
2. Na barra lateral esquerda, clique no banco criado no Passo 2 (`seuuser_aprovacao`).
3. Clique na aba **Importar** (*Import*).
4. Selecione o arquivo `deploy-hostgator/schema.sql`.
5. Confirme o formato `SQL` e clique em **Executar** (*Go*).
6. Verifique se as 6 tabelas foram criadas:
   - `clients`
   - `campaigns`
   - `posts`
   - `post_media`
   - `post_comments`
   - `admin_sessions`

---

## Passo 4 — Configurar o `api/config.php`

1. Copie `deploy-hostgator/api/config.example.php` para `deploy-hostgator/api/config.php`.
2. Preencha as credenciais criadas no Passo 2:
   ```php
   define('DB_HOST', 'localhost');
   define('DB_NAME', 'seuuser_aprovacao');
   define('DB_USER', 'seuuser_aprov');
   define('DB_PASS', 'SUA_SENHA_FORTE');
   ```
3. Gere o hash bcrypt da sua senha do `/admin`:
   - Pelo terminal (se tiver PHP instalado localmente ou via SSH):
     ```bash
     php -r "echo password_hash('SuaSenhaAdminForte', PASSWORD_BCRYPT) . PHP_EOL;"
     ```
   - Cole o hash gerado (`$2y$10$...`) em `ADMIN_PASSWORD_HASH`.
4. Mantenha `MAX_UPLOAD_MB` em `100` (ou ajuste conforme o limite definido no MultiPHP INI).

---

## Passo 5 — Subir os arquivos pelo Gerenciador de Arquivos (cPanel)

1. No cPanel, abra o **Gerenciador de Arquivos** (*File Manager*) e entre na pasta do seu domínio/subdomínio (`public_html/` ou pasta do subdomínio).
   - Em **Configurações** (canto superior direito do Gerenciador), marque **Mostrar arquivos ocultos (dotfiles)** para conseguir visualizar o `.htaccess`.
2. Envie todo o conteúdo de `aprovacao-web/dist/` (`index.html`, `assets/`, etc.) para a raiz do site.
3. Envie o arquivo `deploy-hostgator/.htaccess` para a raiz do site.
4. Crie a pasta `api/` na raiz do site e envie para dentro dela:
   - `config.php`
   - `db.php`
   - `index.php`
5. Crie a pasta `uploads/` na raiz do site com permissão **0755**.

---

## Passo 6 — Configurar PHP 8 e limites para vídeos (até 128M)

A HostGator utiliza PHP-FPM / suPHP, então diretivas `php_value` dentro do `.htaccess` não devem ser usadas (causam Erro 500). Faça o ajuste pelo painel:

1. No cPanel, abra **Gerenciador MultiPHP** (*MultiPHP Manager*), selecione o domínio/subdomínio e defina a versão do PHP para **PHP 8.1**, **8.2** ou **8.3** (*ea-php82* ou superior).
2. Em seguida, abra **Editor INI MultiPHP** (*MultiPHP INI Editor*), selecione o mesmo domínio e configure:
   - `upload_max_filesize` = `128M` (ou `256M` para restaurar backups `.zip` completos com vídeos)
   - `post_max_size` = `128M` (ou `256M` para backups `.zip`)
   - `max_execution_time` = `180`
   - `max_input_time` = `180`
   - `memory_limit` = `256M`
3. Clique em **Aplicar** (*Apply*).
4. Certifique-se de que a extensão **`zip` (`ZipArchive`)** esteja ativa no PHP (geralmente já vem habilitada por padrão na HostGator/Hostinger; em **Select PHP Version** / **Extensões PHP**, mantenha `zip` marcada) para suportar backup e restauração de meses/campanhas em `.zip`.

---

## Passo 7 — Testar a publicação

1. Acesse `https://seudominio.com.br/api/health` — deve responder JSON:
   ```json
   {"ok":true,"mode":"hostgator-php-mysql"}
   ```
2. Acesse `https://seudominio.com.br/admin` e entre com a senha definida no `ADMIN_PASSWORD_HASH`.
3. Cadastre o primeiro cliente, envie uma imagem e um vídeo MP4 (Reels/Story) para validar a pasta `uploads/` e os limites do PHP.
4. Copie o link exclusivo do cliente (`/c/<slug>?t=<token>`) e abra em uma aba anônima para validar:
   - Exibição isolada apenas do cliente daquele token;
   - Ausência de notas internas (`notes`) no payload;
   - Aprovação, pedido de ajuste com anexo de imagem e reprovação funcionando normalmente.
