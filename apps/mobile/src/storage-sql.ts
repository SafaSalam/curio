/**
 * Shared SQL uses `$1, $2` placeholders. SQLite's numbered `?NNN` form keeps
 * the same positions, so a parameter can safely appear more than once.
 */
export function toQuestionMarks(sql: string): string {
  return sql.replace(/\$(\d+)/g, '?$1');
}
