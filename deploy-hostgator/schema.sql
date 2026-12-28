-- =============================================================================
-- Portal de Aprovação Social Media - Schema MySQL 8 / MariaDB
-- Charset: utf8mb4 / Collation: utf8mb4_unicode_ci
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS `clients` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(120) NOT NULL,
  `token` VARCHAR(64) NOT NULL,
  `instagram_handle` VARCHAR(120) NOT NULL DEFAULT '',
  `display_name` VARCHAR(255) NOT NULL DEFAULT '',
  `business_category` VARCHAR(255) NOT NULL DEFAULT '',
  `bio` TEXT NOT NULL,
  `bio_link` VARCHAR(512) NOT NULL DEFAULT '',
  `avatar_url` VARCHAR(512) NOT NULL DEFAULT '',
  `banner_url` VARCHAR(512) NOT NULL DEFAULT '',
  `accent_color` VARCHAR(32) NOT NULL DEFAULT '#152840',
  `highlights` JSON NOT NULL,
  `brand_identity_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `brand_identity` JSON NULL DEFAULT NULL,
  `notes` TEXT NOT NULL,
  `created_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_clients_slug` (`slug`),
  KEY `idx_clients_slug_token` (`slug`, `token`),
  KEY `idx_clients_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `campaigns` (
  `id` VARCHAR(64) NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `subtitle` VARCHAR(255) NOT NULL DEFAULT '',
  `description` TEXT NOT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_campaigns_client_created` (`client_id`, `created_at`),
  CONSTRAINT `fk_campaigns_client`
    FOREIGN KEY (`client_id`) REFERENCES `clients` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `posts` (
  `id` VARCHAR(64) NOT NULL,
  `campaign_id` VARCHAR(64) NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `format` ENUM('feed', 'carousel', 'reels', 'story') NOT NULL DEFAULT 'feed',
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(120) NOT NULL DEFAULT '',
  `caption` TEXT NOT NULL,
  `scheduled_date` DATE NOT NULL,
  `scheduled_time` VARCHAR(10) NULL DEFAULT '18:00',
  `high_res_url` VARCHAR(1024) NULL DEFAULT NULL,
  `status` ENUM('pending', 'approved', 'changes_requested', 'rejected') NOT NULL DEFAULT 'pending',
  `publish_status` ENUM('not_scheduled', 'scheduled', 'published', 'failed') NOT NULL DEFAULT 'not_scheduled',
  `published_at` DATETIME(3) NULL DEFAULT NULL,
  `instagram_permalink` VARCHAR(512) NULL DEFAULT NULL,
  `grid_order` INT NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_posts_campaign_order` (`campaign_id`, `grid_order`),
  KEY `idx_posts_client_campaign` (`client_id`, `campaign_id`),
  KEY `idx_posts_scheduled_date` (`scheduled_date`, `scheduled_time`),
  KEY `idx_posts_status` (`status`),
  CONSTRAINT `fk_posts_campaign`
    FOREIGN KEY (`campaign_id`) REFERENCES `campaigns` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_posts_client`
    FOREIGN KEY (`client_id`) REFERENCES `clients` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `post_media` (
  `id` VARCHAR(64) NOT NULL,
  `post_id` VARCHAR(64) NOT NULL,
  `url` VARCHAR(512) NOT NULL,
  `kind` ENUM('image', 'video') NOT NULL DEFAULT 'image',
  `poster_url` VARCHAR(512) NULL DEFAULT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_post_media_post_sort` (`post_id`, `sort_order`),
  CONSTRAINT `fk_post_media_post`
    FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `post_comments` (
  `id` VARCHAR(64) NOT NULL,
  `post_id` VARCHAR(64) NOT NULL,
  `author_name` VARCHAR(255) NOT NULL,
  `author_role` ENUM('client', 'admin') NOT NULL DEFAULT 'client',
  `action` ENUM('comment', 'approved', 'changes_requested', 'rejected', 'revised') NOT NULL DEFAULT 'comment',
  `text` TEXT NOT NULL,
  `attachments` JSON NOT NULL,
  `created_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_post_comments_post_created` (`post_id`, `created_at`),
  CONSTRAINT `fk_post_comments_post`
    FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_sessions` (
  `token` VARCHAR(128) NOT NULL,
  `created_at` DATETIME(3) NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`token`),
  KEY `idx_admin_sessions_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
