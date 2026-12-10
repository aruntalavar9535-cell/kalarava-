-- KALARAVA MySQL Migration & Schema Updates (MySQL 8 & MariaDB/XAMPP compatible)
-- Safe, non-destructive migration: preserves all existing tables and rows.

CREATE DATABASE IF NOT EXISTS `kalarava_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `kalarava_db`;

DROP PROCEDURE IF EXISTS `kalarava_add_col`;
DELIMITER $$
CREATE PROCEDURE `kalarava_add_col`(
  IN tbl VARCHAR(64),
  IN col VARCHAR(64),
  IN colDef VARCHAR(512)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = tbl
      AND COLUMN_NAME = col
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', colDef);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;

-- 1. Colleges (Multi-College Support)
CREATE TABLE IF NOT EXISTS `colleges` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `college_code` VARCHAR(32) NOT NULL UNIQUE,
  `college_name` VARCHAR(180) NOT NULL,
  `logo_url` VARCHAR(500) DEFAULT '',
  `city` VARCHAR(100) DEFAULT '',
  `address` VARCHAR(300) DEFAULT '',
  `contact_email` VARCHAR(150) DEFAULT '',
  `contact_phone` VARCHAR(30) DEFAULT '',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT INTO `colleges` (`id`, `college_code`, `college_name`, `city`, `address`, `contact_email`)
VALUES (1, 'GECR', 'Government Engineering College, Ramanagara', 'Ramanagara', 'Ramanagara - 562159, Karnataka', 'admin@kalarava.edu')
ON DUPLICATE KEY UPDATE `college_name` = VALUES(`college_name`);

-- 2. Users (Compatible with existing users table)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `college_id` INT NULL DEFAULT 1,
  `name` VARCHAR(120) NOT NULL DEFAULT '',
  `full_name` VARCHAR(120) NOT NULL DEFAULT '',
  `usn` VARCHAR(40) UNIQUE NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('student', 'faculty', 'admin', 'super_admin') NOT NULL DEFAULT 'student',
  `department` VARCHAR(100) DEFAULT '',
  `semester` TINYINT NULL,
  `phone` VARCHAR(30) DEFAULT '',
  `profile_image` VARCHAR(500) DEFAULT '',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CALL `kalarava_add_col`('users', 'college_id', 'INT NULL DEFAULT 1');
CALL `kalarava_add_col`('users', 'name', "VARCHAR(120) NOT NULL DEFAULT ''");
CALL `kalarava_add_col`('users', 'full_name', "VARCHAR(120) NOT NULL DEFAULT ''");
CALL `kalarava_add_col`('users', 'usn', 'VARCHAR(40) NULL');
CALL `kalarava_add_col`('users', 'department', "VARCHAR(100) DEFAULT ''");
CALL `kalarava_add_col`('users', 'semester', 'TINYINT NULL');
CALL `kalarava_add_col`('users', 'phone', "VARCHAR(30) DEFAULT ''");
CALL `kalarava_add_col`('users', 'profile_image', "VARCHAR(500) DEFAULT ''");
CALL `kalarava_add_col`('users', 'team_name', "VARCHAR(120) DEFAULT ''");
CALL `kalarava_add_col`('users', 'team_logo', "VARCHAR(500) DEFAULT ''");
CALL `kalarava_add_col`('users', 'team_members', 'TEXT NULL');
CALL `kalarava_add_col`('users', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');
CALL `kalarava_add_col`('users', 'registration_status', "ENUM('Pending Payment','Active','Suspended') NOT NULL DEFAULT 'Active'");
CALL `kalarava_add_col`('users', 'payment_status', "ENUM('Not Required','Pending','Paid','Failed') NOT NULL DEFAULT 'Not Required'");

ALTER TABLE `users` MODIFY COLUMN `name` VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE `users` MODIFY COLUMN `role` ENUM('student', 'faculty', 'admin', 'super_admin') NOT NULL DEFAULT 'student';

UPDATE `users` SET `full_name` = `name` WHERE (`full_name` IS NULL OR `full_name` = '') AND `name` IS NOT NULL;
UPDATE `users` SET `college_id` = 1 WHERE `college_id` IS NULL;

-- 3. Departments & Event Categories
CREATE TABLE IF NOT EXISTS `departments` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `department_code` VARCHAR(32) NOT NULL UNIQUE,
  `department_name` VARCHAR(150) NOT NULL UNIQUE,
  `description` VARCHAR(300) DEFAULT '',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `event_categories` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `category_name` VARCHAR(80) NOT NULL UNIQUE,
  `description` VARCHAR(300) DEFAULT '',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 4. Events (Compatible with existing events table)
CREATE TABLE IF NOT EXISTS `events` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `college_id` INT NOT NULL DEFAULT 1,
  `name` VARCHAR(200) NOT NULL DEFAULT '',
  `event_name` VARCHAR(200) NOT NULL DEFAULT '',
  `description` TEXT NOT NULL,
  `image` VARCHAR(500) DEFAULT '',
  `category` VARCHAR(60) NOT NULL DEFAULT 'Technical Events',
  `event_date` DATE NOT NULL,
  `time_label` VARCHAR(40) NOT NULL DEFAULT '10:00 AM',
  `event_time` VARCHAR(40) NOT NULL DEFAULT '10:00 AM',
  `venue` VARCHAR(200) NOT NULL,
  `registration_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `capacity` INT NOT NULL DEFAULT 200,
  `max_participants` INT NOT NULL DEFAULT 200,
  `registered_count` INT NOT NULL DEFAULT 0,
  `registration_deadline` DATE NOT NULL DEFAULT '2027-01-01',
  `status` ENUM('Upcoming', 'Registration Open', 'Registration Closed', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Registration Open',
  `is_public` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CALL `kalarava_add_col`('events', 'college_id', 'INT NOT NULL DEFAULT 1');
CALL `kalarava_add_col`('events', 'name', "VARCHAR(200) NOT NULL DEFAULT ''");
CALL `kalarava_add_col`('events', 'event_name', "VARCHAR(200) NOT NULL DEFAULT ''");
CALL `kalarava_add_col`('events', 'event_time', "VARCHAR(40) NOT NULL DEFAULT '10:00 AM'");
CALL `kalarava_add_col`('events', 'registration_fee', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
CALL `kalarava_add_col`('events', 'max_participants', 'INT NOT NULL DEFAULT 200');
CALL `kalarava_add_col`('events', 'registered_count', 'INT NOT NULL DEFAULT 0');
CALL `kalarava_add_col`('events', 'registration_deadline', "DATE NOT NULL DEFAULT '2027-01-01'");
CALL `kalarava_add_col`('events', 'status', "ENUM('Upcoming', 'Registration Open', 'Registration Closed', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Registration Open'");
CALL `kalarava_add_col`('events', 'participation_type', "ENUM('Solo', 'Team', 'Both') NOT NULL DEFAULT 'Both'");
CALL `kalarava_add_col`('events', 'solo_allowed', 'TINYINT(1) NOT NULL DEFAULT 1');
CALL `kalarava_add_col`('events', 'team_allowed', 'TINYINT(1) NOT NULL DEFAULT 1');
CALL `kalarava_add_col`('events', 'min_team_members', 'INT NOT NULL DEFAULT 2');
CALL `kalarava_add_col`('events', 'max_team_members', 'INT NOT NULL DEFAULT 5');
CALL `kalarava_add_col`('events', 'team_fee_mode', "ENUM('per_team', 'per_member') NOT NULL DEFAULT 'per_team'");
CALL `kalarava_add_col`('events', 'is_public', 'TINYINT(1) NOT NULL DEFAULT 1');

UPDATE `events`
  SET `solo_allowed` = CASE WHEN `participation_type` = 'Team' THEN 0 ELSE 1 END,
      `team_allowed` = CASE WHEN `participation_type` = 'Solo' THEN 0 ELSE 1 END
  WHERE `participation_type` IS NOT NULL;

ALTER TABLE `events` MODIFY COLUMN `name` VARCHAR(200) NOT NULL DEFAULT '';
UPDATE `events` SET `event_name` = `name` WHERE (`event_name` IS NULL OR `event_name` = '') AND `name` IS NOT NULL;
UPDATE `events` SET `event_time` = COALESCE(NULLIF(`time_label`, ''), '10:00 AM') WHERE `event_time` IS NULL OR `event_time` = '';
UPDATE `events` SET `max_participants` = COALESCE(`capacity`, 200) WHERE `max_participants` IS NULL OR `max_participants` = 0;
UPDATE `events` SET `registration_deadline` = COALESCE(DATE(`event_date`), '2027-01-01') WHERE `registration_deadline` = '2027-01-01' AND `event_date` IS NOT NULL;

-- 5. Event Registrations (Compatible with existing registrations table)
CREATE TABLE IF NOT EXISTS `registrations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `registration_code` VARCHAR(60) NULL,
  `user_id` INT NULL,
  `student_id` INT NULL,
  `event_id` INT NOT NULL,
  `college_id` INT NOT NULL DEFAULT 1,
  `qr_token` VARCHAR(120) NULL,
  `qr_code_data_url` MEDIUMTEXT,
  `status` ENUM('registered','attended','cancelled') DEFAULT 'registered',
  `registration_date` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `payment_status` ENUM('Not Required', 'Pending', 'Paid', 'Failed', 'Refunded') NOT NULL DEFAULT 'Not Required',
  `registration_status` ENUM('Pending Payment', 'Confirmed', 'Cancelled', 'Completed') NOT NULL DEFAULT 'Confirmed',
  `attendance_status` ENUM('Pending', 'Present', 'Absent') NOT NULL DEFAULT 'Pending',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CALL `kalarava_add_col`('registrations', 'registration_code', 'VARCHAR(60) NULL');
CALL `kalarava_add_col`('registrations', 'student_id', 'INT NULL');
CALL `kalarava_add_col`('registrations', 'college_id', 'INT NOT NULL DEFAULT 1');
CALL `kalarava_add_col`('registrations', 'qr_token', 'VARCHAR(120) NULL');
CALL `kalarava_add_col`('registrations', 'qr_code_data_url', 'MEDIUMTEXT NULL');
CALL `kalarava_add_col`('registrations', 'registration_date', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP');
CALL `kalarava_add_col`('registrations', 'payment_status', "ENUM('Not Required','Pending','Under Review','Paid','Failed','Refunded') NOT NULL DEFAULT 'Not Required'");
ALTER TABLE `registrations` MODIFY COLUMN `payment_status` ENUM('Not Required','Pending','Under Review','Paid','Failed','Refunded') NOT NULL DEFAULT 'Not Required';
CALL `kalarava_add_col`('registrations', 'registration_fee', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
CALL `kalarava_add_col`('registrations', 'team_name', "VARCHAR(120) DEFAULT ''");
CALL `kalarava_add_col`('registrations', 'team_logo', "VARCHAR(500) DEFAULT ''");
CALL `kalarava_add_col`('registrations', 'participation_mode', "ENUM('Solo', 'Team') NOT NULL DEFAULT 'Solo'");
CALL `kalarava_add_col`('registrations', 'team_leader_id', 'INT NULL');
CALL `kalarava_add_col`('registrations', 'team_members', 'TEXT NULL');
CALL `kalarava_add_col`('registrations', 'registration_status', "ENUM('Pending Payment','Confirmed','Join Successful','Cancelled','Completed') NOT NULL DEFAULT 'Confirmed'");
ALTER TABLE `registrations` MODIFY COLUMN `registration_status` ENUM('Pending Payment','Confirmed','Join Successful','Cancelled','Completed') NOT NULL DEFAULT 'Confirmed';
CALL `kalarava_add_col`('registrations', 'attendance_status', "ENUM('Pending','Present','Absent') NOT NULL DEFAULT 'Pending'");
CALL `kalarava_add_col`('registrations', 'created_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP');

UPDATE `registrations` SET `student_id` = `user_id` WHERE `student_id` IS NULL AND `user_id` IS NOT NULL;
UPDATE `registrations` SET `team_leader_id` = `student_id` WHERE `team_leader_id` IS NULL AND `student_id` IS NOT NULL;

CREATE TABLE IF NOT EXISTS `registration_team_members` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `registration_id` INT NOT NULL,
  `event_id` INT NOT NULL,
  `member_student_id` INT NULL,
  `member_name` VARCHAR(120) NOT NULL,
  `member_usn` VARCHAR(40) NOT NULL,
  `member_department` VARCHAR(60) DEFAULT '',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_rtm_event_usn` (`event_id`, `member_usn`),
  INDEX `idx_rtm_reg` (`registration_id`),
  INDEX `idx_rtm_student` (`member_student_id`),
  CONSTRAINT `fk_rtm_reg` FOREIGN KEY (`registration_id`) REFERENCES `registrations`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rtm_event` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;
UPDATE `registrations` SET `registration_code` = CONCAT('KLR-MIG-', `id`) WHERE `registration_code` IS NULL OR `registration_code` = '';
UPDATE `registrations` SET `qr_token` = CONCAT('MIG-', `id`, '-', REPLACE(UUID(), '-', '')) WHERE `qr_token` IS NULL OR `qr_token` = '';
UPDATE `registrations`
  SET `registration_status` = CASE `status` WHEN 'attended' THEN 'Completed' WHEN 'cancelled' THEN 'Cancelled' ELSE 'Confirmed' END,
      `attendance_status` = CASE `status` WHEN 'attended' THEN 'Present' ELSE 'Pending' END
  WHERE `status` IS NOT NULL;

UPDATE `registrations` r
JOIN `events` e ON e.`id` = r.`event_id`
SET r.`registration_fee` = COALESCE(e.`registration_fee`, 0.00)
WHERE r.`registration_fee` = 0.00 AND e.`registration_fee` > 0;

UPDATE `events` e
SET `registered_count` = (
  SELECT COUNT(*) FROM `registrations` r WHERE r.`event_id` = e.`id` AND r.`registration_status` != 'Cancelled'
);

-- 6. Attendance (QR Scanner & Manual Logs)
CREATE TABLE IF NOT EXISTS `attendance` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `registration_id` INT NOT NULL UNIQUE,
  `student_id` INT NOT NULL,
  `event_id` INT NOT NULL,
  `college_id` INT NOT NULL DEFAULT 1,
  `attendance_status` ENUM('Pending', 'Present', 'Absent') NOT NULL DEFAULT 'Present',
  `scan_method` ENUM('QR', 'Manual') NOT NULL DEFAULT 'QR',
  `marked_by` INT NULL,
  `attended_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_att_event` (`event_id`),
  INDEX `idx_att_college` (`college_id`),
  CONSTRAINT `fk_att_reg` FOREIGN KEY (`registration_id`) REFERENCES `registrations`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_att_student` FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_att_event` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 7. Payments, Audit Logs & Admin Payment Settings
CREATE TABLE IF NOT EXISTS `payments` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `student_id` INT NOT NULL,
  `event_id` INT NULL,
  `registration_id` INT NULL,
  `college_id` INT NOT NULL DEFAULT 1,
  `payment_type` ENUM('event', 'registration') NOT NULL DEFAULT 'event',
  `razorpay_order_id` VARCHAR(120) NOT NULL UNIQUE,
  `razorpay_payment_id` VARCHAR(120) DEFAULT '',
  `utr_number` VARCHAR(80) DEFAULT '',
  `paid_to_phone` VARCHAR(30) DEFAULT '',
  `verified_by` INT NULL,
  `verification_source` VARCHAR(40) DEFAULT '',
  `webhook_event_id` VARCHAR(120) DEFAULT '',
  `failure_reason` VARCHAR(300) DEFAULT '',
  `amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'INR',
  `payment_status` ENUM('Pending', 'Paid', 'Failed') NOT NULL DEFAULT 'Pending',
  `payment_method` VARCHAR(60) DEFAULT 'Razorpay',
  `payment_date` TIMESTAMP NULL,
  `verified_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_pay_status` (`payment_status`),
  INDEX `idx_pay_order` (`razorpay_order_id`),
  INDEX `idx_pay_college` (`college_id`)
) ENGINE=InnoDB;

ALTER TABLE `payments` MODIFY COLUMN `event_id` INT NULL;
ALTER TABLE `payments` MODIFY COLUMN `registration_id` INT NULL;
ALTER TABLE `payments` MODIFY COLUMN `payment_status` ENUM('Pending','Under Review','Paid','Failed','Refunded') NOT NULL DEFAULT 'Pending';
CALL `kalarava_add_col`('payments', 'payment_type', "ENUM('event','registration') NOT NULL DEFAULT 'event'");
CALL `kalarava_add_col`('payments', 'verification_source', "VARCHAR(40) DEFAULT ''");
CALL `kalarava_add_col`('payments', 'webhook_event_id', "VARCHAR(120) DEFAULT ''");
CALL `kalarava_add_col`('payments', 'failure_reason', "VARCHAR(300) DEFAULT ''");
CALL `kalarava_add_col`('payments', 'ai_risk_score', 'INT NOT NULL DEFAULT 0');
CALL `kalarava_add_col`('payments', 'ai_risk_level', "ENUM('Low','Medium','High') NOT NULL DEFAULT 'Low'");
CALL `kalarava_add_col`('payments', 'ai_decision', "ENUM('Safe','Review Required','Suspicious') NOT NULL DEFAULT 'Safe'");
CALL `kalarava_add_col`('payments', 'ai_flags', 'TEXT NULL');
CALL `kalarava_add_col`('payments', 'ai_summary', "VARCHAR(500) DEFAULT ''");
CALL `kalarava_add_col`('payments', 'proof_image_url', "VARCHAR(500) DEFAULT ''");
CALL `kalarava_add_col`('payments', 'upi_qr_data_url', 'MEDIUMTEXT NULL');
CALL `kalarava_add_col`('payments', 'upi_intent_uri', "VARCHAR(700) DEFAULT ''");
CALL `kalarava_add_col`('payments', 'payment_date', 'TIMESTAMP NULL');
CALL `kalarava_add_col`('payments', 'verified_at', 'TIMESTAMP NULL');
CALL `kalarava_add_col`('payments', 'refunded_at', 'TIMESTAMP NULL');
UPDATE `payments` SET `payment_date` = `created_at` WHERE `payment_date` IS NULL;
UPDATE `payments` SET `verified_at` = `created_at` WHERE `payment_status` = 'Paid' AND `verified_at` IS NULL;

CREATE TABLE IF NOT EXISTS `payment_audit_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `payment_id` INT NULL,
  `student_id` INT NULL,
  `college_id` INT NOT NULL DEFAULT 1,
  `event_type` VARCHAR(60) NOT NULL,
  `actor_id` INT NULL,
  `actor_role` VARCHAR(30) DEFAULT '',
  `ip_address` VARCHAR(64) DEFAULT '',
  `details` TEXT,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_audit_payment` (`payment_id`),
  INDEX `idx_audit_college` (`college_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `payment_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `college_id` INT NOT NULL UNIQUE,
  `student_registration_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `admin_phone` VARCHAR(30) DEFAULT '',
  `upi_id` VARCHAR(120) DEFAULT '',
  `account_name` VARCHAR(120) DEFAULT 'KALARAVA Admin',
  `instructions` VARCHAR(500) DEFAULT 'Send the event fee via UPI/PhonePe/GPay to the admin number and enter your UTR / Transaction ID for verification.',
  `updated_by` INT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CALL `kalarava_add_col`('payment_settings', 'student_registration_fee', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
CALL `kalarava_add_col`('payment_settings', 'qr_code_url', "VARCHAR(500) DEFAULT ''");

-- 8. Notifications (Compatible with existing notifications table)
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `recipient_id` INT NULL,
  `college_id` INT NOT NULL DEFAULT 1,
  `title` VARCHAR(180) NOT NULL,
  `message` TEXT NOT NULL,
  `type` ENUM('event', 'registration', 'payment', 'reminder', 'announcement', 'cancellation', 'certificate') NOT NULL DEFAULT 'announcement',
  `related_event_id` INT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CALL `kalarava_add_col`('notifications', 'recipient_id', 'INT NULL');
CALL `kalarava_add_col`('notifications', 'college_id', 'INT NOT NULL DEFAULT 1');
CALL `kalarava_add_col`('notifications', 'type', "ENUM('event','registration','payment','reminder','announcement','cancellation','certificate') NOT NULL DEFAULT 'announcement'");
CALL `kalarava_add_col`('notifications', 'related_event_id', 'INT NULL');
CALL `kalarava_add_col`('notifications', 'is_read', 'TINYINT(1) NOT NULL DEFAULT 0');

-- 9. Digital Certificates
CREATE TABLE IF NOT EXISTS `certificates` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `certificate_code` VARCHAR(60) NOT NULL UNIQUE,
  `student_id` INT NOT NULL,
  `event_id` INT NOT NULL,
  `registration_id` INT NOT NULL UNIQUE,
  `college_id` INT NOT NULL DEFAULT 1,
  `issued_by` INT NULL,
  `issued_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_cert_student_event` (`student_id`, `event_id`)
) ENGINE=InnoDB;

-- 10. Event Feedback & Reviews
CREATE TABLE IF NOT EXISTS `feedback` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `student_id` INT NOT NULL,
  `event_id` INT NOT NULL,
  `college_id` INT NOT NULL DEFAULT 1,
  `rating` TINYINT NOT NULL,
  `review_text` TEXT,
  `is_approved` TINYINT(1) NOT NULL DEFAULT 1,
  `moderated_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_feedback_student_event` (`student_id`, `event_id`),
  INDEX `idx_fb_event` (`event_id`)
) ENGINE=InnoDB;

-- 11. Live Sports Scoreboard
CREATE TABLE IF NOT EXISTS `sports_scores` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `college_id` INT NOT NULL DEFAULT 1,
  `event_id` INT NULL,
  `sport_type` VARCHAR(40) NOT NULL DEFAULT 'Cricket',
  `match_title` VARCHAR(160) NOT NULL,
  `team_a` VARCHAR(80) NOT NULL,
  `team_b` VARCHAR(80) NOT NULL,
  `score_a` VARCHAR(40) NOT NULL DEFAULT '0',
  `score_b` VARCHAR(40) NOT NULL DEFAULT '0',
  `period_label` VARCHAR(60) NOT NULL DEFAULT '1st Innings',
  `match_status` ENUM('Upcoming', 'Live', 'Half Time', 'Paused', 'Completed') NOT NULL DEFAULT 'Live',
  `summary` VARCHAR(260) DEFAULT '',
  `winner` VARCHAR(80) DEFAULT '',
  `updated_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_scores_status` (`match_status`)
) ENGINE=InnoDB;

DROP PROCEDURE IF EXISTS `kalarava_add_col`;
