# Contexto Salvo — Sistema Web de Aprovação de Artes (`aprovacao-web`)

- **Pasta oficial:** `E:\agencia-design\aprovacao-web\`
- **Stack:** React 18 + Vite + TypeScript + Tailwind CSS v4 (frontend estático `dist/`) + API REST espelho (Node local em `server-local/` e PHP 8 + MySQL de produção em `deploy-hostgator/`).
- **Hospedagem alvo:** HostGator / Hostinger (cPanel / hPanel com PHP 8 + MySQL + `ZipArchive`).

## Comandos Rápidos (Windows PowerShell)
- **Rodar localmente (API + Frontend):** `npm.cmd run dev:all`
  - Painel ADM: `http://localhost:5173/admin` *(senha padrão local: `admin123`)*
  - Portal Cliente Demo: `http://localhost:5173/c/alexsandra-psicologa?t=demo2026token`
  - Identidade Visual Demo: `http://localhost:5173/c/alexsandra-psicologa?t=demo2026token&view=identidade`
- **Build de produção (`dist/`):** `npm.cmd run build`
- **Exportar dados locais para MySQL (`deploy-hostgator/dados-locais.sql`):** `npm.cmd run export:sql`

## Módulos Já Implementados
1. **Área do Cliente (`/c/:slug?t=:token`):**
   - Acesso isolado por cliente (sem senha, campo `"O seu nome"`).
   - Mockup interativo de iPhone / Instagram fixo (bio, destaques, abas Grade / Reels / Stories, aro de Stories clicável, toggle de estado/número na grade).
   - Visualizador dinâmico: Feed estático (com zoom), Carrossel interativo, Reels/Vídeo (com capa customizada para o feed e player), Story 9:16 em tela cheia.
   - Aprovação, Reprovação, Comentário e Pedido de Ajuste com texto + upload/paste (`Ctrl+V`) de imagens de referência.
   - **Aba Identidade Visual (Brand Book)** inspirada no modelo Tacho e Lume V3 (paleta copiável HEX, testador de tipografia, galeria Lightbox e **Pop-up do Mockup do Instagram ao Vivo** sincronizado com o mês ativo).
   - **Aba Solicitar Criativo (`?view=solicitar`, `ClientCreativeRequestsView`):** página guiada em 4 passos para o cliente preencher um briefing estruturado (formato, quantidade, objetivo, data ideal, urgência, texto obrigatório na arte, ideia/detalhes, CTA com sugestões rápidas, ideias de legenda, links de referência e upload/paste `Ctrl+V` de fotos/prints) + painel lateral **"Minhas solicitações"** com acompanhamento ao vivo de status e retorno da agência.
2. **Área do ADM (`/admin`):**
   - CRUD completo de Clientes (avatar, banner, destaques, link copiável, regeneração de token).
   - Toggle 1-clique `ID Visual: Ativa / Inativa` + Editor de Identidade Visual em 4 abas.
   - Gestor de Campanhas/Meses e Publicações (upload com progresso `%` até 500 MB local, capa de Reels para o feed, reordenação do grid, revisão de ajustes).
   - **Calendário de Postagens (Visão Geral + Visão por Cliente):**
     - **Calendário Geral** na barra lateral (todos os clientes juntos, filtros por cliente, status de aprovação, status operacional, formato e busca; modos `Grade` e `Agenda`).
     - **Calendário dentro do Cliente** (toggle `Lista | Calendário`, escopo campanha atual ou todos os meses do cliente, botão `+` no dia para criar post com data pré-preenchida).
     - **Kit de Postagem (`PostPublishingKitModal`)** e **Peças em Alta Qualidade:** campo opcional `highResUrl` (link do Google Drive/pasta em alta, visível só no ADM), download direto das mídias originais já renomeadas com data/horário (`src/lib/download.ts`), copiar legenda em 1 clique.
     - **Status operacional no Instagram (`publishStatus`):** `Não agendado` / `Agendado` / `Publicado` (com `publishedAt` e link opcional `instagramPermalink`), alterado em 1 clique no Kit de Postagem ou no editor, separado do status de aprovação do cliente.
   - **Backup & Arquivamento por Mês (`.zip`):** calcula espaço em disco, baixa `.zip` com `manifest.json` + todas as mídias, exclui mês liberando espaço físico no servidor (sem apagar arquivos da ID Visual ou de outros meses) e restaura qualquer `.zip` de volta.
   - **Caixa de Solicitações de Criativos (`AdminCreativeRequestsView`):**
     - **Caixa Geral** na barra lateral (com badge de solicitações novas) + **Aba `Solicitações`** dentro de cada cliente (toggle `Lista | Calendário | Solicitações` + badge de novas por cliente na barra lateral).
     - Filtros por status (`Nova`, `Em análise`, `Em produção`, `Entregue`, `Arquivada`), prioridade, cliente e busca; cópia do briefing completo ou do texto da arte em 1 clique; campo de **Retorno para o cliente** (visível no portal) separado das **Notas internas**; botão **"Criar publicação"** que pré-preenche o modal de postagem a partir do briefing e vincula/marca como entregue.

