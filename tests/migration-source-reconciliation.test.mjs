import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { splitSqlStatements, normalizeStatement, identifyStatement, buildMigrationSourceReport } from "../scripts/reconcile-migration-sources.mjs";

test("SQL statement splitter respects strings, dollar-quoted functions, and nested comments", () => {
  const sql = String.raw`-- header
create table public.sample (value text default 'a;b');
/* outer /* nested ; */ comment */
create function public.example() returns text language sql as $body$
  select 'inside;body';
$body$;
`;
  const statements = splitSqlStatements(sql);
  assert.equal(statements.length, 2);
  assert.match(statements[0], /'a;b'/);
  assert.match(statements[1], /inside;body/);
});

test("normalization removes layout differences without changing quoted literals", () => {
  assert.equal(normalizeStatement("CREATE TABLE public.a (x text);"), "CREATE TABLE public.a (x text)");
  assert.equal(normalizeStatement("CREATE  TABLE\npublic.a (x text)"), "CREATE TABLE public.a (x text)");
  assert.notEqual(normalizeStatement("select 'CaseSensitive'"), normalizeStatement("select 'casesensitive'"));
});

test("statement identity marks same-target candidates for review, not as equivalence", () => {
  assert.equal(identifyStatement('create policy "Users read" on public.sample for select using (true)'), "policy:users read@public.sample");
  assert.equal(identifyStatement("alter table public.sample enable row level security"), "table:public.sample");
  assert.equal(identifyStatement("alter table public.sample add constraint sample_check check (true)"), "constraint:public.sample.sample_check");
  assert.equal(identifyStatement("revoke execute on function public.sample_fn() from public"), "function:public.sample_fn");
  assert.equal(identifyStatement("grant select on public.social_connections to authenticated"), "privilege-target:public.social_connections");
  assert.equal(identifyStatement("insert into storage.buckets (id, name) values ('portfolio-assets', 'portfolio-assets')"), "storage-bucket:portfolio-assets");
});

test("production migration recovery archive receives a read-only statement coverage report", () => {
  const report = buildMigrationSourceReport();
  assert.ok(report.sourceMigrationCount > 0);
  assert.ok(report.recoveryMigrationCount >= 17);
  assert.equal(report.warning.includes("does not inspect or modify production"), true);
  assert.ok(report.migrations.every(migration => migration.statementCount > 0));
  console.log("MIGRATION_SOURCE_RECONCILIATION " + JSON.stringify({
    sourceMigrationCount: report.sourceMigrationCount,
    recoveryMigrationCount: report.recoveryMigrationCount,
    migrations: report.migrations.map(({ statements, ...summary }) => ({
      ...summary,
      candidates: [...new Set(statements.flatMap(statement => statement.activeFiles ?? []))],
      nonExactStatements: statements
        .filter(statement => statement.match !== "exact_statement")
        .map(({ match, identity, activeFiles }) => ({ match, identity: identity ?? null, activeFiles: activeFiles ?? [] }))
    }))
  }));
});


test("production release gate distinguishes source recovery from semantic migration reconciliation", () => {
  const document = readFileSync(
    new URL("../docs/supabase-production-migration-reconciliation-2026-12-17.md", import.meta.url),
    "utf8"
  );
  assert.match(document, /does \*\*not\*\* establish statement-level equivalence/);
  assert.match(document, /The remaining release blockers are statement-level reconciliation and a reviewed activation plan/);
  assert.match(document, /Do not run blanket `db push`, `db reset`, or `migration repair`/);
});
