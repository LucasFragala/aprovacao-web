<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

if ($method === 'OPTIONS') {
    http_response_code(204);
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    exit;
}

$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$apiPos = strpos($uriPath, '/api');
$path = $apiPos !== false ? substr($uriPath, $apiPos) : $uriPath;
$path = rtrim($path, '/') ?: '/';

try {
    $pdo = get_pdo();

    // =========================================================================
    // Health & Demo Link
    // =========================================================================
    if ($path === '/api/health' && $method === 'GET') {
        json_response(['ok' => true, 'mode' => 'hostgator-php-mysql']);
    }

    if ($path === '/api/demo-link' && $method === 'GET') {
        $stmt = $pdo->query('SELECT slug, token FROM clients ORDER BY created_at DESC LIMIT 1');
        $first = $stmt->fetch();
        if (!$first) {
            json_response(['error' => 'Nenhum cliente cadastrado'], 404);
        }
        $slug = (string)$first['slug'];
        $token = (string)$first['token'];
        json_response([
            'slug' => $slug,
            'token' => $token,
            'url' => "/c/{$slug}?t={$token}",
        ]);
    }

    // =========================================================================
    // Auth
    // =========================================================================
    if ($path === '/api/auth/login' && $method === 'POST') {
        $body = get_json_body();
        $password = (string)($body['password'] ?? '');

        if ($password === '' || !password_verify($password, ADMIN_PASSWORD_HASH)) {
            json_response(['error' => 'Senha de administrador incorreta.'], 401);
        }

        // Remove sessões expiradas oportunisticamente
        $pdo->exec('DELETE FROM admin_sessions WHERE expires_at <= UTC_TIMESTAMP()');

        $token = random_token(32);
        $now = now_mysql();
        $expires = (new DateTimeImmutable('now', new DateTimeZone('UTC')))
            ->modify('+' . (int)ADMIN_SESSION_TTL_HOURS . ' hours')
            ->format('Y-m-d H:i:s.v');

        $stmt = $pdo->prepare(
            'INSERT INTO admin_sessions (token, created_at, expires_at) VALUES (:token, :created_at, :expires_at)'
        );
        $stmt->execute([
            ':token' => $token,
            ':created_at' => $now,
            ':expires_at' => $expires,
        ]);

        json_response(['token' => $token]);
    }

    if ($path === '/api/auth/verify' && $method === 'GET') {
        require_admin($pdo);
        json_response(['ok' => true]);
    }

    // =========================================================================
    // Upload (Admin Bearer OU Cliente válido via ?slug=...&t=...)
    // =========================================================================
    if ($path === '/api/upload' && $method === 'POST') {
        $isAdmin = is_admin_authenticated($pdo);
        $validClient = null;

        if (!$isAdmin) {
            $slug = trim((string)($_GET['slug'] ?? ''));
            $token = trim((string)($_GET['t'] ?? ''));
            if ($slug !== '' && $token !== '') {
                $stmt = $pdo->prepare('SELECT id FROM clients WHERE slug = :slug AND token = :token LIMIT 1');
                $stmt->execute([':slug' => $slug, ':token' => $token]);
                $validClient = $stmt->fetch() ?: null;
            }
        }

        if (!$isAdmin && !$validClient) {
            json_response(['error' => 'Não autorizado para upload'], 401);
        }

        if (!isset($_FILES['file'])) {
            json_response([
                'error' => 'Nenhum arquivo recebido. Se enviou um vídeo grande, verifique upload_max_filesize e post_max_size no PHP.',
            ], 400);
        }

        $file = $_FILES['file'];
        $uploadError = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($uploadError !== UPLOAD_ERR_OK) {
            $errMsg = match ($uploadError) {
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => sprintf(
                    'Arquivo excede o limite permitido pelo servidor (%dMB).',
                    (int)MAX_UPLOAD_MB
                ),
                UPLOAD_ERR_PARTIAL => 'Upload interrompido antes de concluir.',
                UPLOAD_ERR_NO_FILE => 'Nenhum arquivo enviado.',
                default => 'Falha ao processar upload no servidor.',
            };
            json_response(['error' => $errMsg], 400);
        }

        $maxBytes = (int)MAX_UPLOAD_MB * 1024 * 1024;
        $size = (int)($file['size'] ?? 0);
        if ($size <= 0) {
            json_response(['error' => 'Arquivo vazio ou inválido.'], 400);
        }
        if ($size > $maxBytes) {
            json_response([
                'error' => sprintf('Arquivo excede o limite máximo de %dMB.', (int)MAX_UPLOAD_MB),
            ], 400);
        }

        $originalName = (string)($file['name'] ?? 'arquivo');
        $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));

        $allowedImages = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'];
        $allowedVideos = ['mp4', 'webm', 'mov'];

        $isImage = in_array($ext, $allowedImages, true);
        $isVideo = in_array($ext, $allowedVideos, true);

        if (!$isImage && !$isVideo) {
            json_response([
                'error' => 'Formato não suportado. Envie imagem (JPG/PNG/WebP/GIF/SVG) ou vídeo (MP4/WebM/MOV).',
            ], 400);
        }

        if (!$isAdmin && $isVideo) {
            json_response(['error' => 'Anexos de ajuste aceitam apenas imagens de referência.'], 400);
        }

        $tmpPath = (string)($file['tmp_name'] ?? '');
        if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
            json_response(['error' => 'Arquivo temporário de upload inválido.'], 400);
        }

        // Validação extra de MIME real via finfo quando disponível
        if (function_exists('finfo_open')) {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo !== false) {
                $detectedMime = (string)finfo_file($finfo, $tmpPath);
                finfo_close($finfo);
                if (
                    $detectedMime !== '' &&
                    !str_starts_with($detectedMime, 'image/') &&
                    !str_starts_with($detectedMime, 'video/') &&
                    $detectedMime !== 'application/octet-stream' &&
                    !($ext === 'svg' && str_contains($detectedMime, 'xml'))
                ) {
                    json_response(['error' => 'Conteúdo do arquivo não corresponde a uma imagem ou vídeo válido.'], 400);
                }
            }
        }

        if (!is_dir(UPLOAD_DIR) && !mkdir(UPLOAD_DIR, 0755, true) && !is_dir(UPLOAD_DIR)) {
            json_response(['error' => 'Não foi possível criar o diretório de uploads no servidor.'], 500);
        }

        $outName = time() . '-' . random_token(8) . '.' . $ext;
        $destPath = rtrim(UPLOAD_DIR, '/\\') . DIRECTORY_SEPARATOR . $outName;

        if (!move_uploaded_file($tmpPath, $destPath)) {
            json_response(['error' => 'Erro ao gravar arquivo enviado no diretório de uploads.'], 500);
        }
        @chmod($destPath, 0644);

        json_response([
            'url' => '/uploads/' . $outName,
            'kind' => $isVideo ? 'video' : 'image',
            'name' => basename($originalName),
        ]);
    }

    // =========================================================================
    // Portal do Cliente (Público via slug + token)
    // =========================================================================
    if (preg_match('#^/api/portal/([^/]+)$#', $path, $m) && $method === 'GET') {
        $slug = rawurldecode($m[1]);
        $token = trim((string)($_GET['t'] ?? ''));

        $stmtClient = $pdo->prepare('SELECT * FROM clients WHERE slug = :slug AND token = :token LIMIT 1');
        $stmtClient->execute([':slug' => $slug, ':token' => $token]);
        $clientRow = $stmtClient->fetch();

        if (!$clientRow) {
            json_response([
                'error' => 'Link inválido ou expirado. Solicite o link atualizado à agência.',
            ], 404);
        }

        $stmtCampaigns = $pdo->prepare(
            'SELECT * FROM campaigns WHERE client_id = :client_id ORDER BY created_at DESC'
        );
        $stmtCampaigns->execute([':client_id' => $clientRow['id']]);
        $campaignRows = $stmtCampaigns->fetchAll();

        $campaigns = array_map('serialize_campaign', $campaignRows);

        $requestedCampaignId = trim((string)($_GET['campaignId'] ?? ''));
        $activeCampaign = null;

        if ($requestedCampaignId !== '') {
            foreach ($campaigns as $cmp) {
                if ($cmp['id'] === $requestedCampaignId) {
                    $activeCampaign = $cmp;
                    break;
                }
            }
        }
        if ($activeCampaign === null) {
            foreach ($campaigns as $cmp) {
                if ($cmp['active'] === true) {
                    $activeCampaign = $cmp;
                    break;
                }
            }
        }
        if ($activeCampaign === null && isset($campaigns[0])) {
            $activeCampaign = $campaigns[0];
        }

        $posts = [];
        if ($activeCampaign !== null) {
            $stmtPosts = $pdo->prepare(
                'SELECT * FROM posts WHERE campaign_id = :campaign_id AND client_id = :client_id ORDER BY grid_order ASC, created_at ASC'
            );
            $stmtPosts->execute([
                ':campaign_id' => $activeCampaign['id'],
                ':client_id' => $clientRow['id'],
            ]);
            $posts = array_map(static function (array $p): array {
                unset($p['highResUrl'], $p['publishStatus'], $p['publishedAt'], $p['instagramPermalink']);
                return $p;
            }, hydrate_posts($pdo, $stmtPosts->fetchAll()));
        }

        json_response([
            'client' => serialize_client($clientRow, false), // omite `notes`
            'campaigns' => $campaigns,
            'activeCampaign' => $activeCampaign,
            'posts' => $posts,
        ]);
    }

    if (preg_match('#^/api/portal/([^/]+)/posts/([^/]+)/decision$#', $path, $m) && $method === 'POST') {
        $slug = rawurldecode($m[1]);
        $postId = rawurldecode($m[2]);
        $token = trim((string)($_GET['t'] ?? ''));

        $stmtClient = $pdo->prepare('SELECT id FROM clients WHERE slug = :slug AND token = :token LIMIT 1');
        $stmtClient->execute([':slug' => $slug, ':token' => $token]);
        $clientRow = $stmtClient->fetch();

        if (!$clientRow) {
            json_response(['error' => 'Link inválido ou expirado.'], 404);
        }

        $stmtPost = $pdo->prepare('SELECT * FROM posts WHERE id = :id AND client_id = :client_id LIMIT 1');
        $stmtPost->execute([':id' => $postId, ':client_id' => $clientRow['id']]);
        $postRow = $stmtPost->fetch();

        if (!$postRow) {
            json_response(['error' => 'Publicação não encontrada.'], 404);
        }

        $body = get_json_body();
        $authorName = trim((string)($body['authorName'] ?? ''));
        $action = (string)($body['action'] ?? '');
        $text = trim((string)($body['text'] ?? ''));
        $rawAttachments = is_array($body['attachments'] ?? null) ? $body['attachments'] : [];
        $attachments = normalize_attachments($rawAttachments);

        if ($authorName === '') {
            json_response(['error' => 'Informe o seu nome no topo da página antes de enviar.'], 400);
        }
        if (!in_array($action, ['approved', 'changes_requested', 'rejected', 'comment'], true)) {
            json_response(['error' => 'Ação inválida.'], 400);
        }
        if (($action === 'changes_requested' || $action === 'rejected') && $text === '' && $attachments === []) {
            json_response(['error' => 'Adicione um comentário ou imagem explicando o ajuste desejado.'], 400);
        }
        if ($action === 'comment' && $text === '' && $attachments === []) {
            json_response(['error' => 'Escreva um comentário ou anexe uma imagem.'], 400);
        }

        $now = now_mysql();
        $commentId = uuid_v4();

        $pdo->beginTransaction();
        try {
            if ($action !== 'comment') {
                $stmtUpdate = $pdo->prepare(
                    'UPDATE posts SET status = :status, updated_at = :updated_at WHERE id = :id AND client_id = :client_id'
                );
                $stmtUpdate->execute([
                    ':status' => $action,
                    ':updated_at' => $now,
                    ':id' => $postId,
                    ':client_id' => $clientRow['id'],
                ]);
            } else {
                $stmtUpdate = $pdo->prepare(
                    'UPDATE posts SET updated_at = :updated_at WHERE id = :id AND client_id = :client_id'
                );
                $stmtUpdate->execute([
                    ':updated_at' => $now,
                    ':id' => $postId,
                    ':client_id' => $clientRow['id'],
                ]);
            }

            $stmtInsertComment = $pdo->prepare(
                'INSERT INTO post_comments (id, post_id, author_name, author_role, action, text, attachments, created_at)
                 VALUES (:id, :post_id, :author_name, :author_role, :action, :text, :attachments, :created_at)'
            );
            $stmtInsertComment->execute([
                ':id' => $commentId,
                ':post_id' => $postId,
                ':author_name' => $authorName,
                ':author_role' => 'client',
                ':action' => $action,
                ':text' => $text,
                ':attachments' => json_encode($attachments, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':created_at' => $now,
            ]);

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        $stmtFreshPost = $pdo->prepare('SELECT * FROM posts WHERE id = :id LIMIT 1');
        $stmtFreshPost->execute([':id' => $postId]);
        $hydrated = hydrate_posts($pdo, [$stmtFreshPost->fetch()]);

        $stmtFreshComment = $pdo->prepare('SELECT * FROM post_comments WHERE id = :id LIMIT 1');
        $stmtFreshComment->execute([':id' => $commentId]);
        $commentRow = $stmtFreshComment->fetch();

        json_response([
            'post' => $hydrated[0],
            'comment' => serialize_comment($commentRow),
        ]);
    }

    // Solicitações de Criativo do Cliente: GET / POST /api/portal/:slug/requests?t=:token
    if (preg_match('#^/api/portal/([^/]+)/requests$#', $path, $m)) {
        $slug = rawurldecode($m[1]);
        $token = trim((string)($_GET['t'] ?? ''));

        $stmtClient = $pdo->prepare('SELECT id FROM clients WHERE slug = :slug AND token = :token LIMIT 1');
        $stmtClient->execute([':slug' => $slug, ':token' => $token]);
        $clientRow = $stmtClient->fetch();

        if (!$clientRow) {
            json_response(['error' => 'Link inválido ou expirado.'], 404);
        }

        if ($method === 'GET') {
            $stmtReqs = $pdo->prepare(
                'SELECT * FROM creative_requests WHERE client_id = :client_id ORDER BY created_at DESC'
            );
            $stmtReqs->execute([':client_id' => $clientRow['id']]);
            $requests = array_map(
                static fn(array $r): array => serialize_creative_request($r, false),
                $stmtReqs->fetchAll()
            );
            json_response(['requests' => $requests]);
        }

        if ($method === 'POST') {
            $body = get_json_body();
            $requesterName = trim((string)($body['requesterName'] ?? ''));
            $title = trim((string)($body['title'] ?? ''));
            $headlineText = trim((string)($body['headlineText'] ?? ''));
            $briefingDetails = trim((string)($body['briefingDetails'] ?? ''));
            $cta = trim((string)($body['cta'] ?? ''));
            $captionIdeas = trim((string)($body['captionIdeas'] ?? ''));

            if ($requesterName === '') {
                json_response(['error' => 'Informe o seu nome antes de enviar a solicitação.'], 400);
            }
            if ($title === '') {
                json_response(['error' => 'Dê um título curto para a sua solicitação de criativo.'], 400);
            }
            if ($headlineText === '' && $briefingDetails === '') {
                json_response(['error' => 'Preencha as informações da arte ou descreva a ideia do criativo.'], 400);
            }

            $allowedFormats = ['feed', 'carousel', 'reels', 'story', 'combo', 'other'];
            $allowedGoals = ['vender', 'divulgar_evento', 'educar_autoridade', 'engajar', 'institucional', 'outro'];
            $allowedPriorities = ['normal', 'alta', 'urgente'];

            $format = in_array((string)($body['format'] ?? ''), $allowedFormats, true)
                ? (string)$body['format']
                : 'feed';
            $goal = in_array((string)($body['goal'] ?? ''), $allowedGoals, true)
                ? (string)$body['goal']
                : 'vender';
            $priority = in_array((string)($body['priority'] ?? ''), $allowedPriorities, true)
                ? (string)$body['priority']
                : 'normal';
            $quantity = max(1, min(50, (int)($body['quantity'] ?? 1)));

            $desiredDateRaw = trim((string)($body['desiredDate'] ?? ''));
            $desiredDate = preg_match('/^\d{4}-\d{2}-\d{2}$/', $desiredDateRaw) ? $desiredDateRaw : null;

            $links = [];
            if (is_array($body['referenceLinks'] ?? null)) {
                foreach ($body['referenceLinks'] as $l) {
                    $s = trim((string)$l);
                    if ($s !== '') {
                        $links[] = $s;
                    }
                    if (count($links) >= 10) {
                        break;
                    }
                }
            }
            $attachments = array_slice(
                normalize_attachments(is_array($body['attachments'] ?? null) ? $body['attachments'] : []),
                0,
                12
            );

            $reqId = 'req_' . random_token(10);
            $now = now_mysql();

            $stmtIns = $pdo->prepare(
                'INSERT INTO creative_requests (
                    id, client_id, requester_name, title, format, quantity, goal, desired_date,
                    priority, headline_text, briefing_details, cta, caption_ideas, reference_links,
                    attachments, status, admin_notes, agency_response, linked_post_id, created_at, updated_at
                ) VALUES (
                    :id, :client_id, :requester_name, :title, :format, :quantity, :goal, :desired_date,
                    :priority, :headline_text, :briefing_details, :cta, :caption_ideas, :reference_links,
                    :attachments, "new", "", "", NULL, :created_at, :updated_at
                )'
            );
            $stmtIns->execute([
                ':id' => $reqId,
                ':client_id' => $clientRow['id'],
                ':requester_name' => $requesterName,
                ':title' => $title,
                ':format' => $format,
                ':quantity' => $quantity,
                ':goal' => $goal,
                ':desired_date' => $desiredDate,
                ':priority' => $priority,
                ':headline_text' => $headlineText,
                ':briefing_details' => $briefingDetails,
                ':cta' => $cta,
                ':caption_ideas' => $captionIdeas,
                ':reference_links' => json_encode($links, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':attachments' => json_encode($attachments, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':created_at' => $now,
                ':updated_at' => $now,
            ]);

            $stmtCreated = $pdo->prepare('SELECT * FROM creative_requests WHERE id = :id LIMIT 1');
            $stmtCreated->execute([':id' => $reqId]);
            json_response(['request' => serialize_creative_request($stmtCreated->fetch(), false)], 201);
        }
    }

    // =========================================================================
    // Rotas Administrativas (/api/admin/*)
    // =========================================================================
    if (str_starts_with($path, '/api/admin/')) {
        require_admin($pdo);

        // GET /api/admin/calendar (?clientId=...&campaignId=...&month=YYYY-MM)
        if ($path === '/api/admin/calendar' && $method === 'GET') {
            $clientId = trim((string)($_GET['clientId'] ?? ''));
            $campaignId = trim((string)($_GET['campaignId'] ?? ''));
            $month = trim((string)($_GET['month'] ?? ''));

            $where = [];
            $params = [];
            if ($clientId !== '') {
                $where[] = 'client_id = :client_id';
                $params[':client_id'] = $clientId;
            }
            if ($campaignId !== '') {
                $where[] = 'campaign_id = :campaign_id';
                $params[':campaign_id'] = $campaignId;
            }
            if ($month !== '' && preg_match('/^\d{4}-\d{2}$/', $month)) {
                $where[] = 'scheduled_date >= :month_start AND scheduled_date <= :month_end';
                $params[':month_start'] = $month . '-01';
                $params[':month_end'] = date('Y-m-t', strtotime($month . '-01'));
            }

            $sqlPosts = 'SELECT * FROM posts';
            if ($where !== []) {
                $sqlPosts .= ' WHERE ' . implode(' AND ', $where);
            }
            $sqlPosts .= ' ORDER BY scheduled_date ASC, COALESCE(scheduled_time, "23:59") ASC, grid_order ASC';

            $stmtPosts = $pdo->prepare($sqlPosts);
            $stmtPosts->execute($params);
            $posts = hydrate_posts($pdo, $stmtPosts->fetchAll());

            if ($clientId !== '') {
                $stmtCamps = $pdo->prepare('SELECT * FROM campaigns WHERE client_id = :client_id ORDER BY created_at DESC');
                $stmtCamps->execute([':client_id' => $clientId]);
                $campRows = $stmtCamps->fetchAll();
            } else {
                $campRows = $pdo->query('SELECT * FROM campaigns ORDER BY created_at DESC')->fetchAll();
            }

            json_response([
                'posts' => $posts,
                'campaigns' => array_map('serialize_campaign', $campRows),
            ]);
        }

        // GET /api/admin/requests (?clientId=...&status=...)
        if ($path === '/api/admin/requests' && $method === 'GET') {
            $clientId = trim((string)($_GET['clientId'] ?? ''));
            $status = trim((string)($_GET['status'] ?? ''));

            $where = [];
            $params = [];
            if ($clientId !== '') {
                $where[] = 'client_id = :client_id';
                $params[':client_id'] = $clientId;
            }
            if ($status !== '') {
                $where[] = 'status = :status';
                $params[':status'] = $status;
            }

            $sql = 'SELECT * FROM creative_requests';
            if ($where !== []) {
                $sql .= ' WHERE ' . implode(' AND ', $where);
            }
            $sql .= ' ORDER BY created_at DESC';

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $requests = array_map(
                static fn(array $r): array => serialize_creative_request($r, true),
                $stmt->fetchAll()
            );
            json_response(['requests' => $requests]);
        }

        // PUT / DELETE /api/admin/requests/:id
        if (preg_match('#^/api/admin/requests/([^/]+)$#', $path, $m)) {
            $rid = rawurldecode($m[1]);
            $stmtFind = $pdo->prepare('SELECT * FROM creative_requests WHERE id = :id LIMIT 1');
            $stmtFind->execute([':id' => $rid]);
            $current = $stmtFind->fetch();

            if (!$current) {
                json_response(['error' => 'Solicitação não encontrada.'], 404);
            }

            if ($method === 'PUT') {
                $body = get_json_body();
                $allowedStatuses = ['new', 'in_review', 'in_production', 'delivered', 'archived'];
                $allowedPriorities = ['normal', 'alta', 'urgente'];

                $status = array_key_exists('status', $body) && in_array((string)$body['status'], $allowedStatuses, true)
                    ? (string)$body['status']
                    : (string)$current['status'];
                $priority = array_key_exists('priority', $body) && in_array((string)$body['priority'], $allowedPriorities, true)
                    ? (string)$body['priority']
                    : (string)$current['priority'];
                $adminNotes = array_key_exists('adminNotes', $body)
                    ? (string)$body['adminNotes']
                    : (string)($current['admin_notes'] ?? '');
                $agencyResponse = array_key_exists('agencyResponse', $body)
                    ? (string)$body['agencyResponse']
                    : (string)($current['agency_response'] ?? '');
                $linkedPostId = array_key_exists('linkedPostId', $body)
                    ? (trim((string)$body['linkedPostId']) !== '' ? trim((string)$body['linkedPostId']) : null)
                    : ($current['linked_post_id'] ?? null);

                $stmtUpd = $pdo->prepare(
                    'UPDATE creative_requests SET
                        status = :status,
                        priority = :priority,
                        admin_notes = :admin_notes,
                        agency_response = :agency_response,
                        linked_post_id = :linked_post_id,
                        updated_at = :updated_at
                     WHERE id = :id'
                );
                $stmtUpd->execute([
                    ':status' => $status,
                    ':priority' => $priority,
                    ':admin_notes' => $adminNotes,
                    ':agency_response' => $agencyResponse,
                    ':linked_post_id' => $linkedPostId,
                    ':updated_at' => now_mysql(),
                    ':id' => $rid,
                ]);

                $stmtFind->execute([':id' => $rid]);
                json_response(['request' => serialize_creative_request($stmtFind->fetch(), true)]);
            }

            if ($method === 'DELETE') {
                $stmtDel = $pdo->prepare('DELETE FROM creative_requests WHERE id = :id');
                $stmtDel->execute([':id' => $rid]);
                json_response(['ok' => true]);
            }
        }

        // GET /api/admin/clients
        if ($path === '/api/admin/clients' && $method === 'GET') {
            $rows = $pdo->query('SELECT * FROM clients ORDER BY created_at DESC')->fetchAll();
            $clients = array_map(static fn(array $r): array => serialize_client($r, true), $rows);
            json_response(['clients' => $clients]);
        }

        // POST /api/admin/clients
        if ($path === '/api/admin/clients' && $method === 'POST') {
            $body = get_json_body();
            $name = trim((string)($body['name'] ?? ''));
            if ($name === '') {
                json_response(['error' => 'Nome do cliente é obrigatório.'], 400);
            }

            $slug = slugify((string)($body['slug'] ?? $name));
            $stmtSlug = $pdo->prepare('SELECT id FROM clients WHERE slug = :slug LIMIT 1');
            $stmtSlug->execute([':slug' => $slug]);
            if ($stmtSlug->fetch()) {
                $slug .= '-' . random_token(4);
            }

            $now = now_mysql();
            $clientId = 'cli_' . random_token(10);
            $token = random_token(16);
            $instagramHandle = ltrim(trim((string)($body['instagramHandle'] ?? $slug)), '@');
            $displayName = trim((string)($body['displayName'] ?? $name));
            $businessCategory = trim((string)($body['businessCategory'] ?? ''));
            $bio = trim((string)($body['bio'] ?? ''));
            $bioLink = trim((string)($body['bioLink'] ?? ''));
            $avatarUrl = (string)($body['avatarUrl'] ?? '');
            $bannerUrl = (string)($body['bannerUrl'] ?? '');
            $accentColor = trim((string)($body['accentColor'] ?? '#152840')) ?: '#152840';
            $highlights = normalize_highlights(is_array($body['highlights'] ?? null) ? $body['highlights'] : []);
            $brandIdentityEnabled = !empty($body['brandIdentityEnabled']) ? 1 : 0;
            $brandIdentityJson = null;
            if (isset($body['brandIdentity']) && is_array($body['brandIdentity'])) {
                $encodedBrand = json_encode($body['brandIdentity'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                $brandIdentityJson = $encodedBrand !== false ? $encodedBrand : null;
            }
            $notes = (string)($body['notes'] ?? '');

            $monthsPt = [
                1 => 'Janeiro', 2 => 'Fevereiro', 3 => 'Março', 4 => 'Abril',
                5 => 'Maio', 6 => 'Junho', 7 => 'Julho', 8 => 'Agosto',
                9 => 'Setembro', 10 => 'Outubro', 11 => 'Novembro', 12 => 'Dezembro',
            ];
            $dtNow = new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo'));
            $monthName = $monthsPt[(int)$dtNow->format('n')] ?? 'Mês';
            $year = $dtNow->format('Y');
            $campaignId = 'cmp_' . random_token(10);

            $pdo->beginTransaction();
            try {
                $stmtInsertClient = $pdo->prepare(
                    'INSERT INTO clients (
                        id, name, slug, token, instagram_handle, display_name, business_category,
                        bio, bio_link, avatar_url, banner_url, accent_color, highlights,
                        brand_identity_enabled, brand_identity, notes, created_at
                    ) VALUES (
                        :id, :name, :slug, :token, :instagram_handle, :display_name, :business_category,
                        :bio, :bio_link, :avatar_url, :banner_url, :accent_color, :highlights,
                        :brand_identity_enabled, :brand_identity, :notes, :created_at
                    )'
                );
                $stmtInsertClient->execute([
                    ':id' => $clientId,
                    ':name' => $name,
                    ':slug' => $slug,
                    ':token' => $token,
                    ':instagram_handle' => $instagramHandle,
                    ':display_name' => $displayName,
                    ':business_category' => $businessCategory,
                    ':bio' => $bio,
                    ':bio_link' => $bioLink,
                    ':avatar_url' => $avatarUrl,
                    ':banner_url' => $bannerUrl,
                    ':accent_color' => $accentColor,
                    ':highlights' => json_encode($highlights, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                    ':brand_identity_enabled' => $brandIdentityEnabled,
                    ':brand_identity' => $brandIdentityJson,
                    ':notes' => $notes,
                    ':created_at' => $now,
                ]);

                // Cria campanha inicial ativa para o admin já poder subir posts
                $stmtInsertCampaign = $pdo->prepare(
                    'INSERT INTO campaigns (id, client_id, title, subtitle, description, active, created_at)
                     VALUES (:id, :client_id, :title, :subtitle, :description, 1, :created_at)'
                );
                $stmtInsertCampaign->execute([
                    ':id' => $campaignId,
                    ':client_id' => $clientId,
                    ':title' => "{$monthName} {$year}",
                    ':subtitle' => 'Aprovação do grid de ' . strtolower($monthName),
                    ':description' => 'Veja as publicações e os stories como vão aparecer no perfil e decida cada uma: Aprovar, Pedir ajustes ou Reprovar.',
                    ':created_at' => $now,
                ]);

                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }

            $stmtCreated = $pdo->prepare('SELECT * FROM clients WHERE id = :id LIMIT 1');
            $stmtCreated->execute([':id' => $clientId]);
            json_response(['client' => serialize_client($stmtCreated->fetch(), true)], 201);
        }

        // PUT / DELETE /api/admin/clients/:id
        if (preg_match('#^/api/admin/clients/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            $stmtFind = $pdo->prepare('SELECT * FROM clients WHERE id = :id LIMIT 1');
            $stmtFind->execute([':id' => $id]);
            $current = $stmtFind->fetch();

            if (!$current) {
                json_response(['error' => 'Cliente não encontrado.'], 404);
            }

            if ($method === 'PUT') {
                $body = get_json_body();
                $nextSlug = isset($body['slug']) && trim((string)$body['slug']) !== ''
                    ? slugify((string)$body['slug'])
                    : (string)$current['slug'];

                if ($nextSlug !== (string)$current['slug']) {
                    $stmtDup = $pdo->prepare('SELECT id FROM clients WHERE slug = :slug AND id <> :id LIMIT 1');
                    $stmtDup->execute([':slug' => $nextSlug, ':id' => $id]);
                    if ($stmtDup->fetch()) {
                        json_response(['error' => 'Já existe outro cliente usando este slug.'], 400);
                    }
                }

                $name = array_key_exists('name', $body) ? trim((string)$body['name']) : (string)$current['name'];
                if ($name === '') {
                    json_response(['error' => 'Nome do cliente é obrigatório.'], 400);
                }

                $instagramHandle = array_key_exists('instagramHandle', $body)
                    ? ltrim(trim((string)$body['instagramHandle']), '@')
                    : (string)$current['instagram_handle'];

                $highlightsJson = array_key_exists('highlights', $body) && is_array($body['highlights'])
                    ? json_encode(normalize_highlights($body['highlights']), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
                    : (string)$current['highlights'];

                $brandIdentityEnabled = array_key_exists('brandIdentityEnabled', $body)
                    ? (!empty($body['brandIdentityEnabled']) ? 1 : 0)
                    : (int)($current['brand_identity_enabled'] ?? 0);

                if (array_key_exists('brandIdentity', $body)) {
                    if (is_array($body['brandIdentity'])) {
                        $encodedBrand = json_encode($body['brandIdentity'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                        $brandIdentityJson = $encodedBrand !== false ? $encodedBrand : null;
                    } else {
                        $brandIdentityJson = null;
                    }
                } else {
                    $brandIdentityJson = $current['brand_identity'] ?? null;
                }

                $stmtUpdate = $pdo->prepare(
                    'UPDATE clients SET
                        name = :name,
                        slug = :slug,
                        instagram_handle = :instagram_handle,
                        display_name = :display_name,
                        business_category = :business_category,
                        bio = :bio,
                        bio_link = :bio_link,
                        avatar_url = :avatar_url,
                        banner_url = :banner_url,
                        accent_color = :accent_color,
                        highlights = :highlights,
                        brand_identity_enabled = :brand_identity_enabled,
                        brand_identity = :brand_identity,
                        notes = :notes
                     WHERE id = :id'
                );
                $stmtUpdate->execute([
                    ':name' => $name,
                    ':slug' => $nextSlug,
                    ':instagram_handle' => $instagramHandle,
                    ':display_name' => array_key_exists('displayName', $body) ? trim((string)$body['displayName']) : (string)$current['display_name'],
                    ':business_category' => array_key_exists('businessCategory', $body) ? trim((string)$body['businessCategory']) : (string)$current['business_category'],
                    ':bio' => array_key_exists('bio', $body) ? trim((string)$body['bio']) : (string)$current['bio'],
                    ':bio_link' => array_key_exists('bioLink', $body) ? trim((string)$body['bioLink']) : (string)$current['bio_link'],
                    ':avatar_url' => array_key_exists('avatarUrl', $body) ? (string)$body['avatarUrl'] : (string)$current['avatar_url'],
                    ':banner_url' => array_key_exists('bannerUrl', $body) ? (string)$body['bannerUrl'] : (string)$current['banner_url'],
                    ':accent_color' => array_key_exists('accentColor', $body) ? (string)$body['accentColor'] : (string)$current['accent_color'],
                    ':highlights' => $highlightsJson,
                    ':brand_identity_enabled' => $brandIdentityEnabled,
                    ':brand_identity' => $brandIdentityJson,
                    ':notes' => array_key_exists('notes', $body) ? (string)$body['notes'] : (string)$current['notes'],
                    ':id' => $id,
                ]);

                $stmtFind->execute([':id' => $id]);
                json_response(['client' => serialize_client($stmtFind->fetch(), true)]);
            }

            if ($method === 'DELETE') {
                $stmtDel = $pdo->prepare('DELETE FROM clients WHERE id = :id');
                $stmtDel->execute([':id' => $id]);
                json_response(['ok' => true]);
            }
        }

        // POST /api/admin/clients/:id/regenerate-token
        if (preg_match('#^/api/admin/clients/([^/]+)/regenerate-token$#', $path, $m) && $method === 'POST') {
            $id = rawurldecode($m[1]);
            $stmtFind = $pdo->prepare('SELECT * FROM clients WHERE id = :id LIMIT 1');
            $stmtFind->execute([':id' => $id]);
            if (!$stmtFind->fetch()) {
                json_response(['error' => 'Cliente não encontrado.'], 404);
            }

            $newToken = random_token(16);
            $stmtUpd = $pdo->prepare('UPDATE clients SET token = :token WHERE id = :id');
            $stmtUpd->execute([':token' => $newToken, ':id' => $id]);

            $stmtFind->execute([':id' => $id]);
            json_response(['client' => serialize_client($stmtFind->fetch(), true)]);
        }

        // GET / POST /api/admin/clients/:clientId/campaigns
        if (preg_match('#^/api/admin/clients/([^/]+)/campaigns$#', $path, $m)) {
            $clientId = rawurldecode($m[1]);

            if ($method === 'GET') {
                $stmt = $pdo->prepare(
                    'SELECT * FROM campaigns WHERE client_id = :client_id ORDER BY created_at DESC'
                );
                $stmt->execute([':client_id' => $clientId]);
                $campaigns = array_map('serialize_campaign', $stmt->fetchAll());
                json_response(['campaigns' => $campaigns]);
            }

            if ($method === 'POST') {
                $stmtClient = $pdo->prepare('SELECT id FROM clients WHERE id = :id LIMIT 1');
                $stmtClient->execute([':id' => $clientId]);
                if (!$stmtClient->fetch()) {
                    json_response(['error' => 'Cliente não encontrado.'], 404);
                }

                $body = get_json_body();
                $title = trim((string)($body['title'] ?? ''));
                if ($title === '') {
                    json_response(['error' => 'Título da campanha/mês é obrigatório.'], 400);
                }

                $campaignId = 'cmp_' . random_token(10);
                $now = now_mysql();
                $subtitle = trim((string)($body['subtitle'] ?? "Aprovação · {$title}"));
                $description = trim((string)(
                    $body['description']
                    ?? 'Veja as publicações e os stories como vão aparecer no perfil e decida cada uma: Aprovar, Pedir ajustes ou Reprovar.'
                ));
                $active = array_key_exists('active', $body) ? ((bool)$body['active'] ? 1 : 0) : 1;

                $stmtIns = $pdo->prepare(
                    'INSERT INTO campaigns (id, client_id, title, subtitle, description, active, created_at)
                     VALUES (:id, :client_id, :title, :subtitle, :description, :active, :created_at)'
                );
                $stmtIns->execute([
                    ':id' => $campaignId,
                    ':client_id' => $clientId,
                    ':title' => $title,
                    ':subtitle' => $subtitle,
                    ':description' => $description,
                    ':active' => $active,
                    ':created_at' => $now,
                ]);

                $stmtCreated = $pdo->prepare('SELECT * FROM campaigns WHERE id = :id LIMIT 1');
                $stmtCreated->execute([':id' => $campaignId]);
                json_response(['campaign' => serialize_campaign($stmtCreated->fetch())], 201);
            }
        }

        // POST /api/admin/clients/:clientId/campaigns/restore (multipart/form-data, campo `file` = `.zip`)
        if (preg_match('#^/api/admin/clients/([^/]+)/campaigns/restore$#', $path, $m) && $method === 'POST') {
            $clientId = rawurldecode($m[1]);
            $stmtClient = $pdo->prepare('SELECT id FROM clients WHERE id = :id LIMIT 1');
            $stmtClient->execute([':id' => $clientId]);
            if (!$stmtClient->fetch()) {
                json_response(['error' => 'Cliente não encontrado.'], 404);
            }

            if (!class_exists('ZipArchive')) {
                json_response(['error' => 'Extensão ZipArchive do PHP não está habilitada no servidor.'], 500);
            }

            if (!isset($_FILES['file'])) {
                json_response([
                    'error' => 'Nenhum arquivo .zip enviado. Verifique upload_max_filesize e post_max_size no PHP se o backup for grande.',
                ], 400);
            }

            $file = $_FILES['file'];
            $uploadError = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);
            if ($uploadError !== UPLOAD_ERR_OK) {
                $errMsg = match ($uploadError) {
                    UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => sprintf(
                        'Arquivo excede o limite permitido pelo servidor (%dMB).',
                        (int)MAX_UPLOAD_MB
                    ),
                    UPLOAD_ERR_PARTIAL => 'Upload do backup interrompido antes de concluir.',
                    UPLOAD_ERR_NO_FILE => 'Nenhum arquivo .zip enviado.',
                    default => 'Falha ao processar upload do arquivo .zip.',
                };
                json_response(['error' => $errMsg], 400);
            }

            $size = (int)($file['size'] ?? 0);
            $tmpZipPath = (string)($file['tmp_name'] ?? '');
            if ($size <= 0 || $tmpZipPath === '' || !is_uploaded_file($tmpZipPath)) {
                json_response(['error' => 'Arquivo .zip temporário inválido.'], 400);
            }

            $zip = new ZipArchive();
            if ($zip->open($tmpZipPath) !== true) {
                json_response(['error' => 'Arquivo inválido. Envie um backup .zip válido.'], 400);
            }

            $closeZipAndError = static function (string $msg, int $status = 400) use ($zip): void {
                @$zip->close();
                json_response(['error' => $msg], $status);
            };

            $manifestRaw = $zip->getFromName('manifest.json');
            if ($manifestRaw === false) {
                $closeZipAndError('Backup inválido: manifest.json não encontrado dentro do .zip.', 400);
            }

            $manifest = json_decode($manifestRaw, true);
            if (json_last_error() !== JSON_ERROR_NONE || !is_array($manifest)) {
                $closeZipAndError('manifest.json corrompido dentro do backup.', 400);
            }

            if (
                empty($manifest['campaign']) ||
                !is_array($manifest['campaign']) ||
                !isset($manifest['posts']) ||
                !is_array($manifest['posts'])
            ) {
                $closeZipAndError('Estrutura do backup inválida.', 400);
            }

            $cmpData = $manifest['campaign'];
            $origCampaignTitle = trim((string)($cmpData['title'] ?? ''));
            if ($origCampaignTitle === '') {
                $closeZipAndError('Backup inválido: campanha sem título em manifest.json.', 400);
            }

            if (!is_dir(UPLOAD_DIR) && !mkdir(UPLOAD_DIR, 0755, true) && !is_dir(UPLOAD_DIR)) {
                $closeZipAndError('Não foi possível criar o diretório de uploads no servidor.', 500);
            }

            $allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'mp4', 'webm', 'mov'];
            $uploadDirBase = rtrim(UPLOAD_DIR, '/\\') . DIRECTORY_SEPARATOR;
            $filesRestored = 0;

            for ($i = 0; $i < $zip->numFiles; $i++) {
                $stat = $zip->statIndex($i);
                if (!is_array($stat)) {
                    continue;
                }
                $entryName = str_replace('\\', '/', (string)($stat['name'] ?? ''));
                if ($entryName === '' || str_ends_with($entryName, '/') || !str_starts_with($entryName, 'uploads/')) {
                    continue;
                }

                $rel = substr($entryName, strlen('uploads/'));
                $base = basename($entryName);
                if (
                    $rel === '' ||
                    $base === '' ||
                    $base === '.' ||
                    $base === '..' ||
                    $base !== $rel ||
                    str_contains($entryName, '..') ||
                    str_contains($base, "\0")
                ) {
                    continue;
                }

                $ext = strtolower(pathinfo($base, PATHINFO_EXTENSION));
                if (!in_array($ext, $allowedExts, true)) {
                    continue;
                }

                $destPath = $uploadDirBase . $base;
                if (file_exists($destPath)) {
                    continue;
                }

                $inStream = $zip->getStream($entryName);
                if ($inStream === false) {
                    continue;
                }
                $outStream = @fopen($destPath, 'wb');
                if ($outStream === false) {
                    fclose($inStream);
                    $closeZipAndError('Erro ao gravar mídia restaurada no diretório de uploads.', 500);
                }

                $copied = stream_copy_to_stream($inStream, $outStream);
                fclose($inStream);
                fclose($outStream);

                if ($copied === false) {
                    @unlink($destPath);
                    $closeZipAndError('Falha ao extrair mídia do arquivo .zip.', 500);
                }

                @chmod($destPath, 0644);
                $filesRestored++;
            }

            $zip->close();

            $allowedFormats = ['feed', 'carousel', 'reels', 'story'];
            $allowedStatuses = ['pending', 'approved', 'changes_requested', 'rejected'];
            $allowedCommentActions = ['comment', 'approved', 'changes_requested', 'rejected', 'revised'];

            $pdo->beginTransaction();
            try {
                $origCampaignId = trim((string)($cmpData['id'] ?? ''));
                $hasCampaignCollision = false;
                if ($origCampaignId !== '') {
                    $stmtCheckCamp = $pdo->prepare('SELECT 1 FROM campaigns WHERE id = :id LIMIT 1');
                    $stmtCheckCamp->execute([':id' => $origCampaignId]);
                    $hasCampaignCollision = (bool)$stmtCheckCamp->fetchColumn();
                }

                $newCampaignId = ($origCampaignId === '' || $hasCampaignCollision)
                    ? 'cmp_' . random_token(10)
                    : $origCampaignId;

                $restoredTitle = $hasCampaignCollision
                    ? $origCampaignTitle . ' (Restaurado)'
                    : $origCampaignTitle;

                $stmtInsCamp = $pdo->prepare(
                    'INSERT INTO campaigns (id, client_id, title, subtitle, description, active, created_at)
                     VALUES (:id, :client_id, :title, :subtitle, :description, :active, :created_at)'
                );
                $stmtInsCamp->execute([
                    ':id' => $newCampaignId,
                    ':client_id' => $clientId,
                    ':title' => $restoredTitle,
                    ':subtitle' => trim((string)($cmpData['subtitle'] ?? '')),
                    ':description' => (string)($cmpData['description'] ?? ''),
                    ':active' => array_key_exists('active', $cmpData) ? ((bool)$cmpData['active'] ? 1 : 0) : 1,
                    ':created_at' => iso_to_mysql(isset($cmpData['createdAt']) ? (string)$cmpData['createdAt'] : null),
                ]);

                $stmtCheckPost = $pdo->prepare('SELECT 1 FROM posts WHERE id = :id LIMIT 1');
                $stmtCheckMedia = $pdo->prepare('SELECT 1 FROM post_media WHERE id = :id LIMIT 1');
                $stmtCheckComment = $pdo->prepare('SELECT 1 FROM post_comments WHERE id = :id LIMIT 1');

                $stmtInsPost = $pdo->prepare(
                    'INSERT INTO posts (
                        id, campaign_id, client_id, format, title, category, caption,
                        scheduled_date, scheduled_time, high_res_url, status, publish_status,
                        published_at, instagram_permalink, grid_order, created_at, updated_at
                    ) VALUES (
                        :id, :campaign_id, :client_id, :format, :title, :category, :caption,
                        :scheduled_date, :scheduled_time, :high_res_url, :status, :publish_status,
                        :published_at, :instagram_permalink, :grid_order, :created_at, :updated_at
                    )'
                );
                $stmtInsMedia = $pdo->prepare(
                    'INSERT INTO post_media (id, post_id, url, kind, poster_url, sort_order)
                     VALUES (:id, :post_id, :url, :kind, :poster_url, :sort_order)'
                );
                $stmtInsComment = $pdo->prepare(
                    'INSERT INTO post_comments (id, post_id, author_name, author_role, action, text, attachments, created_at)
                     VALUES (:id, :post_id, :author_name, :author_role, :action, :text, :attachments, :created_at)'
                );

                $postsRestored = 0;
                foreach ($manifest['posts'] as $pData) {
                    if (!is_array($pData)) {
                        continue;
                    }

                    $origPostId = trim((string)($pData['id'] ?? ''));
                    if ($hasCampaignCollision || $origPostId === '') {
                        $newPostId = 'post_' . random_token(10);
                    } else {
                        $stmtCheckPost->execute([':id' => $origPostId]);
                        $newPostId = $stmtCheckPost->fetchColumn()
                            ? 'post_' . random_token(10)
                            : $origPostId;
                    }

                    $format = (string)($pData['format'] ?? 'feed');
                    if (!in_array($format, $allowedFormats, true)) {
                        $format = 'feed';
                    }

                    $status = (string)($pData['status'] ?? 'pending');
                    if (!in_array($status, $allowedStatuses, true)) {
                        $status = 'pending';
                    }

                    $rawDate = trim((string)($pData['scheduledDate'] ?? ''));
                    $scheduledDate = preg_match('/^\d{4}-\d{2}-\d{2}/', $rawDate, $dm)
                        ? $dm[0]
                        : date('Y-m-d');

                    if (array_key_exists('scheduledTime', $pData)) {
                        $rawTime = trim((string)($pData['scheduledTime'] ?? ''));
                        $scheduledTime = $rawTime !== '' ? substr($rawTime, 0, 10) : null;
                    } else {
                        $scheduledTime = '18:00';
                    }

                    $allowedPublishStatuses = ['not_scheduled', 'scheduled', 'published', 'failed'];
                    $restoredPubStatus = (string)($pData['publishStatus'] ?? 'not_scheduled');
                    if (!in_array($restoredPubStatus, $allowedPublishStatuses, true)) {
                        $restoredPubStatus = 'not_scheduled';
                    }

                    $stmtInsPost->execute([
                        ':id' => $newPostId,
                        ':campaign_id' => $newCampaignId,
                        ':client_id' => $clientId,
                        ':format' => $format,
                        ':title' => trim((string)($pData['title'] ?? 'Publicação')) ?: 'Publicação',
                        ':category' => strtoupper(trim((string)($pData['category'] ?? ''))),
                        ':caption' => (string)($pData['caption'] ?? ''),
                        ':scheduled_date' => $scheduledDate,
                        ':scheduled_time' => $scheduledTime,
                        ':high_res_url' => isset($pData['highResUrl']) && trim((string)$pData['highResUrl']) !== ''
                            ? trim((string)$pData['highResUrl'])
                            : null,
                        ':status' => $status,
                        ':publish_status' => $restoredPubStatus,
                        ':published_at' => !empty($pData['publishedAt']) ? iso_to_mysql((string)$pData['publishedAt']) : null,
                        ':instagram_permalink' => isset($pData['instagramPermalink']) && trim((string)$pData['instagramPermalink']) !== ''
                            ? trim((string)$pData['instagramPermalink'])
                            : null,
                        ':grid_order' => (int)($pData['gridOrder'] ?? ($postsRestored + 1)),
                        ':created_at' => iso_to_mysql(isset($pData['createdAt']) ? (string)$pData['createdAt'] : null),
                        ':updated_at' => iso_to_mysql(isset($pData['updatedAt']) ? (string)$pData['updatedAt'] : null),
                    ]);

                    $mediaItems = is_array($pData['media'] ?? null) ? array_values($pData['media']) : [];
                    foreach ($mediaItems as $mIdx => $mData) {
                        if (!is_array($mData) || trim((string)($mData['url'] ?? '')) === '') {
                            continue;
                        }

                        $origMediaId = trim((string)($mData['id'] ?? ''));
                        if ($hasCampaignCollision || $origMediaId === '') {
                            $newMediaId = uuid_v4();
                        } else {
                            $stmtCheckMedia->execute([':id' => $origMediaId]);
                            $newMediaId = $stmtCheckMedia->fetchColumn() ? uuid_v4() : $origMediaId;
                        }

                        $stmtInsMedia->execute([
                            ':id' => $newMediaId,
                            ':post_id' => $newPostId,
                            ':url' => (string)$mData['url'],
                            ':kind' => ($mData['kind'] ?? '') === 'video' ? 'video' : 'image',
                            ':poster_url' => !empty($mData['posterUrl']) ? (string)$mData['posterUrl'] : null,
                            ':sort_order' => isset($mData['sortOrder']) ? (int)$mData['sortOrder'] : $mIdx,
                        ]);
                    }

                    $commentItems = is_array($pData['comments'] ?? null) ? array_values($pData['comments']) : [];
                    foreach ($commentItems as $cData) {
                        if (!is_array($cData)) {
                            continue;
                        }

                        $origCommentId = trim((string)($cData['id'] ?? ''));
                        if ($hasCampaignCollision || $origCommentId === '') {
                            $newCommentId = uuid_v4();
                        } else {
                            $stmtCheckComment->execute([':id' => $origCommentId]);
                            $newCommentId = $stmtCheckComment->fetchColumn() ? uuid_v4() : $origCommentId;
                        }

                        $commentAction = (string)($cData['action'] ?? 'comment');
                        if (!in_array($commentAction, $allowedCommentActions, true)) {
                            $commentAction = 'comment';
                        }

                        $attachments = normalize_attachments(
                            is_array($cData['attachments'] ?? null) ? $cData['attachments'] : []
                        );

                        $stmtInsComment->execute([
                            ':id' => $newCommentId,
                            ':post_id' => $newPostId,
                            ':author_name' => (string)($cData['authorName'] ?? ''),
                            ':author_role' => ($cData['authorRole'] ?? '') === 'admin' ? 'admin' : 'client',
                            ':action' => $commentAction,
                            ':text' => (string)($cData['text'] ?? ''),
                            ':attachments' => json_encode($attachments, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                            ':created_at' => iso_to_mysql(isset($cData['createdAt']) ? (string)$cData['createdAt'] : null),
                        ]);
                    }

                    $postsRestored++;
                }

                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }

            $stmtRestored = $pdo->prepare('SELECT * FROM campaigns WHERE id = :id LIMIT 1');
            $stmtRestored->execute([':id' => $newCampaignId]);
            json_response([
                'campaign' => serialize_campaign($stmtRestored->fetch()),
                'postsRestored' => $postsRestored,
                'filesRestored' => $filesRestored,
            ], 201);
        }

        // GET /api/admin/campaigns/:campaignId/storage
        if (preg_match('#^/api/admin/campaigns/([^/]+)/storage$#', $path, $m) && $method === 'GET') {
            $cid = rawurldecode($m[1]);
            $stmtCamp = $pdo->prepare('SELECT id FROM campaigns WHERE id = :id LIMIT 1');
            $stmtCamp->execute([':id' => $cid]);
            if (!$stmtCamp->fetch()) {
                json_response(['error' => 'Campanha não encontrada.'], 404);
            }

            $stmtCount = $pdo->prepare('SELECT COUNT(*) FROM posts WHERE campaign_id = :campaign_id');
            $stmtCount->execute([':campaign_id' => $cid]);
            $postsCount = (int)$stmtCount->fetchColumn();

            $basenames = collect_campaign_upload_basenames($pdo, $cid);
            $uploadDirBase = rtrim(UPLOAD_DIR, '/\\') . DIRECTORY_SEPARATOR;
            $filesCount = 0;
            $totalBytes = 0;

            foreach ($basenames as $base) {
                $fullPath = $uploadDirBase . $base;
                if (is_file($fullPath)) {
                    $size = @filesize($fullPath);
                    if ($size !== false) {
                        $totalBytes += (int)$size;
                    }
                    $filesCount++;
                }
            }

            json_response([
                'campaignId' => $cid,
                'postsCount' => $postsCount,
                'filesCount' => $filesCount,
                'totalBytes' => $totalBytes,
            ]);
        }

        // GET /api/admin/campaigns/:campaignId/backup
        if (preg_match('#^/api/admin/campaigns/([^/]+)/backup$#', $path, $m) && $method === 'GET') {
            if (!class_exists('ZipArchive')) {
                json_response(['error' => 'Extensão ZipArchive do PHP não está habilitada no servidor.'], 500);
            }

            $cid = rawurldecode($m[1]);
            $stmtCamp = $pdo->prepare(
                'SELECT c.*, cl.slug AS client_slug
                 FROM campaigns c
                 INNER JOIN clients cl ON cl.id = c.client_id
                 WHERE c.id = :id
                 LIMIT 1'
            );
            $stmtCamp->execute([':id' => $cid]);
            $campRow = $stmtCamp->fetch();

            if (!$campRow) {
                json_response(['error' => 'Campanha não encontrada.'], 404);
            }

            $stmtPosts = $pdo->prepare(
                'SELECT * FROM posts WHERE campaign_id = :campaign_id ORDER BY grid_order ASC, created_at ASC'
            );
            $stmtPosts->execute([':campaign_id' => $cid]);
            $serializedPosts = hydrate_posts($pdo, $stmtPosts->fetchAll());
            $serializedCampaign = serialize_campaign($campRow);
            $clientSlug = (string)$campRow['client_slug'];

            $manifest = [
                'version' => 1,
                'exportedAt' => (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z'),
                'clientSlug' => $clientSlug,
                'campaign' => $serializedCampaign,
                'posts' => $serializedPosts,
            ];
            $manifestJson = json_encode($manifest, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
            if ($manifestJson === false) {
                json_response(['error' => 'Falha ao serializar manifest.json do backup.'], 500);
            }

            $tmpZip = @tempnam(sys_get_temp_dir(), 'aprovacao_backup_');
            if ($tmpZip === false) {
                json_response(['error' => 'Não foi possível criar arquivo temporário para o backup.'], 500);
            }

            register_shutdown_function(static function () use ($tmpZip): void {
                if (is_file($tmpZip)) {
                    @unlink($tmpZip);
                }
            });

            $zip = new ZipArchive();
            if ($zip->open($tmpZip, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                @unlink($tmpZip);
                json_response(['error' => 'Não foi possível inicializar o arquivo .zip de backup.'], 500);
            }

            $zip->addFromString('manifest.json', $manifestJson);

            $basenames = collect_posts_upload_basenames($serializedPosts);
            $uploadDirBase = rtrim(UPLOAD_DIR, '/\\') . DIRECTORY_SEPARATOR;
            foreach ($basenames as $base) {
                $fullPath = $uploadDirBase . $base;
                if (is_file($fullPath) && is_readable($fullPath)) {
                    $entryName = 'uploads/' . $base;
                    if ($zip->addFile($fullPath, $entryName)) {
                        $zip->setCompressionName($entryName, ZipArchive::CM_STORE);
                    }
                }
            }

            if (!$zip->close()) {
                @unlink($tmpZip);
                json_response(['error' => 'Erro ao finalizar o arquivo .zip de backup.'], 500);
            }

            $zipSize = @filesize($tmpZip);
            if ($zipSize === false) {
                @unlink($tmpZip);
                json_response(['error' => 'Falha ao ler tamanho do backup gerado.'], 500);
            }

            $safeClientSlug = slugify(trim($clientSlug) !== '' ? $clientSlug : 'cliente');
            $campTitle = trim((string)$campRow['title']);
            $safeCampSlug = slugify($campTitle !== '' ? $campTitle : 'mes');
            $downloadName = "backup_{$safeClientSlug}_{$safeCampSlug}.zip";

            @set_time_limit(0);
            while (ob_get_level() > 0) {
                ob_end_clean();
            }

            http_response_code(200);
            header('Content-Type: application/zip');
            header('Content-Disposition: attachment; filename="' . $downloadName . '"');
            header('Content-Length: ' . (string)$zipSize);
            header('Cache-Control: no-store, no-cache, must-revalidate');
            header('Pragma: no-cache');
            header('Access-Control-Allow-Origin: *');
            header('Access-Control-Expose-Headers: Content-Disposition');

            readfile($tmpZip);
            @unlink($tmpZip);
            exit;
        }

        // PUT / DELETE /api/admin/campaigns/:campaignId
        if (preg_match('#^/api/admin/campaigns/([^/]+)$#', $path, $m)) {
            $cid = rawurldecode($m[1]);
            $stmtFind = $pdo->prepare('SELECT * FROM campaigns WHERE id = :id LIMIT 1');
            $stmtFind->execute([':id' => $cid]);
            $current = $stmtFind->fetch();

            if (!$current) {
                json_response(['error' => 'Campanha não encontrada.'], 404);
            }

            if ($method === 'PUT') {
                $body = get_json_body();
                $title = array_key_exists('title', $body) ? trim((string)$body['title']) : (string)$current['title'];
                if ($title === '') {
                    json_response(['error' => 'Título da campanha/mês é obrigatório.'], 400);
                }

                $stmtUpd = $pdo->prepare(
                    'UPDATE campaigns SET title = :title, subtitle = :subtitle, description = :description, active = :active WHERE id = :id'
                );
                $stmtUpd->execute([
                    ':title' => $title,
                    ':subtitle' => array_key_exists('subtitle', $body) ? trim((string)$body['subtitle']) : (string)$current['subtitle'],
                    ':description' => array_key_exists('description', $body) ? trim((string)$body['description']) : (string)$current['description'],
                    ':active' => array_key_exists('active', $body) ? ((bool)$body['active'] ? 1 : 0) : (int)$current['active'],
                    ':id' => $cid,
                ]);

                $stmtFind->execute([':id' => $cid]);
                json_response(['campaign' => serialize_campaign($stmtFind->fetch())]);
            }

            if ($method === 'DELETE') {
                $purgeFiles = in_array((string)($_GET['purgeFiles'] ?? ''), ['1', 'true'], true);
                $candidateFiles = $purgeFiles ? collect_campaign_upload_basenames($pdo, $cid) : [];

                $stmtDel = $pdo->prepare('DELETE FROM campaigns WHERE id = :id');
                $stmtDel->execute([':id' => $cid]);

                $deletedFilesCount = 0;
                $freedBytes = 0;

                if ($purgeFiles && $candidateFiles !== []) {
                    $stillReferenced = collect_all_db_upload_basenames($pdo);
                    $uploadDirBase = rtrim(UPLOAD_DIR, '/\\') . DIRECTORY_SEPARATOR;

                    foreach ($candidateFiles as $base) {
                        if (isset($stillReferenced[$base])) {
                            continue;
                        }
                        $fullPath = $uploadDirBase . $base;
                        if (is_file($fullPath)) {
                            $size = @filesize($fullPath);
                            if (@unlink($fullPath)) {
                                $deletedFilesCount++;
                                $freedBytes += ($size !== false ? (int)$size : 0);
                            }
                        }
                    }
                }

                json_response([
                    'ok' => true,
                    'deletedFilesCount' => $deletedFilesCount,
                    'freedBytes' => $freedBytes,
                ]);
            }
        }

        // POST /api/admin/campaigns/:campaignId/reorder
        if (preg_match('#^/api/admin/campaigns/([^/]+)/reorder$#', $path, $m) && $method === 'POST') {
            $cid = rawurldecode($m[1]);
            $body = get_json_body();
            $ids = is_array($body['orderedPostIds'] ?? null) ? $body['orderedPostIds'] : [];

            $pdo->beginTransaction();
            try {
                $stmtUpd = $pdo->prepare(
                    'UPDATE posts SET grid_order = :grid_order WHERE id = :id AND campaign_id = :campaign_id'
                );
                foreach (array_values($ids) as $index => $pid) {
                    $stmtUpd->execute([
                        ':grid_order' => $index + 1,
                        ':id' => (string)$pid,
                        ':campaign_id' => $cid,
                    ]);
                }
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }

            json_response(['ok' => true]);
        }

        // GET / POST /api/admin/campaigns/:campaignId/posts
        if (preg_match('#^/api/admin/campaigns/([^/]+)/posts$#', $path, $m)) {
            $cid = rawurldecode($m[1]);
            $stmtCamp = $pdo->prepare('SELECT * FROM campaigns WHERE id = :id LIMIT 1');
            $stmtCamp->execute([':id' => $cid]);
            $camp = $stmtCamp->fetch();

            if (!$camp) {
                json_response(['error' => 'Campanha não encontrada.'], 404);
            }

            if ($method === 'GET') {
                $stmtPosts = $pdo->prepare(
                    'SELECT * FROM posts WHERE campaign_id = :campaign_id ORDER BY grid_order ASC, created_at ASC'
                );
                $stmtPosts->execute([':campaign_id' => $cid]);
                $posts = hydrate_posts($pdo, $stmtPosts->fetchAll());
                json_response(['posts' => $posts]);
            }

            if ($method === 'POST') {
                $body = get_json_body();
                $allowedFormats = ['feed', 'carousel', 'reels', 'story'];
                $format = (string)($body['format'] ?? 'feed');
                if (!in_array($format, $allowedFormats, true)) {
                    json_response(['error' => 'Formato de publicação inválido.'], 400);
                }

                $stmtMax = $pdo->prepare('SELECT COALESCE(MAX(grid_order), 0) FROM posts WHERE campaign_id = :campaign_id');
                $stmtMax->execute([':campaign_id' => $cid]);
                $maxOrder = (int)$stmtMax->fetchColumn();

                $postId = 'post_' . random_token(10);
                $now = now_mysql();
                $title = trim((string)($body['title'] ?? 'Nova Publicação')) ?: 'Nova Publicação';
                $category = strtoupper(trim((string)($body['category'] ?? '')));
                $caption = (string)($body['caption'] ?? '');
                $scheduledDate = substr(trim((string)($body['scheduledDate'] ?? date('Y-m-d'))), 0, 10);
                $scheduledTime = isset($body['scheduledTime']) && trim((string)$body['scheduledTime']) !== ''
                    ? trim((string)$body['scheduledTime'])
                    : '18:00';
                $highResUrl = isset($body['highResUrl']) && trim((string)$body['highResUrl']) !== ''
                    ? trim((string)$body['highResUrl'])
                    : null;
                $allowedPublishStatuses = ['not_scheduled', 'scheduled', 'published', 'failed'];
                $publishStatus = isset($body['publishStatus']) && in_array((string)$body['publishStatus'], $allowedPublishStatuses, true)
                    ? (string)$body['publishStatus']
                    : 'not_scheduled';
                $publishedAt = $publishStatus === 'published'
                    ? (!empty($body['publishedAt']) ? iso_to_mysql((string)$body['publishedAt']) : $now)
                    : null;
                $instagramPermalink = isset($body['instagramPermalink']) && trim((string)$body['instagramPermalink']) !== ''
                    ? trim((string)$body['instagramPermalink'])
                    : null;
                $mediaList = is_array($body['media'] ?? null) ? $body['media'] : [];

                $pdo->beginTransaction();
                try {
                    $stmtInsPost = $pdo->prepare(
                        'INSERT INTO posts (
                            id, campaign_id, client_id, format, title, category, caption,
                            scheduled_date, scheduled_time, high_res_url, status, publish_status,
                            published_at, instagram_permalink, grid_order, created_at, updated_at
                        ) VALUES (
                            :id, :campaign_id, :client_id, :format, :title, :category, :caption,
                            :scheduled_date, :scheduled_time, :high_res_url, :status, :publish_status,
                            :published_at, :instagram_permalink, :grid_order, :created_at, :updated_at
                        )'
                    );
                    $stmtInsPost->execute([
                        ':id' => $postId,
                        ':campaign_id' => $cid,
                        ':client_id' => (string)$camp['client_id'],
                        ':format' => $format,
                        ':title' => $title,
                        ':category' => $category,
                        ':caption' => $caption,
                        ':scheduled_date' => $scheduledDate,
                        ':scheduled_time' => $scheduledTime,
                        ':high_res_url' => $highResUrl,
                        ':status' => 'pending',
                        ':publish_status' => $publishStatus,
                        ':published_at' => $publishedAt,
                        ':instagram_permalink' => $instagramPermalink,
                        ':grid_order' => $maxOrder + 1,
                        ':created_at' => $now,
                        ':updated_at' => $now,
                    ]);

                    $stmtInsMedia = $pdo->prepare(
                        'INSERT INTO post_media (id, post_id, url, kind, poster_url, sort_order)
                         VALUES (:id, :post_id, :url, :kind, :poster_url, :sort_order)'
                    );
                    foreach (array_values($mediaList) as $idx => $mediaItem) {
                        if (!is_array($mediaItem) || empty($mediaItem['url'])) {
                            continue;
                        }
                        $stmtInsMedia->execute([
                            ':id' => uuid_v4(),
                            ':post_id' => $postId,
                            ':url' => (string)$mediaItem['url'],
                            ':kind' => ($mediaItem['kind'] ?? '') === 'video' ? 'video' : 'image',
                            ':poster_url' => !empty($mediaItem['posterUrl']) ? (string)$mediaItem['posterUrl'] : null,
                            ':sort_order' => $idx,
                        ]);
                    }

                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $e;
                }

                $stmtCreated = $pdo->prepare('SELECT * FROM posts WHERE id = :id LIMIT 1');
                $stmtCreated->execute([':id' => $postId]);
                $hydrated = hydrate_posts($pdo, [$stmtCreated->fetch()]);
                json_response(['post' => $hydrated[0]], 201);
            }
        }

        // PUT / DELETE /api/admin/posts/:postId
        if (preg_match('#^/api/admin/posts/([^/]+)$#', $path, $m)) {
            $pid = rawurldecode($m[1]);
            $stmtFind = $pdo->prepare('SELECT * FROM posts WHERE id = :id LIMIT 1');
            $stmtFind->execute([':id' => $pid]);
            $current = $stmtFind->fetch();

            if (!$current) {
                json_response(['error' => 'Publicação não encontrada.'], 404);
            }

            if ($method === 'PUT') {
                $body = get_json_body();
                $allowedFormats = ['feed', 'carousel', 'reels', 'story'];
                $allowedStatuses = ['pending', 'approved', 'changes_requested', 'rejected'];

                $format = array_key_exists('format', $body) ? (string)$body['format'] : (string)$current['format'];
                if (!in_array($format, $allowedFormats, true)) {
                    json_response(['error' => 'Formato de publicação inválido.'], 400);
                }

                $status = array_key_exists('status', $body) ? (string)$body['status'] : (string)$current['status'];
                if (!in_array($status, $allowedStatuses, true)) {
                    json_response(['error' => 'Status de publicação inválido.'], 400);
                }

                $now = now_mysql();
                $allowedPublishStatuses = ['not_scheduled', 'scheduled', 'published', 'failed'];
                $currentPubStatus = (string)($current['publish_status'] ?? 'not_scheduled');
                $publishStatus = array_key_exists('publishStatus', $body)
                    ? (string)$body['publishStatus']
                    : $currentPubStatus;
                if (!in_array($publishStatus, $allowedPublishStatuses, true)) {
                    json_response(['error' => 'Status de publicação operacional inválido.'], 400);
                }

                $publishedAt = $current['published_at'] ?? null;
                if (array_key_exists('publishedAt', $body)) {
                    $publishedAt = !empty($body['publishedAt']) ? iso_to_mysql((string)$body['publishedAt']) : null;
                } elseif (array_key_exists('publishStatus', $body)) {
                    if ($publishStatus === 'published' && $currentPubStatus !== 'published') {
                        $publishedAt = $now;
                    } elseif ($publishStatus !== 'published') {
                        $publishedAt = null;
                    }
                }

                $instagramPermalink = array_key_exists('instagramPermalink', $body)
                    ? (trim((string)$body['instagramPermalink']) !== '' ? trim((string)$body['instagramPermalink']) : null)
                    : ($current['instagram_permalink'] ?? null);

                $pdo->beginTransaction();
                try {
                    $stmtUpd = $pdo->prepare(
                        'UPDATE posts SET
                            format = :format,
                            title = :title,
                            category = :category,
                            caption = :caption,
                            scheduled_date = :scheduled_date,
                            scheduled_time = :scheduled_time,
                            high_res_url = :high_res_url,
                            status = :status,
                            publish_status = :publish_status,
                            published_at = :published_at,
                            instagram_permalink = :instagram_permalink,
                            grid_order = :grid_order,
                            updated_at = :updated_at
                         WHERE id = :id'
                    );
                    $stmtUpd->execute([
                        ':format' => $format,
                        ':title' => array_key_exists('title', $body) ? trim((string)$body['title']) : (string)$current['title'],
                        ':category' => array_key_exists('category', $body) ? strtoupper(trim((string)$body['category'])) : (string)$current['category'],
                        ':caption' => array_key_exists('caption', $body) ? (string)$body['caption'] : (string)$current['caption'],
                        ':scheduled_date' => array_key_exists('scheduledDate', $body) ? substr(trim((string)$body['scheduledDate']), 0, 10) : (string)$current['scheduled_date'],
                        ':scheduled_time' => array_key_exists('scheduledTime', $body) ? (string)$body['scheduledTime'] : $current['scheduled_time'],
                        ':high_res_url' => array_key_exists('highResUrl', $body)
                            ? (trim((string)$body['highResUrl']) !== '' ? trim((string)$body['highResUrl']) : null)
                            : ($current['high_res_url'] ?? null),
                        ':status' => $status,
                        ':publish_status' => $publishStatus,
                        ':published_at' => $publishedAt,
                        ':instagram_permalink' => $instagramPermalink,
                        ':grid_order' => array_key_exists('gridOrder', $body) ? (int)$body['gridOrder'] : (int)$current['grid_order'],
                        ':updated_at' => $now,
                        ':id' => $pid,
                    ]);

                    if (array_key_exists('media', $body) && is_array($body['media'])) {
                        $stmtDelMedia = $pdo->prepare('DELETE FROM post_media WHERE post_id = :post_id');
                        $stmtDelMedia->execute([':post_id' => $pid]);

                        $stmtInsMedia = $pdo->prepare(
                            'INSERT INTO post_media (id, post_id, url, kind, poster_url, sort_order)
                             VALUES (:id, :post_id, :url, :kind, :poster_url, :sort_order)'
                        );
                        foreach (array_values($body['media']) as $idx => $mediaItem) {
                            if (!is_array($mediaItem) || empty($mediaItem['url'])) {
                                continue;
                            }
                            $mediaId = !empty($mediaItem['id']) ? (string)$mediaItem['id'] : uuid_v4();
                            $stmtInsMedia->execute([
                                ':id' => $mediaId,
                                ':post_id' => $pid,
                                ':url' => (string)$mediaItem['url'],
                                ':kind' => ($mediaItem['kind'] ?? '') === 'video' ? 'video' : 'image',
                                ':poster_url' => !empty($mediaItem['posterUrl']) ? (string)$mediaItem['posterUrl'] : null,
                                ':sort_order' => $idx,
                            ]);
                        }
                    }

                    $revisionNote = trim((string)($body['revisionNote'] ?? ''));
                    if ($revisionNote !== '') {
                        $stmtInsComment = $pdo->prepare(
                            'INSERT INTO post_comments (id, post_id, author_name, author_role, action, text, attachments, created_at)
                             VALUES (:id, :post_id, :author_name, :author_role, :action, :text, :attachments, :created_at)'
                        );
                        $stmtInsComment->execute([
                            ':id' => uuid_v4(),
                            ':post_id' => $pid,
                            ':author_name' => 'Agência (Revisão)',
                            ':author_role' => 'admin',
                            ':action' => 'revised',
                            ':text' => $revisionNote,
                            ':attachments' => '[]',
                            ':created_at' => $now,
                        ]);
                    }

                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $e;
                }

                $stmtFind->execute([':id' => $pid]);
                $hydrated = hydrate_posts($pdo, [$stmtFind->fetch()]);
                json_response(['post' => $hydrated[0]]);
            }

            if ($method === 'DELETE') {
                $stmtDel = $pdo->prepare('DELETE FROM posts WHERE id = :id');
                $stmtDel->execute([':id' => $pid]);
                json_response(['ok' => true]);
            }
        }
    }

    json_response(['error' => "Rota não encontrada: {$method} {$path}"], 404);
} catch (Throwable $e) {
    error_log('[aprovacao-api] ' . $e->getMessage());
    json_response(['error' => 'Erro interno do servidor.'], 500);
}

/**
 * Converte data ISO-8601 para DATETIME(3) UTC compatível com MySQL.
 */
function iso_to_mysql(?string $iso): string
{
    if ($iso === null || trim($iso) === '') {
        return now_mysql();
    }

    try {
        $dt = new DateTimeImmutable($iso);
        return $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.v');
    } catch (Throwable) {
        return now_mysql();
    }
}

/**
 * Extrai com segurança o basename de uma URL local `/uploads/<arquivo>`.
 */
function extract_upload_basename(?string $url): ?string
{
    if ($url === null) {
        return null;
    }

    $trimmed = trim($url);
    if ($trimmed === '') {
        return null;
    }

    $scheme = parse_url($trimmed, PHP_URL_SCHEME);
    if ($scheme !== null && $scheme !== '') {
        return null;
    }

    $urlPath = (string)(parse_url($trimmed, PHP_URL_PATH) ?? '');
    if (!preg_match('#^/?uploads/([^/]+)$#', $urlPath, $m)) {
        return null;
    }

    $decoded = rawurldecode($m[1]);
    $base = basename($decoded);
    if (
        $base === '' ||
        $base === '.' ||
        $base === '..' ||
        $base !== $decoded ||
        str_contains($base, '..') ||
        str_contains($base, '\\') ||
        str_contains($base, "\0")
    ) {
        return null;
    }

    return $base;
}

/**
 * Coleta basenames únicos de `/uploads/*` a partir de uma lista de posts já hidratados.
 *
 * @return string[]
 */
function collect_posts_upload_basenames(array $posts): array
{
    $set = [];
    foreach ($posts as $post) {
        if (!is_array($post)) {
            continue;
        }
        foreach ($post['media'] ?? [] as $media) {
            if (!is_array($media)) {
                continue;
            }
            $b1 = extract_upload_basename(isset($media['url']) ? (string)$media['url'] : null);
            if ($b1 !== null) {
                $set[$b1] = true;
            }
            $b2 = extract_upload_basename(isset($media['posterUrl']) ? (string)$media['posterUrl'] : null);
            if ($b2 !== null) {
                $set[$b2] = true;
            }
        }
        foreach ($post['comments'] ?? [] as $comment) {
            if (!is_array($comment)) {
                continue;
            }
            foreach ($comment['attachments'] ?? [] as $att) {
                if (!is_array($att)) {
                    continue;
                }
                $b3 = extract_upload_basename(isset($att['url']) ? (string)$att['url'] : null);
                if ($b3 !== null) {
                    $set[$b3] = true;
                }
            }
        }
    }

    return array_keys($set);
}

/**
 * Coleta basenames únicos de `/uploads/*` referenciados por uma campanha no MySQL.
 *
 * @return string[]
 */
function collect_campaign_upload_basenames(PDO $pdo, string $campaignId): array
{
    $set = [];

    $stmtMedia = $pdo->prepare(
        'SELECT pm.url, pm.poster_url
         FROM post_media pm
         INNER JOIN posts p ON p.id = pm.post_id
         WHERE p.campaign_id = :campaign_id'
    );
    $stmtMedia->execute([':campaign_id' => $campaignId]);
    foreach ($stmtMedia->fetchAll() as $row) {
        $b1 = extract_upload_basename(isset($row['url']) ? (string)$row['url'] : null);
        if ($b1 !== null) {
            $set[$b1] = true;
        }
        $b2 = extract_upload_basename(isset($row['poster_url']) ? (string)$row['poster_url'] : null);
        if ($b2 !== null) {
            $set[$b2] = true;
        }
    }

    $stmtComments = $pdo->prepare(
        'SELECT pc.attachments
         FROM post_comments pc
         INNER JOIN posts p ON p.id = pc.post_id
         WHERE p.campaign_id = :campaign_id'
    );
    $stmtComments->execute([':campaign_id' => $campaignId]);
    foreach ($stmtComments->fetchAll() as $row) {
        foreach (decode_json_array($row['attachments'] ?? '[]') as $att) {
            if (!is_array($att)) {
                continue;
            }
            $b3 = extract_upload_basename(isset($att['url']) ? (string)$att['url'] : null);
            if ($b3 !== null) {
                $set[$b3] = true;
            }
        }
    }

    return array_keys($set);
}

/**
 * Retorna um mapa associativo (`basename => true`) com todos os arquivos ainda referenciados no banco.
 *
 * @return array<string, bool>
 */
function collect_all_db_upload_basenames(PDO $pdo): array
{
    $set = [];

    $stmtClients = $pdo->query('SELECT avatar_url, banner_url, highlights, brand_identity FROM clients');
    foreach ($stmtClients->fetchAll() as $row) {
        $b1 = extract_upload_basename(isset($row['avatar_url']) ? (string)$row['avatar_url'] : null);
        if ($b1 !== null) {
            $set[$b1] = true;
        }
        $b2 = extract_upload_basename(isset($row['banner_url']) ? (string)$row['banner_url'] : null);
        if ($b2 !== null) {
            $set[$b2] = true;
        }
        foreach (decode_json_array($row['highlights'] ?? '[]') as $hl) {
            if (!is_array($hl)) {
                continue;
            }
            $b3 = extract_upload_basename(isset($hl['iconUrl']) ? (string)$hl['iconUrl'] : null);
            if ($b3 !== null) {
                $set[$b3] = true;
            }
        }
        $brandIdentity = decode_json_array($row['brand_identity'] ?? null);
        if ($brandIdentity !== []) {
            foreach (['heroLogoUrl', 'coverPhotoUrl', 'manifestoImageUrl'] as $urlField) {
                $bBrand = extract_upload_basename(isset($brandIdentity[$urlField]) ? (string)$brandIdentity[$urlField] : null);
                if ($bBrand !== null) {
                    $set[$bBrand] = true;
                }
            }
            foreach (['logoVariants', 'galleryItems'] as $listKey) {
                if (!isset($brandIdentity[$listKey]) || !is_array($brandIdentity[$listKey])) {
                    continue;
                }
                foreach ($brandIdentity[$listKey] as $item) {
                    if (!is_array($item)) {
                        continue;
                    }
                    $bItem = extract_upload_basename(isset($item['imageUrl']) ? (string)$item['imageUrl'] : null);
                    if ($bItem !== null) {
                        $set[$bItem] = true;
                    }
                }
            }
        }
    }

    $stmtMedia = $pdo->query('SELECT url, poster_url FROM post_media');
    foreach ($stmtMedia->fetchAll() as $row) {
        $b1 = extract_upload_basename(isset($row['url']) ? (string)$row['url'] : null);
        if ($b1 !== null) {
            $set[$b1] = true;
        }
        $b2 = extract_upload_basename(isset($row['poster_url']) ? (string)$row['poster_url'] : null);
        if ($b2 !== null) {
            $set[$b2] = true;
        }
    }

    $stmtComments = $pdo->query('SELECT attachments FROM post_comments');
    foreach ($stmtComments->fetchAll() as $row) {
        foreach (decode_json_array($row['attachments'] ?? '[]') as $att) {
            if (!is_array($att)) {
                continue;
            }
            $b3 = extract_upload_basename(isset($att['url']) ? (string)$att['url'] : null);
            if ($b3 !== null) {
                $set[$b3] = true;
            }
        }
    }

    try {
        $stmtReqs = $pdo->query('SELECT attachments FROM creative_requests');
        foreach ($stmtReqs->fetchAll() as $row) {
            foreach (decode_json_array($row['attachments'] ?? '[]') as $att) {
                if (!is_array($att)) {
                    continue;
                }
                $b4 = extract_upload_basename(isset($att['url']) ? (string)$att['url'] : null);
                if ($b4 !== null) {
                    $set[$b4] = true;
                }
            }
        }
    } catch (Throwable) {
        // Tabela opcional caso o banco ainda não tenha rodado a migração
    }

    return $set;
}
