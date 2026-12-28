<?php
declare(strict_types=1);

/**
 * Copie este arquivo para `api/config.php` e preencha com as credenciais
 * reais do seu cPanel / MySQL na HostGator.
 * Nunca versione `api/config.php`.
 */

// Banco de dados MySQL (HostGator)
define('DB_HOST', 'localhost');
define('DB_NAME', 'seuusuario_aprovacao');
define('DB_USER', 'seuusuario_dbuser');
define('DB_PASS', 'TROQUE_PELA_SENHA_DO_MYSQL');
define('DB_CHARSET', 'utf8mb4');

/**
 * Hash bcrypt da senha do painel administrativo (/admin).
 *
 * Gere o seu hash executando no terminal (ou em um script PHP temporário):
 *   php -r "echo password_hash('SuaSenhaForteAqui', PASSWORD_BCRYPT) . PHP_EOL;"
 *
 * O hash de exemplo abaixo corresponde à senha de demonstração: password
 * TROQUE ANTES DE PUBLICAR EM PRODUÇÃO!
 */
define('ADMIN_PASSWORD_HASH', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi');

// Diretório físico onde os uploads serão gravados
define('UPLOAD_DIR', __DIR__ . '/../uploads');

// Limite máximo de upload por arquivo em MB (alinhar com MultiPHP INI = 256M)
define('MAX_UPLOAD_MB', 256);

// Duração da sessão administrativa em horas (padrão: 7 dias)
define('ADMIN_SESSION_TTL_HOURS', 168);
