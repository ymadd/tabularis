import { format, type SqlLanguage } from "sql-formatter";

/**
 * Monaco action id for the Format SQL command. Shared so the registration
 * (SqlEditorWrapper) and the toolbar invocation (Editor) cannot drift apart.
 */
export const FORMAT_SQL_ACTION_ID = "tabularis.formatSql";

const DRIVER_TO_LANGUAGE: Record<string, SqlLanguage> = {
  mysql: "mysql",
  mariadb: "mariadb",
  postgres: "postgresql",
  postgresql: "postgresql",
  sqlite: "sqlite",
};

export function getSqlFormatterLanguage(
  driver: string | null | undefined,
): SqlLanguage {
  if (!driver) return "sql";
  return DRIVER_TO_LANGUAGE[driver.toLowerCase()] ?? "sql";
}

export interface FormatSqlOptions {
  driver?: string | null;
  tabWidth?: number;
}

export function formatSql(sql: string, options: FormatSqlOptions = {}): string {
  const trimmed = sql.trim();
  if (!trimmed) return sql;

  return format(sql, {
    language: getSqlFormatterLanguage(options.driver),
    tabWidth: options.tabWidth ?? 2,
    keywordCase: "upper",
    // Preserve bind/variable placeholders. Without this, ":name" loses its
    // leading space ("=:name") and "@var" is split into "@ var", corrupting
    // MySQL user variables and named binds. Positional ($1) / ? stay intact.
    paramTypes: { named: [":", "@"] },
  });
}
