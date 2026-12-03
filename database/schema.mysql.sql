-- SKSoftware Complete Company Management, Attendance, Work Monitoring & Examination System
-- Target: MySQL 8.0+ / TiDB Cloud
-- Normalized Schema with Foreign Keys, Indexes, Timestamps & Constraints

CREATE DATABASE IF NOT EXISTS sksoftware CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE sksoftware;

-- 1. admins
CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin', 'admin') NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_admins_email (email)
) ENGINE=InnoDB;

-- 2. departments
CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  code VARCHAR(30) NOT NULL UNIQUE,
  description TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. roles
CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 4. permissions
CREATE TABLE IF NOT EXISTS permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 5. employees
CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  department_id INT NULL,
  role_id INT NULL,
  designation VARCHAR(120) NOT NULL,
  joining_date DATE NOT NULL,
  contact_number VARCHAR(30) NULL,
  profile_photo VARCHAR(500) NULL,
  status ENUM('active', 'inactive', 'on_leave') NOT NULL DEFAULT 'active',
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_employees_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
  CONSTRAINT fk_employees_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL,
  CONSTRAINT fk_employees_created_by FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
  INDEX idx_employees_dept (department_id),
  INDEX idx_employees_status (status)
) ENGINE=InnoDB;

-- 6. employee_credentials
CREATE TABLE IF NOT EXISTS employee_credentials (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at DATETIME NULL,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_emp_cred_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 7. employee_permissions (Individual Employee Access Control)
CREATE TABLE IF NOT EXISTS employee_permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL UNIQUE,
  work_monitoring_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  task_monitoring_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  can_view_exam_results BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_emp_perm_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_emp_perm_admin FOREIGN KEY (updated_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 8. office_locations (GPS Geofencing)
CREATE TABLE IF NOT EXISTS office_locations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  address TEXT NOT NULL,
  latitude DECIMAL(10, 7) NOT NULL,
  longitude DECIMAL(10, 7) NOT NULL,
  radius_meters INT NOT NULL DEFAULT 100,
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 9. attendance_settings (Global, Department-specific, or Employee-specific)
CREATE TABLE IF NOT EXISTS attendance_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  scope_type ENUM('global', 'department', 'employee') NOT NULL DEFAULT 'global',
  department_id INT NULL,
  employee_id INT NULL,
  first_checkin_time VARCHAR(8) NOT NULL DEFAULT '10:00:00',
  last_checkin_time VARCHAR(8) NOT NULL DEFAULT '10:05:00',
  grace_period_minutes INT NOT NULL DEFAULT 0,
  late_rule ENUM('mark_late', 'block_checkin') NOT NULL DEFAULT 'mark_late',
  office_start_time VARCHAR(8) NOT NULL DEFAULT '10:00:00',
  office_end_time VARCHAR(8) NOT NULL DEFAULT '18:00:00',
  full_day_hours DECIMAL(4, 2) NOT NULL DEFAULT 8.00,
  half_day_hours DECIMAL(4, 2) NOT NULL DEFAULT 4.00,
  overtime_after_hours DECIMAL(4, 2) NOT NULL DEFAULT 8.50,
  break_duration_minutes INT NOT NULL DEFAULT 60,
  weekly_working_days VARCHAR(64) NOT NULL DEFAULT 'Mon,Tue,Wed,Thu,Fri',
  require_gps BOOLEAN NOT NULL DEFAULT TRUE,
  max_gps_accuracy_meters INT NOT NULL DEFAULT 150,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_att_set_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_set_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  INDEX idx_att_set_scope (scope_type, department_id, employee_id)
) ENGINE=InnoDB;

-- 10. attendance_records
CREATE TABLE IF NOT EXISTS attendance_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  attendance_date DATE NOT NULL,
  office_location_id INT NULL,
  check_in_time DATETIME NULL,
  check_out_time DATETIME NULL,
  working_minutes INT NOT NULL DEFAULT 0,
  break_minutes INT NOT NULL DEFAULT 0,
  late_minutes INT NOT NULL DEFAULT 0,
  early_departure_minutes INT NOT NULL DEFAULT 0,
  overtime_minutes INT NOT NULL DEFAULT 0,
  location_status ENUM('verified', 'outside_radius', 'gps_unavailable', 'spoof_suspected', 'manual_override') NOT NULL DEFAULT 'verified',
  attendance_status ENUM('present', 'late', 'half_day', 'absent', 'on_leave') NOT NULL DEFAULT 'present',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_emp_date (employee_id, attendance_date),
  CONSTRAINT fk_att_rec_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_rec_office FOREIGN KEY (office_location_id) REFERENCES office_locations(id) ON DELETE SET NULL,
  INDEX idx_att_rec_date (attendance_date),
  INDEX idx_att_rec_status (attendance_status)
) ENGINE=InnoDB;

