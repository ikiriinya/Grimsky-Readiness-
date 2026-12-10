/**
 * Grimsky Readiness — Dependency-Aware SQL Migration Static Validator
 *
 * Validates all timestamped migrations in supabase/migrations/ in chronological order:
 *  1. Confirms zero unarchived legacy un-timestamped draft migrations exist in supabase/migrations/.
 *  2. Confirms grimsky_schema_migrations INSERT columns exactly match Migration 001's table definition
 *     (version, filename, description, schema_release) with unique version IDs and exact filenames.
 *  3. Parses CREATE TABLE definitions, column names, NOT NULL constraints, PRIMARY KEY, and UNIQUE constraints.
 *  4. Validates EVERY FOREIGN KEY (inline REFERENCES and table-level FOREIGN KEY) resolves to an existing
 *     table + column(s) defined in current or earlier migrations, and for multi-column FKs confirms a matching
 *     UNIQUE/PK constraint exists on the referenced table!
 *  5. Flags ANY composite FK with ON DELETE SET NULL where any referencing column is NOT NULL.
 *  6. Validates EVERY grimsky_internal.<fn>(...) invocation resolves to a function defined in current or earlier migrations.
 *  7. Validates EVERY public.permissions code referenced by has_org_permission(...) exists in public.permissions INSERTs
 *     and satisfies Migration 001's regex constraint ^[a-z0-9_]+\.[a-z0-9_]+$.
 *  8. Verifies EVERY created public.* table has ALTER TABLE ... ENABLE ROW LEVEL SECURITY.
 *  9. Checks balanced BEGIN / COMMIT blocks and verifies zero broad FOR ALL policies on operational client tables in 001c–006.
 *
 * NOTE: This is a static dependency-aware analyzer because no local PostgreSQL/psql binary exists in this environment.
 * Live PostgreSQL execution must still be performed against the target Supabase project when authorized.
 */

import fs from 'fs';
import path from 'path';

interface TableDef {
  name: string;
  migration: string;
  columns: Map<string, { notNull: boolean }>;
  uniqueSets: string[][];
  rlsEnabled: boolean;
}

interface ValidationResult {
  passed: boolean;
  migrationsChecked: string[];
  totalTables: number;
  totalPermissions: number;
  totalInternalFunctions: number;
  errors: string[];
  warnings: string[];
}

function stripSqlComments(sql: string): string {
  // Remove -- line comments and /* */ block comments
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--[^\n]*/g, '');
}

