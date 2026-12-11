/** Valeurs de départ des réglages (copie de app_settings, utilisée avant le chargement). */
export const DEFAULT_SETTINGS: Record<string, number> = {
  max_active_activities: 3, new_max_active_activities: 1, questions_per_day: 5, new_questions_per_day: 2, answers_per_day: 20,
  new_answers_per_day: 5, chat_per_minute: 10, new_chat_per_minute: 5, new_account_hours: 3, recovery_max_attempts: 5,
  recovery_lock_minutes: 15, chat_write_hours: 12, chat_read_days: 7, default_duration_hours: 4, max_days_ahead: 60,
  reports_auto_hide: 3, visitor_grace_days: 1, visitor_max_days: 21
};
