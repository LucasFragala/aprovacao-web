<?php
declare(strict_types=1);

$configPath = __DIR__ . '/config.php';
if (!is_file($configPath)) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'error' => 'Arquivo api/config.php não encontrado. Copie api/config.example.php para api/config.php e configure o banco.',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once $configPath;

if (!defined('DB_CHARSET')) {
    define('DB_CHARSET', 'utf8mb4');
}
if (!defined('UPLOAD_DIR')) {
    define('UPLOAD_DIR', __DIR__ . '/../uploads');
}
if (!defined('MAX_UPLOAD_MB')) {
    define('MAX_UPLOAD_MB', 100);
}
if (!defined('ADMIN_SESSION_TTL_HOURS')) {
    define('ADMIN_SESSION_TTL_HOURS', 168);
}

/**
 * Retorna instância singleton de PDO MySQL configurada com prepared statements reais.
 */
function get_pdo(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_NAME,
        DB_CHARSET
    );

    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

/**
 * Envia resposta JSON padronizada com headers CORS e encerra a execução.
 */
function json_response(mixed $data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Lê e decodifica o corpo JSON da requisição.
 */
function get_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
        json_response(['error' => 'JSON inválido no corpo da requisição.'], 400);
    }

    return $decoded;
}

/**
 * Extrai o token Bearer do header Authorization (compatível com Apache/FastCGI/cPanel).
 */
function get_bearer_token(): string
{
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if ($header === '' && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                if (strcasecmp((string)$k, 'Authorization') === 0) {
                    $header = (string)$v;
                    break;
                }
            }
        }
    }

    if (preg_match('/^\s*Bearer\s+(.+)\s*$/i', $header, $matches)) {
        return trim($matches[1]);
    }

    return '';
}

/**
 * Verifica se há uma sessão administrativa válida no banco.
 */
function is_admin_authenticated(PDO $pdo): bool
{
    $token = get_bearer_token();
    if ($token === '') {
        return false;
    }

    $stmt = $pdo->prepare(
        'SELECT token FROM admin_sessions WHERE token = :token AND expires_at > UTC_TIMESTAMP() LIMIT 1'
    );
    $stmt->execute([':token' => $token]);

    return (bool)$stmt->fetchColumn();
}

/**
 * Exige autenticação de administrador ou encerra com HTTP 401.
 */
function require_admin(PDO $pdo): string
{
    $token = get_bearer_token();
    if ($token === '' || !is_admin_authenticated($pdo)) {
        json_response(['error' => 'Acesso restrito ao administrador.'], 401);
    }
    return $token;
}

/**
 * Converte string para slug seguro (URL-friendly) sem depender da extensão intl.
 */
function slugify(string $text): string
{
    $map = [
        'á'=>'a','à'=>'a','ã'=>'a','â'=>'a','ä'=>'a','å'=>'a',
        'Á'=>'a','À'=>'a','Ã'=>'a','Â'=>'a','Ä'=>'a','Å'=>'a',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e',
        'É'=>'e','È'=>'e','Ê'=>'e','Ë'=>'e',
        'í'=>'i','ì'=>'i','î'=>'i','ï'=>'i',
        'Í'=>'i','Ì'=>'i','Î'=>'i','Ï'=>'i',
        'ó'=>'o','ò'=>'o','õ'=>'o','ô'=>'o','ö'=>'o',
        'Ó'=>'o','Ò'=>'o','Õ'=>'o','Ô'=>'o','Ö'=>'o',
        'ú'=>'u','ù'=>'u','û'=>'u','ü'=>'u',
        'Ú'=>'u','Ù'=>'u','Û'=>'u','Ü'=>'u',
        'ç'=>'c','Ç'=>'c','ñ'=>'n','Ñ'=>'n',
    ];

    $normalized = strtr(trim($text), $map);
    $normalized = strtolower($normalized);
    $normalized = preg_replace('/[^a-z0-9]+/', '-', $normalized) ?? '';
    $normalized = trim($normalized, '-');

    if ($normalized === '') {
        return 'cliente-' . base_convert((string)time(), 10, 36);
    }

    return $normalized;
}

/**
 * Gera string hexadecimal aleatória criptograficamente segura com tamanho exato.
 */
function random_token(int $length = 16): string
{
    $bytes = (int)ceil($length / 2);
    return substr(bin2hex(random_bytes(max(1, $bytes))), 0, $length);
}

/**
 * Gera UUID v4 para registros como comentários e mídias.
 */
