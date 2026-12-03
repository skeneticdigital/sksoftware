import db from '../config/db.js';

export async function runMigrations() {
  // 1. admins
  if (!(await db.schema.hasTable('admins'))) {
    await db.schema.createTable('admins', (t) => {
      t.increments('id').primary();
      t.string('name', 150).notNullable();
      t.string('email', 191).notNullable().unique();
      t.string('password_hash', 255).notNullable();
      t.string('role', 30).notNullable().defaultTo('admin');
      t.boolean('is_active').notNullable().defaultTo(true);
      t.datetime('last_login_at').nullable();
      t.timestamps(true, true);
    });
  }

  // 2. departments
  if (!(await db.schema.hasTable('departments'))) {
    await db.schema.createTable('departments', (t) => {
      t.increments('id').primary();
      t.string('name', 120).notNullable().unique();
      t.string('code', 30).notNullable().unique();
      t.text('description').nullable();
      t.timestamps(true, true);
    });
  }

  // 3. roles
  if (!(await db.schema.hasTable('roles'))) {
    await db.schema.createTable('roles', (t) => {
      t.increments('id').primary();
      t.string('name', 80).notNullable().unique();
      t.string('description', 255).nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  // 4. permissions
  if (!(await db.schema.hasTable('permissions'))) {
    await db.schema.createTable('permissions', (t) => {
      t.increments('id').primary();
      t.string('code', 80).notNullable().unique();
      t.string('name', 120).notNullable();
      t.string('description', 255).nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  // 5. employees
  if (!(await db.schema.hasTable('employees'))) {
    await db.schema.createTable('employees', (t) => {
      t.increments('id').primary();
      t.string('employee_code', 50).notNullable().unique();
      t.string('name', 150).notNullable();
      t.string('email', 191).notNullable().unique();
      t.integer('department_id').unsigned().nullable().references('id').inTable('departments').onDelete('SET NULL');
      t.integer('role_id').unsigned().nullable().references('id').inTable('roles').onDelete('SET NULL');
      t.string('designation', 120).notNullable();
      t.date('joining_date').notNullable();
      t.string('contact_number', 30).nullable();
      t.string('profile_photo', 500).nullable();
      t.string('status', 20).notNullable().defaultTo('active');
      t.integer('created_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.timestamps(true, true);
      t.index(['department_id']);
      t.index(['status']);
    });
  }

  // 6. employee_credentials
  if (!(await db.schema.hasTable('employee_credentials'))) {
    await db.schema.createTable('employee_credentials', (t) => {
      t.increments('id').primary();
      t.integer('employee_id').unsigned().notNullable().unique().references('id').inTable('employees').onDelete('CASCADE');
      t.string('password_hash', 255).notNullable();
      t.boolean('must_change_password').notNullable().defaultTo(false);
      t.datetime('last_login_at').nullable();
      t.integer('failed_attempts').notNullable().defaultTo(0);
      t.datetime('locked_until').nullable();
      t.timestamps(true, true);
    });
  }

  // 7. employee_permissions
  if (!(await db.schema.hasTable('employee_permissions'))) {
    await db.schema.createTable('employee_permissions', (t) => {
      t.increments('id').primary();
      t.integer('employee_id').unsigned().notNullable().unique().references('id').inTable('employees').onDelete('CASCADE');
      t.boolean('work_monitoring_enabled').notNullable().defaultTo(false);
      t.boolean('task_monitoring_enabled').notNullable().defaultTo(false);
      t.boolean('can_view_exam_results').notNullable().defaultTo(true);
      t.integer('updated_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.timestamps(true, true);
    });
  }

  // 8. office_locations
  if (!(await db.schema.hasTable('office_locations'))) {
    await db.schema.createTable('office_locations', (t) => {
      t.increments('id').primary();
      t.string('name', 150).notNullable();
      t.text('address').notNullable();
      t.decimal('latitude', 10, 7).notNullable();
      t.decimal('longitude', 10, 7).notNullable();
      t.integer('radius_meters').notNullable().defaultTo(100);
      t.boolean('is_primary').notNullable().defaultTo(true);
      t.boolean('is_active').notNullable().defaultTo(true);
      t.timestamps(true, true);
    });
  }

  // 9. attendance_settings
  if (!(await db.schema.hasTable('attendance_settings'))) {
    await db.schema.createTable('attendance_settings', (t) => {
      t.increments('id').primary();
      t.string('scope_type', 20).notNullable().defaultTo('global');
      t.integer('department_id').unsigned().nullable().references('id').inTable('departments').onDelete('CASCADE');
      t.integer('employee_id').unsigned().nullable().references('id').inTable('employees').onDelete('CASCADE');
      t.string('first_checkin_time', 8).notNullable().defaultTo('10:00:00');
      t.string('last_checkin_time', 8).notNullable().defaultTo('10:05:00');
      t.integer('grace_period_minutes').notNullable().defaultTo(0);
      t.string('late_rule', 20).notNullable().defaultTo('mark_late');
      t.string('office_start_time', 8).notNullable().defaultTo('10:00:00');
      t.string('office_end_time', 8).notNullable().defaultTo('18:00:00');
      t.decimal('full_day_hours', 4, 2).notNullable().defaultTo(8.0);
      t.decimal('half_day_hours', 4, 2).notNullable().defaultTo(4.0);
      t.decimal('overtime_after_hours', 4, 2).notNullable().defaultTo(8.5);
      t.integer('break_duration_minutes').notNullable().defaultTo(60);
      t.string('weekly_working_days', 64).notNullable().defaultTo('Mon,Tue,Wed,Thu,Fri');
      t.boolean('require_gps').notNullable().defaultTo(true);
      t.integer('max_gps_accuracy_meters').notNullable().defaultTo(150);
      t.timestamps(true, true);
    });
  }

  // 10. attendance_records
  if (!(await db.schema.hasTable('attendance_records'))) {
    await db.schema.createTable('attendance_records', (t) => {
      t.increments('id').primary();
      t.integer('employee_id').unsigned().notNullable().references('id').inTable('employees').onDelete('CASCADE');
      t.string('attendance_date', 10).notNullable();
      t.integer('office_location_id').unsigned().nullable().references('id').inTable('office_locations').onDelete('SET NULL');
      t.datetime('check_in_time').nullable();
      t.datetime('check_out_time').nullable();
      t.integer('working_minutes').notNullable().defaultTo(0);
      t.integer('break_minutes').notNullable().defaultTo(0);
      t.integer('late_minutes').notNullable().defaultTo(0);
      t.integer('early_departure_minutes').notNullable().defaultTo(0);
      t.integer('overtime_minutes').notNullable().defaultTo(0);
      t.string('location_status', 30).notNullable().defaultTo('verified');
      t.string('attendance_status', 20).notNullable().defaultTo('present');
      t.text('notes').nullable();
      t.timestamps(true, true);
      t.unique(['employee_id', 'attendance_date']);
      t.index(['attendance_date']);
    });
  }

  // 11. attendance_location_logs
  if (!(await db.schema.hasTable('attendance_location_logs'))) {
    await db.schema.createTable('attendance_location_logs', (t) => {
      t.increments('id').primary();
      t.integer('employee_id').unsigned().notNullable().references('id').inTable('employees').onDelete('CASCADE');
      t.integer('attendance_record_id').unsigned().nullable().references('id').inTable('attendance_records').onDelete('SET NULL');
      t.string('action_type', 30).notNullable();
      t.decimal('latitude', 10, 7).nullable();
      t.decimal('longitude', 10, 7).nullable();
      t.decimal('accuracy_meters', 10, 2).nullable();
      t.decimal('distance_meters', 10, 2).nullable();
      t.string('verification_status', 30).notNullable();
      t.string('ip_address', 64).nullable();
      t.string('user_agent', 500).nullable();
      t.string('reason', 255).nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  // 12. attendance_correction_requests
  if (!(await db.schema.hasTable('attendance_correction_requests'))) {
    await db.schema.createTable('attendance_correction_requests', (t) => {
      t.increments('id').primary();
      t.integer('employee_id').unsigned().notNullable().references('id').inTable('employees').onDelete('CASCADE');
      t.integer('attendance_record_id').unsigned().nullable().references('id').inTable('attendance_records').onDelete('SET NULL');
      t.string('attendance_date', 10).notNullable();
      t.datetime('requested_check_in').nullable();
      t.datetime('requested_check_out').nullable();
      t.text('reason').notNullable();
      t.string('status', 20).notNullable().defaultTo('pending');
      t.integer('reviewed_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.text('review_notes').nullable();
      t.datetime('reviewed_at').nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  // 13. tasks
  if (!(await db.schema.hasTable('tasks'))) {
    await db.schema.createTable('tasks', (t) => {
      t.increments('id').primary();
      t.string('title', 255).notNullable();
      t.text('description').nullable();
      t.string('start_date', 10).notNullable();
      t.datetime('deadline').notNullable();
      t.string('priority', 20).notNullable().defaultTo('medium');
      t.string('status', 25).notNullable().defaultTo('not_started');
      t.integer('progress_percent').notNullable().defaultTo(0);
      t.integer('created_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.datetime('completed_at').nullable();
      t.timestamps(true, true);
    });
  }

  // 14. task_assignments
  if (!(await db.schema.hasTable('task_assignments'))) {
    await db.schema.createTable('task_assignments', (t) => {
      t.increments('id').primary();
      t.integer('task_id').unsigned().notNullable().references('id').inTable('tasks').onDelete('CASCADE');
      t.integer('employee_id').unsigned().notNullable().references('id').inTable('employees').onDelete('CASCADE');
      t.integer('assigned_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.timestamp('assigned_at').defaultTo(db.fn.now());
      t.unique(['task_id', 'employee_id']);
    });
  }

  // 15. task_comments
  if (!(await db.schema.hasTable('task_comments'))) {
    await db.schema.createTable('task_comments', (t) => {
      t.increments('id').primary();
      t.integer('task_id').unsigned().notNullable().references('id').inTable('tasks').onDelete('CASCADE');
      t.string('author_type', 20).notNullable();
      t.integer('author_id').unsigned().notNullable();
      t.text('comment').notNullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  // 16. question_banks
  if (!(await db.schema.hasTable('question_banks'))) {
    await db.schema.createTable('question_banks', (t) => {
      t.increments('id').primary();
      t.string('name', 150).notNullable();
      t.string('category', 100).notNullable();
      t.text('description').nullable();
      t.integer('created_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.timestamps(true, true);
    });
  }

  // 17. questions
  if (!(await db.schema.hasTable('questions'))) {
    await db.schema.createTable('questions', (t) => {
      t.increments('id').primary();
      t.integer('question_bank_id').unsigned().nullable().references('id').inTable('question_banks').onDelete('SET NULL');
      t.string('title', 255).notNullable();
      t.text('description').notNullable();
      t.string('image_url', 500).nullable();
      t.string('question_type', 30).notNullable();
      t.text('correct_answer').nullable();
      t.decimal('marks', 6, 2).notNullable().defaultTo(1.0);
      t.decimal('negative_marks', 6, 2).notNullable().defaultTo(0.0);
      t.string('difficulty', 20).notNullable().defaultTo('medium');
      t.string('category', 100).notNullable().defaultTo('General');
      t.text('explanation').nullable();
      t.integer('created_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.timestamps(true, true);
    });
  }

  // 18. question_options
  if (!(await db.schema.hasTable('question_options'))) {
    await db.schema.createTable('question_options', (t) => {
      t.increments('id').primary();
      t.integer('question_id').unsigned().notNullable().references('id').inTable('questions').onDelete('CASCADE');
      t.string('option_label', 10).notNullable();
      t.text('option_text').notNullable();
      t.boolean('is_correct').notNullable().defaultTo(false);
      t.integer('sort_order').notNullable().defaultTo(0);
    });
  }

  // 19. tests
  if (!(await db.schema.hasTable('tests'))) {
    await db.schema.createTable('tests', (t) => {
      t.increments('id').primary();
      t.string('name', 200).notNullable();
      t.text('description').nullable();
      t.text('instructions').nullable();
      t.decimal('total_marks', 8, 2).notNullable().defaultTo(0.0);
      t.decimal('passing_marks', 8, 2).notNullable().defaultTo(0.0);
      t.datetime('start_time').notNullable();
      t.datetime('end_time').notNullable();
      t.integer('duration_minutes').notNullable().defaultTo(30);
      t.integer('max_attempts').notNullable().defaultTo(1);
      t.boolean('random_question_order').notNullable().defaultTo(false);
      t.boolean('random_answer_order').notNullable().defaultTo(false);
      t.boolean('fixed_start_mode').notNullable().defaultTo(false);
      t.integer('allowed_violations').notNullable().defaultTo(0);
      t.string('violation_action', 20).notNullable().defaultTo('terminate');
      t.boolean('show_result_immediately').notNullable().defaultTo(true);
      t.boolean('allow_answer_review').notNullable().defaultTo(false);
      t.string('assignment_scope', 20).notNullable().defaultTo('selected');
      t.string('status', 20).notNullable().defaultTo('published');
      t.integer('created_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.timestamps(true, true);
    });
  }

  // 20. test_questions
  if (!(await db.schema.hasTable('test_questions'))) {
    await db.schema.createTable('test_questions', (t) => {
      t.increments('id').primary();
      t.integer('test_id').unsigned().notNullable().references('id').inTable('tests').onDelete('CASCADE');
      t.integer('question_id').unsigned().notNullable().references('id').inTable('questions').onDelete('CASCADE');
      t.integer('sort_order').notNullable().defaultTo(0);
      t.unique(['test_id', 'question_id']);
    });
  }

  // 21. test_assignments
  if (!(await db.schema.hasTable('test_assignments'))) {
    await db.schema.createTable('test_assignments', (t) => {
      t.increments('id').primary();
      t.integer('test_id').unsigned().notNullable().references('id').inTable('tests').onDelete('CASCADE');
      t.integer('employee_id').unsigned().notNullable().references('id').inTable('employees').onDelete('CASCADE');
      t.integer('extra_attempts_granted').notNullable().defaultTo(0);
      t.timestamp('assigned_at').defaultTo(db.fn.now());
      t.unique(['test_id', 'employee_id']);
    });
  }

  // 22. test_attempts
  if (!(await db.schema.hasTable('test_attempts'))) {
    await db.schema.createTable('test_attempts', (t) => {
      t.increments('id').primary();
      t.integer('test_id').unsigned().notNullable().references('id').inTable('tests').onDelete('CASCADE');
      t.integer('employee_id').unsigned().notNullable().references('id').inTable('employees').onDelete('CASCADE');
      t.integer('attempt_number').notNullable().defaultTo(1);
      t.datetime('started_at').notNullable();
      t.datetime('server_deadline_at').notNullable();
      t.datetime('submitted_at').nullable();
      t.string('status', 20).notNullable().defaultTo('in_progress');
      t.decimal('objective_marks', 8, 2).notNullable().defaultTo(0.0);
      t.decimal('descriptive_marks', 8, 2).notNullable().defaultTo(0.0);
      t.decimal('total_marks_obtained', 8, 2).notNullable().defaultTo(0.0);
      t.boolean('passed').nullable();
      t.integer('violation_count').notNullable().defaultTo(0);
      t.string('termination_reason', 255).nullable();
      t.text('question_order_json').nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  // 23. test_answers
  if (!(await db.schema.hasTable('test_answers'))) {
    await db.schema.createTable('test_answers', (t) => {
      t.increments('id').primary();
      t.integer('attempt_id').unsigned().notNullable().references('id').inTable('test_attempts').onDelete('CASCADE');
      t.integer('question_id').unsigned().notNullable().references('id').inTable('questions').onDelete('CASCADE');
      t.text('answer_text').nullable();
      t.text('selected_option_ids_json').nullable();
      t.boolean('is_correct').nullable();
      t.decimal('marks_awarded', 6, 2).notNullable().defaultTo(0.0);
      t.boolean('needs_manual_grading').notNullable().defaultTo(false);
      t.integer('graded_by').unsigned().nullable().references('id').inTable('admins').onDelete('SET NULL');
      t.text('grader_feedback').nullable();
      t.timestamp('updated_at').defaultTo(db.fn.now());
      t.unique(['attempt_id', 'question_id']);
    });
  }

  // 24. exam_violations
  if (!(await db.schema.hasTable('exam_violations'))) {
    await db.schema.createTable('exam_violations', (t) => {
      t.increments('id').primary();
      t.integer('attempt_id').unsigned().notNullable().references('id').inTable('test_attempts').onDelete('CASCADE');
      t.integer('employee_id').unsigned().notNullable().references('id').inTable('employees').onDelete('CASCADE');
      t.integer('test_id').unsigned().notNullable().references('id').inTable('tests').onDelete('CASCADE');
      t.string('violation_type', 30).notNullable();
      t.string('details', 255).nullable();
      t.timestamp('occurred_at').defaultTo(db.fn.now());
    });
  }

  // 25. notifications
  if (!(await db.schema.hasTable('notifications'))) {
    await db.schema.createTable('notifications', (t) => {
      t.increments('id').primary();
      t.string('recipient_type', 20).notNullable();
      t.integer('recipient_id').unsigned().nullable();
      t.string('category', 60).notNullable();
      t.string('title', 200).notNullable();
      t.text('message').notNullable();
      t.boolean('is_read').notNullable().defaultTo(false);
      t.string('link', 255).nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  // 26. company_settings
  if (!(await db.schema.hasTable('company_settings'))) {
    await db.schema.createTable('company_settings', (t) => {
      t.increments('id').primary();
      t.string('company_name', 200).notNullable().defaultTo('SKSoftware Technologies');
      t.string('company_logo', 500).nullable();
      t.text('company_address').nullable();
      t.string('weekly_holidays', 64).notNullable().defaultTo('Sat,Sun');
      t.integer('annual_leave_quota').notNullable().defaultTo(18);
      t.integer('default_exam_allowed_violations').notNullable().defaultTo(0);
      t.string('default_exam_violation_action', 20).notNullable().defaultTo('terminate');
      t.boolean('email_notifications_enabled').notNullable().defaultTo(false);
      t.boolean('in_app_notifications_enabled').notNullable().defaultTo(true);
      t.timestamp('updated_at').defaultTo(db.fn.now());
    });
  }

  // 27. audit_logs
  if (!(await db.schema.hasTable('audit_logs'))) {
    await db.schema.createTable('audit_logs', (t) => {
      t.increments('id').primary();
      t.string('actor_type', 20).notNullable();
      t.integer('actor_id').unsigned().nullable();
      t.string('action', 100).notNullable();
      t.string('entity_type', 80).notNullable();
      t.integer('entity_id').unsigned().nullable();
      t.text('details_json').nullable();
      t.string('ip_address', 64).nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  console.log('All 27 database tables migrated successfully.');
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('migrate.ts')) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