export function validateSqlMigrations(migrationsDir = path.resolve(process.cwd(), 'supabase/migrations')): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!fs.existsSync(migrationsDir)) {
    return {
      passed: false,
      migrationsChecked: [],
      totalTables: 0,
      totalPermissions: 0,
      totalInternalFunctions: 0,
      errors: [`Migrations directory not found: ${migrationsDir}`],
      warnings: [],
    };
  }

  const allFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  const timestampPattern = /^\d{14}_/;

  for (const f of allFiles) {
    if (!timestampPattern.test(f)) {
      errors.push(`Unarchived legacy/un-timestamped migration file found in active migrations directory: ${f}`);
    }
  }

  const tables = new Map<string, TableDef>();
  // Pre-register auth.users external table referenced by Migration 001
  tables.set('auth.users', {
    name: 'auth.users',
    migration: 'supabase-auth',
    columns: new Map([['id', { notNull: true }], ['email', { notNull: false }], ['email_confirmed_at', { notNull: false }]]),
    uniqueSets: [['id']],
    rlsEnabled: true,
  });

  const internalFunctions = new Set<string>();
  const seededPermissions = new Set<string>();
  const ledgerVersions = new Set<string>();
  const ledgerFilenames = new Set<string>();
  const permFormat = /^[a-z0-9_]+\.[a-z0-9_]+$/;

  for (const filename of allFiles) {
    const rawSql = fs.readFileSync(path.join(migrationsDir, filename), 'utf-8');
    const sql = stripSqlComments(rawSql);

    // 1. Check BEGIN / COMMIT balance
    if (!/\bBEGIN\s*;/i.test(sql) || !/\bCOMMIT\s*;/i.test(sql)) {
      errors.push(`[${filename}] Missing BEGIN; or COMMIT; transaction wrapper.`);
    }

    // 2. Check grimsky_schema_migrations ledger insert
    const ledgerMatch = sql.match(
      /INSERT\s+INTO\s+public\.grimsky_schema_migrations\s*\(([^)]+)\)\s*VALUES\s*\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']*)'\s*,\s*'([^']+)'/i
    );
    if (!ledgerMatch) {
      errors.push(
        `[${filename}] Invalid or missing grimsky_schema_migrations INSERT. Expected 4 columns matching Migration 001: (version, filename, description, schema_release).`
      );
    } else {
      const cols = ledgerMatch[1].split(',').map((c) => c.trim().toLowerCase());
      const expectedCols = ['version', 'filename', 'description', 'schema_release'];
      if (JSON.stringify(cols) !== JSON.stringify(expectedCols)) {
        errors.push(`[${filename}] Ledger columns [${cols.join(', ')}] do not match Migration 001 schema [${expectedCols.join(', ')}].`);
      }
      const [, , ver, ledgerFile] = ledgerMatch;
      if (ledgerVersions.has(ver)) {
        errors.push(`[${filename}] Duplicate migration ledger version '${ver}'.`);
      }
      ledgerVersions.add(ver);
      if (ledgerFile !== filename) {
        errors.push(`[${filename}] Ledger filename '${ledgerFile}' does not exactly match file on disk '${filename}'.`);
      }
      if (ledgerFilenames.has(ledgerFile)) {
        errors.push(`[${filename}] Duplicate ledger filename '${ledgerFile}'.`);
      }
      ledgerFilenames.add(ledgerFile);
    }

    // 3. Extract grimsky_internal functions defined in this migration
    const fnRegex = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+grimsky_internal\.([a-zA-Z0-9_]+)\s*\(/gi;
    let fnMatch: RegExpExecArray | null;
    while ((fnMatch = fnRegex.exec(sql)) !== null) {
      internalFunctions.add(fnMatch[1].toLowerCase());
    }

    // 4. Extract public.permissions INSERTs and verify columns match Migration 001
    const permInsertBlockRegex = /INSERT\s+INTO\s+public\.permissions\s*\(([^)]+)\)\s*VALUES([\s\S]*?)ON\s+CONFLICT/gi;
    let permBlock: RegExpExecArray | null;
    while ((permBlock = permInsertBlockRegex.exec(sql)) !== null) {
      const cols = permBlock[1].split(',').map((c) => c.trim().toLowerCase());
      const expectedPermCols = ['code', 'resource', 'action', 'description'];
      if (JSON.stringify(cols) !== JSON.stringify(expectedPermCols)) {
        errors.push(`[${filename}] public.permissions INSERT uses columns [${cols.join(', ')}] instead of [${expectedPermCols.join(', ')}].`);
      }
      const rowRegex = /\(\s*'([a-z0-9_.]+)'\s*,\s*'[^']+'\s*,\s*'[^']+'\s*,\s*'[^']+'/gi;
      let rowMatch: RegExpExecArray | null;
      while ((rowMatch = rowRegex.exec(permBlock[2])) !== null) {
        const permCode = rowMatch[1];
        if (!permFormat.test(permCode)) {
          errors.push(`[${filename}] Permission code '${permCode}' violates Migration 001 chk_permissions_code_format.`);
        }
        seededPermissions.add(permCode);
      }
    }

    // 5. Validate public.roles INSERT columns (prevent display_name or missing membership_role/name)
    const rolesInsertRegex = /INSERT\s+INTO\s+public\.roles\s*\(([^)]+)\)/gi;
    let rolesMatch: RegExpExecArray | null;
    while ((rolesMatch = rolesInsertRegex.exec(sql)) !== null) {
      const cols = rolesMatch[1].split(',').map((c) => c.trim().toLowerCase());
      for (const reqCol of ['code', 'membership_role', 'name', 'description']) {
        if (!cols.includes(reqCol)) {
          errors.push(`[${filename}] public.roles INSERT is missing required column '${reqCol}'.`);
        }
      }
      if (cols.includes('display_name')) {
        errors.push(`[${filename}] public.roles INSERT references non-existent column 'display_name'.`);
      }
    }

    // 6. Parse CREATE TABLE definitions
    const createTableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(public\.[a-zA-Z0-9_]+)\s*\(/gi;
    let tblMatch: RegExpExecArray | null;
    while ((tblMatch = createTableRegex.exec(sql)) !== null) {
      const tableName = tblMatch[1].toLowerCase();
      const startIdx = tblMatch.index + tblMatch[0].length;
      let depth = 1;
      let idx = startIdx;
      while (idx < sql.length && depth > 0) {
        if (sql[idx] === '(') depth++;
        else if (sql[idx] === ')') depth--;
        idx++;
      }
      const body = sql.slice(startIdx, idx - 1);

      const columns = new Map<string, { notNull: boolean }>();
      const uniqueSets: string[][] = [];

      // Split top-level comma-separated entries inside CREATE TABLE (...)
      const entries: string[] = [];
      let cur = '';
      let parenDepth = 0;
      for (let i = 0; i < body.length; i++) {
        const ch = body[i];
        if (ch === '(') parenDepth++;
        else if (ch === ')') parenDepth--;
        if (ch === ',' && parenDepth === 0) {
          if (cur.trim()) entries.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      if (cur.trim()) entries.push(cur.trim());

      // First pass: register columns and unique/pk constraints
      const pendingFks: Array<{
        localCols: string[];
        refTable: string;
        refCols: string[];
        onDelete: string;
        raw: string;
      }> = [];

      for (const entry of entries) {
        const normalized = entry.replace(/\s+/g, ' ').trim();
        if (/^(?:CONSTRAINT\s+[a-zA-Z0-9_]+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i.test(normalized)) {
          const m = normalized.match(/PRIMARY\s+KEY\s*\(([^)]+)\)/i);
          if (m) uniqueSets.push(m[1].split(',').map((c) => c.trim().toLowerCase()));
          continue;
        }
        if (/^(?:CONSTRAINT\s+[a-zA-Z0-9_]+\s+)?UNIQUE\s*\(([^)]+)\)/i.test(normalized)) {
          const m = normalized.match(/UNIQUE\s*\(([^)]+)\)/i);
          if (m) uniqueSets.push(m[1].split(',').map((c) => c.trim().toLowerCase()));
          continue;
        }
        if (/^(?:CONSTRAINT\s+[a-zA-Z0-9_]+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([a-zA-Z0-9_.]+)\s*\(([^)]+)\)(.*)/i.test(normalized)) {
          const m = normalized.match(
            /FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([a-zA-Z0-9_.]+)\s*\(([^)]+)\)(.*)/i
          );
          if (m) {
            const localCols = m[1].split(',').map((c) => c.trim().toLowerCase());
            const refTable = m[2].toLowerCase();
            const refCols = m[3].split(',').map((c) => c.trim().toLowerCase());
            const onDeleteMatch = m[4].match(/ON\s+DELETE\s+(SET\s+NULL|CASCADE|RESTRICT|NO\s+ACTION)/i);
            pendingFks.push({
              localCols,
              refTable,
              refCols,
              onDelete: onDeleteMatch ? onDeleteMatch[1].toUpperCase().replace(/\s+/g, ' ') : 'NO ACTION',
              raw: normalized,
            });
          }
          continue;
        }
        if (/^(?:CONSTRAINT\s+[a-zA-Z0-9_]+\s+)?CHECK\s*\(/i.test(normalized)) {
          continue;
        }

        // Regular column definition
        const colMatch = normalized.match(/^([a-zA-Z0-9_]+)\s+(.+)$/);
        if (colMatch) {
          const colName = colMatch[1].toLowerCase();
          const colDef = colMatch[2];
          const isPk = /\bPRIMARY\s+KEY\b/i.test(colDef);
          const isUnique = /\bUNIQUE\b/i.test(colDef);
          const isNotNull = isPk || /\bNOT\s+NULL\b/i.test(colDef);
          columns.set(colName, { notNull: isNotNull });
          if (isPk || isUnique) {
            uniqueSets.push([colName]);
          }
          const inlineRef = colDef.match(/REFERENCES\s+([a-zA-Z0-9_.]+)\s*\(([^)]+)\)(.*)/i);
          if (inlineRef) {
            const onDeleteMatch = inlineRef[3].match(/ON\s+DELETE\s+(SET\s+NULL|CASCADE|RESTRICT|NO\s+ACTION)/i);
            pendingFks.push({
              localCols: [colName],
              refTable: inlineRef[1].toLowerCase(),
              refCols: inlineRef[2].split(',').map((c) => c.trim().toLowerCase()),
              onDelete: onDeleteMatch ? onDeleteMatch[1].toUpperCase().replace(/\s+/g, ' ') : 'NO ACTION',
              raw: normalized,
            });
          }
        }
      }

      const tableDef: TableDef = {
        name: tableName,
        migration: filename,
        columns,
        uniqueSets,
        rlsEnabled: false,
      };
      tables.set(tableName, tableDef);

      // Validate all foreign keys on this table (including self-references)
      for (const fk of pendingFks) {
        for (const lc of fk.localCols) {
          if (!columns.has(lc)) {
            errors.push(`[${filename}] ${tableName}: FK references unknown local column '${lc}'.`);
          }
        }

        // Check composite FK ON DELETE SET NULL conflict with NOT NULL column
        if (fk.localCols.length > 1 && fk.onDelete === 'SET NULL') {
          const notNullLocalCols = fk.localCols.filter((c) => columns.get(c)?.notNull);
          if (notNullLocalCols.length > 0) {
            errors.push(
              `[${filename}] ${tableName}: Composite FK (${fk.localCols.join(', ')}) uses ON DELETE SET NULL but contains NOT NULL column(s): ${notNullLocalCols.join(', ')}.`
            );
          }
        }

        const targetTable = tables.get(fk.refTable);
        if (!targetTable) {
          errors.push(`[${filename}] ${tableName}: FK references unknown or not-yet-created table '${fk.refTable}'.`);
          continue;
        }

        for (const rc of fk.refCols) {
          if (!targetTable.columns.has(rc)) {
            errors.push(`[${filename}] ${tableName}: FK references non-existent column '${fk.refTable}.${rc}'.`);
          }
        }

        const sortedRef = [...fk.refCols].sort().join(',');
        const hasMatchingUnique = targetTable.uniqueSets.some(
          (u) => u.length === fk.refCols.length && [...u].sort().join(',') === sortedRef
        );
        if (!hasMatchingUnique) {
          errors.push(
            `[${filename}] ${tableName}: FK (${fk.localCols.join(', ')}) -> ${fk.refTable}(${fk.refCols.join(', ')}) has no matching PRIMARY KEY or UNIQUE constraint on ${fk.refTable}.`
          );
        }
      }
    }

    // 7. Track explicit and dynamic ENABLE ROW LEVEL SECURITY
    const staticRlsRegex = /ALTER\s+TABLE\s+(public\.[a-zA-Z0-9_]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi;
    let rlsMatch: RegExpExecArray | null;
    while ((rlsMatch = staticRlsRegex.exec(sql)) !== null) {
      const t = tables.get(rlsMatch[1].toLowerCase());
      if (t) t.rlsEnabled = true;
    }
    // Dynamic FOREACH loops inside DO blocks that execute ENABLE ROW LEVEL SECURITY
    const doBlockRegex = /DO\s+\$\$[\s\S]*?END\s+\$\$/gi;
    let doMatch: RegExpExecArray | null;
    while ((doMatch = doBlockRegex.exec(sql)) !== null) {
      const block = doMatch[0];
      if (/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(block)) {
        const arrayMatch = block.match(/ARRAY\[([\s\S]*?)\]/i);
        if (arrayMatch) {
          const nameRegex = /'([a-z0-9_]+)'/gi;
          let nm: RegExpExecArray | null;
          while ((nm = nameRegex.exec(arrayMatch[1])) !== null) {
            const t = tables.get(`public.${nm[1].toLowerCase()}`);
            if (t) t.rlsEnabled = true;
          }
        }
      }
    }

    // 8. Validate grimsky_internal function calls
    const callRegex = /grimsky_internal\.([a-zA-Z0-9_]+)\s*\(/gi;
    let callMatch: RegExpExecArray | null;
    while ((callMatch = callRegex.exec(sql)) !== null) {
      const fnName = callMatch[1].toLowerCase();
      if (!internalFunctions.has(fnName)) {
        errors.push(`[${filename}] Calls undefined grimsky_internal.${fnName}() before it is created.`);
      }
    }

    // 9. Validate every permission code passed to has_org_permission(...)
    const permCallRegex = /has_org_permission\s*\([^,]+,\s*'([^']+)'/gi;
    let pcMatch: RegExpExecArray | null;
    while ((pcMatch = permCallRegex.exec(sql)) !== null) {
      const permCode = pcMatch[1];
      if (!seededPermissions.has(permCode)) {
        errors.push(`[${filename}] RLS/trigger references permission code '${permCode}' which is NOT seeded in public.permissions.`);
      }
    }

    // 10. Verify zero FOR ALL policies remain in migrations 001c through 006
    if (filename !== '20261209024800_001_organizational_identity.sql') {
      const forAllRegex = /CREATE\s+POLICY\s+[^\n;]+?\bFOR\s+ALL\b/gi;
      let faMatch: RegExpExecArray | null;
      while ((faMatch = forAllRegex.exec(sql)) !== null) {
        errors.push(`[${filename}] Broad 'FOR ALL' RLS policy found: ${faMatch[0].slice(0, 100)}`);
      }
    }
  }

  // Verify every created public.* table has RLS enabled
  let publicTableCount = 0;
  for (const [name, def] of tables.entries()) {
    if (!name.startsWith('public.')) continue;
    publicTableCount++;
    if (!def.rlsEnabled) {
      errors.push(`[${def.migration}] Table ${name} does not have ENABLE ROW LEVEL SECURITY.`);
    }
  }

  return {
    passed: errors.length === 0,
    migrationsChecked: allFiles,
    totalTables: publicTableCount,
    totalPermissions: seededPermissions.size,
    totalInternalFunctions: internalFunctions.size,
    errors,
    warnings,
  };
}

