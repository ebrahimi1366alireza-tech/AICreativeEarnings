import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function splitSqlStatements(sql) {
  const statements = [];
  let current = "";
  let i = 0;
  let singleQuoted = false;
  let doubleQuoted = false;
  let lineComment = false;
  let blockDepth = 0;
  let dollarTag = null;

  while (i < sql.length) {
    const char = sql[i];
    const next = sql[i + 1];

    if (lineComment) {
      if (char === "\n") {
        lineComment = false;
        current += "\n";
      }
      i += 1;
      continue;
    }
    if (blockDepth > 0) {
      if (char === "/" && next === "*") {
        blockDepth += 1;
        i += 2;
      } else if (char === "*" && next === "/") {
        blockDepth -= 1;
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }
    if (dollarTag) {
      if (sql.startsWith(dollarTag, i)) {
        current += dollarTag;
        i += dollarTag.length;
        dollarTag = null;
      } else {
        current += char;
        i += 1;
      }
      continue;
    }
    if (singleQuoted) {
      current += char;
      if (char === "'" && next === "'") {
        current += next;
        i += 2;
      } else {
        if (char === "'") singleQuoted = false;
        i += 1;
      }
      continue;
    }
    if (doubleQuoted) {
      current += char;
      if (char === '"' && next === '"') {
        current += next;
        i += 2;
      } else {
        if (char === '"') doubleQuoted = false;
        i += 1;
      }
      continue;
    }

    if (char === "-" && next === "-") {
      lineComment = true;
      current += " ";
      i += 2;
      continue;
    }
    if (char === "/" && next === "*") {
      blockDepth = 1;
      current += " ";
      i += 2;
      continue;
    }
    if (char === "'") {
      singleQuoted = true;
      current += char;
      i += 1;
      continue;
    }
    if (char === '"') {
      doubleQuoted = true;
      current += char;
      i += 1;
      continue;
    }
    if (char === "$") {
      const match = sql.slice(i).match(/^\$[A-Za-z_0-9]*\$/);
      if (match) {
        dollarTag = match[0];
        current += dollarTag;
        i += dollarTag.length;
        continue;
      }
    }
    if (char === ";") {
      if (current.trim()) statements.push(current.trim());
      current = "";
      i += 1;
      continue;
    }
    current += char;
    i += 1;
  }

  if (current.trim()) statements.push(current.trim());
  return statements;
}

export function normalizeStatement(statement) {
  return statement.replace(/\s+/g, " ").trim().replace(/;$/, "");
}

function unquoteIdentifier(value) {
  return value.replaceAll('"', "").toLowerCase();
}

export function identifyStatement(statement) {
  const patterns = [
    [/^create\s+(?:or\s+replace\s+)?(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?([a-z0-9_."]+)/i, m => "table:" + unquoteIdentifier(m[1])],
    [/^alter\s+table\s+([a-z0-9_."]+)\s+add\s+constraint\s+([a-z0-9_."]+)/i, m => "constraint:" + unquoteIdentifier(m[1]) + "." + unquoteIdentifier(m[2])],
    [/^create\s+(?:unique\s+)?index\s+(?:if\s+not\s+exists\s+)?([a-z0-9_."]+)/i, m => "index:" + unquoteIdentifier(m[1])],
    [/^create\s+(?:or\s+replace\s+)?function\s+([a-z0-9_."]+)/i, m => "function:" + unquoteIdentifier(m[1])],
    [/^create\s+policy\s+(.+?)\s+on\s+([a-z0-9_."]+)/i, m => "policy:" + unquoteIdentifier(m[1]) + "@" + unquoteIdentifier(m[2])],
    [/^drop\s+policy\s+(?:if\s+exists\s+)?(.+?)\s+on\s+([a-z0-9_."]+)/i, m => "policy:" + unquoteIdentifier(m[1]) + "@" + unquoteIdentifier(m[2])],
    [/^create\s+trigger\s+([a-z0-9_."]+)/i, m => "trigger:" + unquoteIdentifier(m[1])],
    [/^create\s+extension\s+(?:if\s+not\s+exists\s+)?([a-z0-9_."]+)/i, m => "extension:" + unquoteIdentifier(m[1])],
    [/^alter\s+table\s+(?:if\s+exists\s+)?([a-z0-9_."]+)/i, m => "table:" + unquoteIdentifier(m[1])],
    [/^(?:grant|revoke)\s+[\s\S]*?\s+on\s+function\s+([a-z0-9_."]+)/i, m => "function:" + unquoteIdentifier(m[1])],
    [/^(?:grant|revoke)\s+[\s\S]*?\s+on\s+table\s+([a-z0-9_."]+)/i, m => "table:" + unquoteIdentifier(m[1])],
    [/^(?:grant|revoke)\s+[\s\S]*?\s+on\s+schema\s+([a-z0-9_."]+)/i, m => "schema:" + unquoteIdentifier(m[1])],
    [/^(?:grant|revoke)\s+[\s\S]*?\s+on\s+([a-z0-9_."]+)/i, m => "privilege-target:" + unquoteIdentifier(m[1])],
    [/^insert\s+into\s+storage\.buckets[\s\S]*?values\s*\(\s*\x27([^\x27]+)\x27/i, m => "storage-bucket:" + unquoteIdentifier(m[1])],
    [/^insert\s+into\s+([a-z0-9_."]+)/i, m => "insert-target:" + unquoteIdentifier(m[1])]
  ];
  for (const [pattern, key] of patterns) {
    const match = statement.match(pattern);
    if (match) return key(match);
  }
  return null;
}

export function buildMigrationSourceReport(rootDir = process.cwd()) {
  const recoveryDir = path.join(rootDir, "supabase", "migration-recovery");
  const sourceDir = path.join(rootDir, "supabase", "migrations");
  const recoveryFiles = fs.existsSync(recoveryDir)
    ? fs.readdirSync(recoveryDir).filter(name => name.endsWith(".sql")).sort()
    : [];
  const sourceFiles = fs.existsSync(sourceDir)
    ? fs.readdirSync(sourceDir).filter(name => name.endsWith(".sql")).sort()
    : [];

  const activeStatements = new Map();
  const activeIdentities = new Map();
  for (const file of sourceFiles) {
    const sql = fs.readFileSync(path.join(sourceDir, file), "utf8");
    for (const raw of splitSqlStatements(sql)) {
      const normalized = normalizeStatement(raw);
      if (!normalized) continue;
      if (!activeStatements.has(normalized)) activeStatements.set(normalized, []);
      activeStatements.get(normalized).push(file);
      const identity = identifyStatement(normalized);
      if (identity) {
        if (!activeIdentities.has(identity)) activeIdentities.set(identity, []);
        activeIdentities.get(identity).push(file);
      }
    }
  }

  const migrations = recoveryFiles.map(file => {
    const sql = fs.readFileSync(path.join(recoveryDir, file), "utf8");
    const statements = splitSqlStatements(sql).map(normalizeStatement).filter(Boolean);
    const results = statements.map(statement => {
      const exactFiles = activeStatements.get(statement) ?? [];
      if (exactFiles.length) {
        return { match: "exact_statement", activeFiles: [...new Set(exactFiles)] };
      }
      const identity = identifyStatement(statement);
      const relatedFiles = identity ? [...new Set(activeIdentities.get(identity) ?? [])] : [];
      return relatedFiles.length
        ? { match: "same_target_requires_review", identity, activeFiles: relatedFiles }
        : { match: "no_source_match", identity };
    });
    const exact = results.filter(result => result.match === "exact_statement").length;
    const related = results.filter(result => result.match === "same_target_requires_review").length;
    const unmatched = results.filter(result => result.match === "no_source_match").length;
    return {
      file,
      statementCount: statements.length,
      exactStatementMatches: exact,
      sameTargetReviewCandidates: related,
      noSourceMatch: unmatched,
      redactedRecoveryCopy: /\[REDACTED[_A-Z]*\]/.test(sql),
      classification: unmatched === 0 && related === 0
        ? "all_statements_exact"
        : exact + related > 0
          ? "partial_or_semantic_review_required"
          : "no_exact_or_same_target_match",
      statements: results
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    sourceMigrationCount: sourceFiles.length,
    recoveryMigrationCount: recoveryFiles.length,
    warning: "Exact statement matches prove source-text presence only. Same-target candidates are not proof of semantic equivalence. This report does not inspect or modify production.",
    migrations
  };
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  const report = buildMigrationSourceReport();
  console.log("MIGRATION_SOURCE_RECONCILIATION " + JSON.stringify({
    generatedAt: report.generatedAt,
    sourceMigrationCount: report.sourceMigrationCount,
    recoveryMigrationCount: report.recoveryMigrationCount,
    warning: report.warning,
    migrations: report.migrations.map(({ statements, ...summary }) => ({
      ...summary,
      candidates: [...new Set(statements.flatMap(statement => statement.activeFiles ?? []))],
      nonExactStatements: statements
        .filter(statement => statement.match !== "exact_statement")
        .map(({ match, identity, activeFiles }) => ({ match, identity: identity ?? null, activeFiles: activeFiles ?? [] }))
    }))
  }, null, 2));
}
