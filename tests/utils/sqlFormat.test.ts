import { describe, it, expect } from "vitest";
import { getSqlFormatterLanguage, formatSql } from "../../src/utils/sqlFormat";

describe("sqlFormat", () => {
  describe("getSqlFormatterLanguage", () => {
    it("maps mysql driver to mysql", () => {
      expect(getSqlFormatterLanguage("mysql")).toBe("mysql");
    });

    it("maps postgres driver to postgresql", () => {
      expect(getSqlFormatterLanguage("postgres")).toBe("postgresql");
    });

    it("maps postgresql alias to postgresql", () => {
      expect(getSqlFormatterLanguage("postgresql")).toBe("postgresql");
    });

    it("maps sqlite driver to sqlite", () => {
      expect(getSqlFormatterLanguage("sqlite")).toBe("sqlite");
    });

    it("maps mariadb driver to mariadb", () => {
      expect(getSqlFormatterLanguage("mariadb")).toBe("mariadb");
    });

    it("is case-insensitive", () => {
      expect(getSqlFormatterLanguage("MySQL")).toBe("mysql");
      expect(getSqlFormatterLanguage("POSTGRES")).toBe("postgresql");
    });

    it("falls back to generic sql for unknown drivers", () => {
      expect(getSqlFormatterLanguage("oracle")).toBe("sql");
      expect(getSqlFormatterLanguage("some-plugin")).toBe("sql");
    });

    it("falls back to generic sql for null/undefined", () => {
      expect(getSqlFormatterLanguage(null)).toBe("sql");
      expect(getSqlFormatterLanguage(undefined)).toBe("sql");
      expect(getSqlFormatterLanguage("")).toBe("sql");
    });
  });

  describe("formatSql", () => {
    it("returns original input when query is empty or whitespace-only", () => {
      expect(formatSql("")).toBe("");
      expect(formatSql("   \n  ")).toBe("   \n  ");
    });

    it("formats a simple mysql query with uppercased keywords and indentation", () => {
      const input = "select id,name from users where active=true";
      const out = formatSql(input, { driver: "mysql" });
      expect(out).toContain("SELECT");
      expect(out).toContain("FROM");
      expect(out).toContain("WHERE");
      expect(out.split("\n").length).toBeGreaterThan(1);
    });

    it("respects custom tabWidth", () => {
      const input = "select a from (select id from t) x";
      const out = formatSql(input, { driver: "postgres", tabWidth: 4 });
      // Indented lines should use 4 spaces
      expect(out).toMatch(/^ {4}/m);
    });

    it("formats postgres-specific syntax without error", () => {
      const input =
        "select id from users where name ilike '%foo%' order by id limit 10";
      const out = formatSql(input, { driver: "postgres" });
      expect(out).toContain("ILIKE");
      expect(out).toContain("LIMIT");
    });

    it("uses generic sql dialect when driver is unknown", () => {
      const input = "select 1";
      expect(() => formatSql(input, { driver: "unknown-driver" })).not.toThrow();
    });

    it("preserves named (:name) and variable (@var) placeholders without splitting", () => {
      const input = "select * from t where a = :name and b = @v";
      const out = formatSql(input, { driver: "postgres" });
      expect(out).toContain(":name");
      expect(out).toContain("@v");
      // Regression: defaults turn these into "=:name" / "@ v", corrupting the query.
      expect(out).not.toContain("@ v");
      expect(out).toMatch(/=\s+:name/);
    });

    it("preserves positional ($1) and ? placeholders", () => {
      const input = "select * from t where a = $1 and b = ?";
      const out = formatSql(input, { driver: "postgres" });
      expect(out).toContain("$1");
      expect(out).toContain("?");
    });

    it("does not uppercase keywords inside string literals", () => {
      const input = "select 'select from where' as msg from t";
      const out = formatSql(input, { driver: "postgres" });
      expect(out).toContain("'select from where'");
    });

    it("keeps postgres casts and json operators intact", () => {
      const input = "select id::text, data->>'a' from t where info @> '{}'::jsonb";
      const out = formatSql(input, { driver: "postgres" });
      expect(out).toContain("id::text");
      expect(out).toContain("@>");
      expect(out).toContain("::jsonb");
    });
  });
});