## Próximo Passo Planejado (Quando Retomar o Projeto)
- **Automação de Publicação no Instagram (Piloto com o perfil da própria agência):**
  - **Estratégia combinada:** usar o Instagram recém-criado da própria agência como **cliente piloto** (conta profissional Business/Creator, mesmo com 0 posts/0 seguidores) usando o App do *Meta for Developers* em **Modo de Desenvolvimento** (permite testar publicação real via API oficial sem precisar passar pelo App Review inicialmente).
  - **O que construir quando voltar:**
    1. Conexão Instagram por cliente no ADM (`Instagram API with Instagram Login` ou `Instagram Graph API` — salvar `ig_user_id`, token de longa duração e validade).
    2. Flag `auto_publish` por post + botão **"Publicar agora (teste)"** no ADM para validar Feed, Carrossel, Reels (com capa) e Stories no perfil piloto.
    3. Script de agendador / **Cron Job** (PHP na HostGator/Hostinger rodando a cada 5 min + equivalente local com túnel HTTPS se testar do PC) que publica automaticamente posts `approved` + `auto_publish` na data/hora programada e atualiza `publish_status = 'published'`, `published_at` e `instagram_permalink` (ou `failed` + log de erro).
  - **Estado atual:** usuário foi primeiro produzir as peças e planejar o conteúdo para alavancar o perfil da agência; assim que voltar, retomamos a implementação do piloto de publicação automática.

## Persistência Local vs. Produção
- Dados locais: `server-local/data/db.json` e `server-local/uploads/`.
- Produção HostGator/Hostinger: `deploy-hostgator/` (`schema.sql`, `dados-locais.sql`, `.htaccess`, `api/config.example.php`, `api/db.php`, `api/index.php`, `README-HOSTGATOR.md`).
- **Migração SQL pendente caso o banco de produção já exista:**
  ```sql
  ALTER TABLE `posts`
    ADD COLUMN `high_res_url` VARCHAR(1024) NULL DEFAULT NULL AFTER `scheduled_time`,
    ADD COLUMN `publish_status` ENUM('not_scheduled', 'scheduled', 'published', 'failed') NOT NULL DEFAULT 'not_scheduled' AFTER `status`,
    ADD COLUMN `published_at` DATETIME(3) NULL DEFAULT NULL AFTER `publish_status`,
    ADD COLUMN `instagram_permalink` VARCHAR(512) NULL DEFAULT NULL AFTER `published_at`,
    ADD KEY `idx_posts_scheduled_date` (`scheduled_date`, `scheduled_time`);

  CREATE TABLE IF NOT EXISTS `creative_requests` (
    `id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NOT NULL,
    `requester_name` VARCHAR(255) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `format` ENUM('feed', 'carousel', 'reels', 'story', 'combo', 'other') NOT NULL DEFAULT 'feed',
    `quantity` INT NOT NULL DEFAULT 1,
    `goal` ENUM('vender', 'divulgar_evento', 'educar_autoridade', 'engajar', 'institucional', 'outro') NOT NULL DEFAULT 'vender',
    `desired_date` DATE NULL DEFAULT NULL,
    `priority` ENUM('normal', 'alta', 'urgente') NOT NULL DEFAULT 'normal',
    `headline_text` TEXT NOT NULL,
    `briefing_details` TEXT NOT NULL,
    `cta` VARCHAR(255) NOT NULL DEFAULT '',
    `caption_ideas` TEXT NOT NULL,
    `reference_links` JSON NOT NULL,
    `attachments` JSON NOT NULL,
    `status` ENUM('new', 'in_review', 'in_production', 'delivered', 'archived') NOT NULL DEFAULT 'new',
    `admin_notes` TEXT NOT NULL,
    `agency_response` TEXT NOT NULL,
    `linked_post_id` VARCHAR(64) NULL DEFAULT NULL,
    `created_at` DATETIME(3) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_creative_requests_client_created` (`client_id`, `created_at`),
    KEY `idx_creative_requests_status` (`status`),
    CONSTRAINT `fk_creative_requests_client`
      FOREIGN KEY (`client_id`) REFERENCES `clients` (`id`)
      ON DELETE CASCADE
      ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  ```