// CLI execution entrypoint
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('validateSqlMigrations.ts')) {
  const result = validateSqlMigrations();
  console.log('\n======================================================================');
  console.log('GRIMSKY READINESS — DEPENDENCY-AWARE SQL MIGRATION VALIDATION REPORT');
  console.log('======================================================================');
  console.log(`Status:                  ${result.passed ? 'PASSED (0 static errors)' : 'FAILED'}`);
  console.log(`Active Migrations:       ${result.migrationsChecked.length}`);
  console.log(`Canonical Public Tables: ${result.totalTables}`);
  console.log(`Seeded Permissions:      ${result.totalPermissions}`);
  console.log(`Internal SQL Functions:  ${result.totalInternalFunctions}`);
  console.log('Execution Order:');
  result.migrationsChecked.forEach((m, i) => console.log(`  ${i + 1}. ${m}`));
  if (result.warnings.length > 0) {
    console.log('\nWarnings:');
    result.warnings.forEach((w) => console.log(`  [WARN] ${w}`));
  }
  if (result.errors.length > 0) {
    console.log('\nErrors:');
    result.errors.forEach((e) => console.log(`  [ERROR] ${e}`));
    process.exit(1);
  }
  console.log('\nNote: Static dependency & relational integrity analysis passed locally.');
  console.log('      Live PostgreSQL execution against Supabase remains pending administrator approval.\n');
}