-- 11. attendance_location_logs
CREATE TABLE IF NOT EXISTS attendance_location_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  attendance_record_id INT NULL,
  action_type ENUM('check_in', 'check_out', 'blocked_attempt') NOT NULL,
  latitude DECIMAL(10, 7) NULL,
  longitude DECIMAL(10, 7) NULL,
  accuracy_meters DECIMAL(10, 2) NULL,
  distance_meters DECIMAL(10, 2) NULL,
  verification_status ENUM('verified', 'outside_radius', 'gps_unavailable', 'spoof_suspected') NOT NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(500) NULL,
  reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_att_loc_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_loc_rec FOREIGN KEY (attendance_record_id) REFERENCES attendance_records(id) ON DELETE SET NULL,
  INDEX idx_att_loc_emp_date (employee_id, created_at)
) ENGINE=InnoDB;

-- 12. attendance_correction_requests
CREATE TABLE IF NOT EXISTS attendance_correction_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  attendance_record_id INT NULL,
  attendance_date DATE NOT NULL,
  requested_check_in DATETIME NULL,
  requested_check_out DATETIME NULL,
  reason TEXT NOT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by INT NULL,
  review_notes TEXT NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_corr_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_corr_rec FOREIGN KEY (attendance_record_id) REFERENCES attendance_records(id) ON DELETE SET NULL,
  CONSTRAINT fk_corr_admin FOREIGN KEY (reviewed_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 13. tasks
CREATE TABLE IF NOT EXISTS tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  start_date DATE NOT NULL,
  deadline DATETIME NOT NULL,
  priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
  status ENUM('not_started', 'in_progress', 'under_review', 'completed') NOT NULL DEFAULT 'not_started',
  progress_percent INT NOT NULL DEFAULT 0,
  created_by INT NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
  INDEX idx_tasks_status (status),
  INDEX idx_tasks_deadline (deadline)
) ENGINE=InnoDB;

-- 14. task_assignments
CREATE TABLE IF NOT EXISTS task_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  task_id INT NOT NULL,
  employee_id INT NOT NULL,
  assigned_by INT NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_task_emp (task_id, employee_id),
  CONSTRAINT fk_ta_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_ta_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ta_admin FOREIGN KEY (assigned_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 15. task_comments
CREATE TABLE IF NOT EXISTS task_comments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  task_id INT NOT NULL,
  author_type ENUM('admin', 'employee') NOT NULL,
  author_id INT NOT NULL,
  comment TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tc_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  INDEX idx_tc_task (task_id)
) ENGINE=InnoDB;

-- 16. question_banks
CREATE TABLE IF NOT EXISTS question_banks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(100) NOT NULL,
  description TEXT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_qb_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 17. questions
CREATE TABLE IF NOT EXISTS questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_bank_id INT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  image_url VARCHAR(500) NULL,
  question_type ENUM('mcq', 'multiple_select', 'true_false', 'fill_blank', 'short_answer', 'long_answer', 'coding', 'image_based', 'paragraph_based') NOT NULL,
  correct_answer TEXT NULL,
  marks DECIMAL(6, 2) NOT NULL DEFAULT 1.00,
  negative_marks DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  difficulty ENUM('easy', 'medium', 'hard') NOT NULL DEFAULT 'medium',
  category VARCHAR(100) NOT NULL DEFAULT 'General',
  explanation TEXT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_q_bank FOREIGN KEY (question_bank_id) REFERENCES question_banks(id) ON DELETE SET NULL,
  CONSTRAINT fk_q_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
  INDEX idx_q_type (question_type),
  INDEX idx_q_category (category)
) ENGINE=InnoDB;

-- 18. question_options
CREATE TABLE IF NOT EXISTS question_options (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  option_label VARCHAR(10) NOT NULL,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_qo_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  INDEX idx_qo_question (question_id)
) ENGINE=InnoDB;