function uuid_v4(): string
{
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

/**
 * Data/hora atual em UTC no formato DATETIME(3) do MySQL.
 */
function now_mysql(): string
{
    $dt = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    return $dt->format('Y-m-d H:i:s.v');
}

/**
 * Converte DATETIME(3) do MySQL para ISO-8601 UTC (compatível com Date/JS).
 */
function mysql_to_iso(?string $mysqlDateTime): string
{
    if ($mysqlDateTime === null || trim($mysqlDateTime) === '') {
        return (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z');
    }

    try {
        $dt = new DateTimeImmutable($mysqlDateTime, new DateTimeZone('UTC'));
        return $dt->format('Y-m-d\TH:i:s.v\Z');
    } catch (Throwable) {
        return $mysqlDateTime;
    }
}

/**
 * Decodifica campo JSON com fallback seguro para array.
 */
function decode_json_array(mixed $value): array
{
    if (is_array($value)) {
        return $value;
    }
    if (!is_string($value) || trim($value) === '') {
        return [];
    }
    $decoded = json_decode($value, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Normaliza highlights para o formato HighlightItem[].
 */
function normalize_highlights(array $items): array
{
    $out = [];
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $normalized = [
            'id' => isset($item['id']) && trim((string)$item['id']) !== '' ? (string)$item['id'] : uuid_v4(),
            'label' => trim((string)($item['label'] ?? '')),
        ];
        if (!empty($item['iconUrl'])) {
            $normalized['iconUrl'] = (string)$item['iconUrl'];
        }
        if (!empty($item['bgColor'])) {
            $normalized['bgColor'] = (string)$item['bgColor'];
        }
        $out[] = $normalized;
    }
    return $out;
}

/**
 * Normaliza attachments para o formato CommentAttachment[].
 */
function normalize_attachments(array $items): array
{
    $out = [];
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $url = trim((string)($item['url'] ?? ''));
        if ($url === '') {
            continue;
        }
        $att = [
            'id' => isset($item['id']) && trim((string)$item['id']) !== '' ? (string)$item['id'] : uuid_v4(),
            'url' => $url,
        ];
        if (isset($item['name']) && trim((string)$item['name']) !== '') {
            $att['name'] = (string)$item['name'];
        }
        $out[] = $att;
    }
    return $out;
}

// =============================================================================
// Serializadores camelCase (100% compatíveis com src/types/index.ts)
// =============================================================================

function serialize_client(array $row, bool $includeNotes = true): array
{
    $client = [
        'id' => (string)$row['id'],
        'name' => (string)$row['name'],
        'slug' => (string)$row['slug'],
        'token' => (string)$row['token'],
        'instagramHandle' => (string)$row['instagram_handle'],
        'displayName' => (string)$row['display_name'],
        'businessCategory' => (string)$row['business_category'],
        'bio' => (string)$row['bio'],
        'bioLink' => (string)$row['bio_link'],
        'avatarUrl' => (string)$row['avatar_url'],
        'bannerUrl' => (string)$row['banner_url'],
        'accentColor' => (string)$row['accent_color'],
        'highlights' => normalize_highlights(decode_json_array($row['highlights'] ?? '[]')),
        'brandIdentityEnabled' => (bool) ($row['brand_identity_enabled'] ?? false),
        'brandIdentity' => !empty($row['brand_identity']) ? json_decode((string) $row['brand_identity'], true) : null,
        'createdAt' => mysql_to_iso((string)$row['created_at']),
    ];

    if ($includeNotes) {
        $client['notes'] = (string)($row['notes'] ?? '');
    }

    return $client;
}

function serialize_campaign(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'clientId' => (string)$row['client_id'],
        'title' => (string)$row['title'],
        'subtitle' => (string)$row['subtitle'],
        'description' => (string)$row['description'],
        'active' => (bool)$row['active'],
        'createdAt' => mysql_to_iso((string)$row['created_at']),
    ];
}

function serialize_media(array $row): array
{
    $item = [
        'id' => (string)$row['id'],
        'url' => (string)$row['url'],
        'kind' => $row['kind'] === 'video' ? 'video' : 'image',
        'sortOrder' => (int)$row['sort_order'],
    ];

    if (!empty($row['poster_url'])) {
        $item['posterUrl'] = (string)$row['poster_url'];
    }

    return $item;
}

function serialize_comment(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'postId' => (string)$row['post_id'],
        'authorName' => (string)$row['author_name'],
        'authorRole' => $row['author_role'] === 'admin' ? 'admin' : 'client',
        'action' => (string)$row['action'],
        'text' => (string)$row['text'],
        'attachments' => normalize_attachments(decode_json_array($row['attachments'] ?? '[]')),
        'createdAt' => mysql_to_iso((string)$row['created_at']),
    ];
}

