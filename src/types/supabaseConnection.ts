// ==============================================================================
// GRIMSKY READINESS — Shared Supabase Connection & Diagnostic Types (Phase 1)
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

export type RuntimeDataMode =
  | 'DEMONSTRATION_MODE'
  | 'DATABASE_CONNECTED'
  | 'DATABASE_DEGRADED';

export type DiagnosticCheckStatus =
  | 'VERIFIED'
  | 'PARTIAL'
  | 'NOT_CONFIGURED'
  | 'FAILED';

export type SupabaseKeyClassification =
  | 'MISSING'
  | 'PUBLISHABLE'
  | 'ANON_JWT'
  | 'SECRET_KEY_BLOCKED'
  | 'INVALID_FORMAT';

export type SupabaseDiagnosticCheckId =
  | 'envVarsDetected'
  | 'apiReachable'
  | 'databaseQueriesOperational'
  | 'schemaInitialized'
  | 'authenticationOperational'
  | 'databasePersistenceOperational'
  | 'rlsConfigured'
  | 'tenantIsolationVerified'
  | 'evidenceStorageOperational';

export interface SupabaseDiagnosticCheck {
  id: SupabaseDiagnosticCheckId;
  label: string;
  status: DiagnosticCheckStatus;
  summary: string;
  detail: string;
  latencyMs?: number;
  evidence?: string[];
}

export interface MigrationFileSummary {
  version: string;
  filename: string;
  order: number;
  title: string;
  description: string;
  nonDestructive: boolean;
  immediateRls: boolean;
  tablesCreated: string[];
  modulesCovered: string[];
  status: 'APPLIED' | 'PENDING';
  sqlContent?: string;
}

export interface SchemaGapCategory {
  module: string;
  missingTables: string[];
  columnAndFkExtensions: string[];
  rlsRequirements: string[];
}

export interface SupabaseConnectionDiagnosticsReport {
  checkedAt: string;
  lastSuccessfulConnectionTest: string | null;
  databaseSchemaVersion: string;
  runtimeMode: RuntimeDataMode;
  demonstrationDataActive: boolean;
  databaseReadyForCutover: boolean;
  projectHost: string | null;
  keyClassification: SupabaseKeyClassification;
  envSource: {
    urlVariable: 'VITE_SUPABASE_URL' | 'SUPABASE_URL' | null;
    keyVariable: 'VITE_SUPABASE_PUBLISHABLE_KEY' | 'SUPABASE_PUBLISHABLE_KEY' | null;
  };
  envStatus: {
    viteSupabaseUrlSet: boolean;
    viteSupabasePublishableKeySet: boolean;
    supabaseUrlSet: boolean;
    supabasePublishableKeySet: boolean;
    geminiApiKeyConfigured: boolean;
  };
  checks: {
    envVarsDetected: SupabaseDiagnosticCheck;
    apiReachable: SupabaseDiagnosticCheck;
    databaseQueriesOperational: SupabaseDiagnosticCheck;
    schemaInitialized: SupabaseDiagnosticCheck;
    authenticationOperational: SupabaseDiagnosticCheck;
    databasePersistenceOperational: SupabaseDiagnosticCheck;
    rlsConfigured: SupabaseDiagnosticCheck;
    tenantIsolationVerified: SupabaseDiagnosticCheck;
    evidenceStorageOperational: SupabaseDiagnosticCheck;
  };
  migrationStatus: {
    totalCount: number;
    appliedCount: number;
    pendingCount: number;
    appliedFilenames: string[];
    summaryLabel: string;
  };
  schemaAudit: {
    expectedTablesCount: number;
    detectedTablesCount: number;
    detectedTables: string[];
    missingTables: string[];
    healthRpcDeployed: boolean;
    rlsEnabledCount: number | null;
    rlsPoliciesCount: number | null;
    evidenceBucketExists: boolean | null;
    evidenceBucketPrivate: boolean | null;
  };
  migrationFiles: MigrationFileSummary[];
  schemaGaps: SchemaGapCategory[];
  nextRequiredSteps: string[];
}
