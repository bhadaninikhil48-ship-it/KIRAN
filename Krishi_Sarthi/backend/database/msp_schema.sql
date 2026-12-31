-- ============================================================================
-- KIRAN / KRISHI SARTHI MARKETPLACE: MSP MASTER DATA SCHEMA
-- File: backend/database/msp_schema.sql
-- Description: Dedicated master table for Government of India Minimum Support
--              Prices (MSP) and Statutory Fair & Remunerative Prices (FRP).
--              Supports multi-year historical preservation and variant grading.
-- ============================================================================

CREATE TABLE IF NOT EXISTS `msp_records` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `kiran_crop` VARCHAR(100) NOT NULL,
  `official_crop_name` VARCHAR(100) NOT NULL,
  `season` VARCHAR(50) NOT NULL,
  `marketing_year` VARCHAR(20) NOT NULL,
  `grade_variant` VARCHAR(100) NOT NULL DEFAULT 'FAQ',
  `msp_per_quintal` DECIMAL(10,2) NOT NULL,
  `source_name` VARCHAR(150) NOT NULL,
  `source_url` VARCHAR(255) DEFAULT NULL,
  `effective_from` DATE DEFAULT NULL,
  `effective_to` DATE DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_msp_crop_year_grade` (`kiran_crop`, `marketing_year`, `grade_variant`),
  KEY `idx_msp_kiran_crop_year` (`kiran_crop`, `marketing_year`),
  KEY `idx_msp_official_crop_year` (`official_crop_name`, `marketing_year`),
  KEY `idx_msp_marketing_year` (`marketing_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