-- 19. tests
CREATE TABLE IF NOT EXISTS tests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  description TEXT NULL,
  instructions TEXT NULL,
  total_marks DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
  passing_marks DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
  start_time DATETIME NOT NULL,
  end_time DATETIME NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 30,
  max_attempts INT NOT NULL DEFAULT 1,
  random_question_order BOOLEAN NOT NULL DEFAULT FALSE,
  random_answer_order BOOLEAN NOT NULL DEFAULT FALSE,
  fixed_start_mode BOOLEAN NOT NULL DEFAULT FALSE,
  allowed_violations INT NOT NULL DEFAULT 0,
  violation_action ENUM('auto_submit', 'terminate') NOT NULL DEFAULT 'terminate',
  show_result_immediately BOOLEAN NOT NULL DEFAULT TRUE,
  allow_answer_review BOOLEAN NOT NULL DEFAULT FALSE,
  assignment_scope ENUM('all', 'department', 'selected') NOT NULL DEFAULT 'selected',
  status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tests_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
  INDEX idx_tests_schedule (start_time, end_time)
) ENGINE=InnoDB;

-- 20. test_questions
CREATE TABLE IF NOT EXISTS test_questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  test_id INT NOT NULL,
  question_id INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_test_question (test_id, question_id),
  CONSTRAINT fk_tq_test FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE,
  CONSTRAINT fk_tq_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 21. test_assignments
CREATE TABLE IF NOT EXISTS test_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  test_id INT NOT NULL,
  employee_id INT NOT NULL,
  extra_attempts_granted INT NOT NULL DEFAULT 0,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_test_emp (test_id, employee_id),
  CONSTRAINT fk_testa_test FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE,
  CONSTRAINT fk_testa_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 22. test_attempts
CREATE TABLE IF NOT EXISTS test_attempts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  test_id INT NOT NULL,
  employee_id INT NOT NULL,
  attempt_number INT NOT NULL DEFAULT 1,
  started_at DATETIME NOT NULL,
  server_deadline_at DATETIME NOT NULL,
  submitted_at DATETIME NULL,
  status ENUM('in_progress', 'submitted', 'auto_submitted', 'terminated') NOT NULL DEFAULT 'in_progress',
  objective_marks DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
  descriptive_marks DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
  total_marks_obtained DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
  passed BOOLEAN NULL,
  violation_count INT NOT NULL DEFAULT 0,
  termination_reason VARCHAR(255) NULL,
  question_order_json TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tatt_test FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE,
  CONSTRAINT fk_tatt_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  INDEX idx_tatt_test_emp (test_id, employee_id)
) ENGINE=InnoDB;

-- 23. test_answers
CREATE TABLE IF NOT EXISTS test_answers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  attempt_id INT NOT NULL,
  question_id INT NOT NULL,
  answer_text TEXT NULL,
  selected_option_ids_json TEXT NULL,
  is_correct BOOLEAN NULL,
  marks_awarded DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  needs_manual_grading BOOLEAN NOT NULL DEFAULT FALSE,
  graded_by INT NULL,
  grader_feedback TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_attempt_question (attempt_id, question_id),
  CONSTRAINT fk_tans_attempt FOREIGN KEY (attempt_id) REFERENCES test_attempts(id) ON DELETE CASCADE,
  CONSTRAINT fk_tans_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  CONSTRAINT fk_tans_admin FOREIGN KEY (graded_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 24. exam_violations
CREATE TABLE IF NOT EXISTS exam_violations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  attempt_id INT NOT NULL,
  employee_id INT NOT NULL,
  test_id INT NOT NULL,
  violation_type ENUM('fullscreen_exit', 'tab_switch', 'window_blur', 'page_reload', 'navigation_away') NOT NULL,
  details VARCHAR(255) NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ev_attempt FOREIGN KEY (attempt_id) REFERENCES test_attempts(id) ON DELETE CASCADE,
  CONSTRAINT fk_ev_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ev_test FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE,
  INDEX idx_ev_attempt (attempt_id)
) ENGINE=InnoDB;

-- 25. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  recipient_type ENUM('admin', 'employee') NOT NULL,
  recipient_id INT NULL,
  category VARCHAR(60) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  link VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_recipient (recipient_type, recipient_id, is_read)
) ENGINE=InnoDB;

-- 26. company_settings
CREATE TABLE IF NOT EXISTS company_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  company_name VARCHAR(200) NOT NULL DEFAULT 'SKSoftware Technologies',
  company_logo VARCHAR(500) NULL,
  company_address TEXT NULL,
  weekly_holidays VARCHAR(64) NOT NULL DEFAULT 'Sat,Sun',
  annual_leave_quota INT NOT NULL DEFAULT 18,
  default_exam_allowed_violations INT NOT NULL DEFAULT 0,
  default_exam_violation_action ENUM('auto_submit', 'terminate') NOT NULL DEFAULT 'terminate',
  email_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  in_app_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 27. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  actor_type ENUM('admin', 'employee', 'system') NOT NULL,
  actor_id INT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id INT NULL,
  details_json TEXT NULL,
  ip_address VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_actor (actor_type, actor_id),
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB;