function serialize_post(array $row, array $media = [], array $comments = []): array
{
    $post = [
        'id' => (string)$row['id'],
        'campaignId' => (string)$row['campaign_id'],
        'clientId' => (string)$row['client_id'],
        'format' => (string)$row['format'],
        'title' => (string)$row['title'],
        'category' => (string)$row['category'],
        'caption' => (string)$row['caption'],
        'scheduledDate' => (string)$row['scheduled_date'],
        'status' => (string)$row['status'],
        'gridOrder' => (int)$row['grid_order'],
        'media' => $media,
        'comments' => $comments,
        'createdAt' => mysql_to_iso((string)$row['created_at']),
        'updatedAt' => mysql_to_iso((string)$row['updated_at']),
    ];

    if ($row['scheduled_time'] !== null && $row['scheduled_time'] !== '') {
        $post['scheduledTime'] = (string)$row['scheduled_time'];
    }

    if (isset($row['high_res_url']) && $row['high_res_url'] !== null && trim((string)$row['high_res_url']) !== '') {
        $post['highResUrl'] = trim((string)$row['high_res_url']);
    }

    $post['publishStatus'] = isset($row['publish_status']) && trim((string)$row['publish_status']) !== ''
        ? (string)$row['publish_status']
        : 'not_scheduled';

    if (isset($row['published_at']) && $row['published_at'] !== null && trim((string)$row['published_at']) !== '') {
        $post['publishedAt'] = mysql_to_iso((string)$row['published_at']);
    }

    if (isset($row['instagram_permalink']) && $row['instagram_permalink'] !== null && trim((string)$row['instagram_permalink']) !== '') {
        $post['instagramPermalink'] = trim((string)$row['instagram_permalink']);
    }

    return $post;
}

/**
 * Hidrata uma lista de linhas de `posts` com seus arrays `media` e `comments` sem consultas N+1.
 */
function hydrate_posts(PDO $pdo, array $postRows): array
{
    if ($postRows === []) {
        return [];
    }

    $postIds = array_map(static fn(array $r): string => (string)$r['id'], $postRows);
    $placeholders = implode(',', array_fill(0, count($postIds), '?'));

    $mediaByPost = [];
    $stmtMedia = $pdo->prepare(
        "SELECT * FROM post_media WHERE post_id IN ($placeholders) ORDER BY sort_order ASC, id ASC"
    );
    $stmtMedia->execute($postIds);
    foreach ($stmtMedia->fetchAll() as $mRow) {
        $mediaByPost[(string)$mRow['post_id']][] = serialize_media($mRow);
    }

    $commentsByPost = [];
    $stmtComments = $pdo->prepare(
        "SELECT * FROM post_comments WHERE post_id IN ($placeholders) ORDER BY created_at ASC, id ASC"
    );
    $stmtComments->execute($postIds);
    foreach ($stmtComments->fetchAll() as $cRow) {
        $commentsByPost[(string)$cRow['post_id']][] = serialize_comment($cRow);
    }

    $result = [];
    foreach ($postRows as $pRow) {
        $pid = (string)$pRow['id'];
        $result[] = serialize_post(
            $pRow,
            $mediaByPost[$pid] ?? [],
            $commentsByPost[$pid] ?? []
        );
    }

    return $result;
}

function serialize_creative_request(array $row, bool $includeAdminNotes = true): array
{
    $rawLinks = decode_json_array($row['reference_links'] ?? '[]');
    $links = [];
    foreach ($rawLinks as $l) {
        $s = trim((string)$l);
        if ($s !== '') {
            $links[] = $s;
        }
    }

    $req = [
        'id' => (string)$row['id'],
        'clientId' => (string)$row['client_id'],
        'requesterName' => (string)$row['requester_name'],
        'title' => (string)$row['title'],
        'format' => (string)$row['format'],
        'quantity' => (int)($row['quantity'] ?? 1),
        'goal' => (string)($row['goal'] ?? 'vender'),
        'priority' => (string)($row['priority'] ?? 'normal'),
        'headlineText' => (string)($row['headline_text'] ?? ''),
        'briefingDetails' => (string)($row['briefing_details'] ?? ''),
        'cta' => (string)($row['cta'] ?? ''),
        'referenceLinks' => $links,
        'attachments' => normalize_attachments(decode_json_array($row['attachments'] ?? '[]')),
        'status' => (string)($row['status'] ?? 'new'),
        'agencyResponse' => (string)($row['agency_response'] ?? ''),
        'createdAt' => mysql_to_iso((string)$row['created_at']),
        'updatedAt' => mysql_to_iso((string)$row['updated_at']),
    ];

    if (!empty($row['desired_date'])) {
        $req['desiredDate'] = substr((string)$row['desired_date'], 0, 10);
    }
    if (isset($row['caption_ideas']) && trim((string)$row['caption_ideas']) !== '') {
        $req['captionIdeas'] = (string)$row['caption_ideas'];
    }
    if (!empty($row['linked_post_id'])) {
        $req['linkedPostId'] = (string)$row['linked_post_id'];
    }
    if ($includeAdminNotes) {
        $req['adminNotes'] = (string)($row['admin_notes'] ?? '');
    }

    return $req;
}
