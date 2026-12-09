// ==============================================================================
// GRIMSKY READINESS — Reusable External Integration Architecture Contracts
// Founder & Lead Architect: Caroline Ikiriinya
//
// Defines standardized connector interfaces, tenant scoping, credential vault
// reference contracts (zero plaintext secrets), sync history, exponential retry
// policies, and payload validation rules for all 9 enterprise integration
// categories.
//
// Honesty Invariant:
// - Does NOT fabricate live external connectors or fake live telemetry syncs.
// - Every unconfigured connector reports status = 'NOT_CONFIGURED_CONTRACT_ONLY'.
// ==============================================================================

export type IntegrationCategory =
  | 'CLOUD_INFRASTRUCTURE'
  | 'IDENTITY_PROVIDER'
  | 'HR_SYSTEM'
  | 'CYBERSECURITY_PLATFORM'
  | 'DOCUMENT_MANAGEMENT'
  | 'REGULATORY_INTELLIGENCE'
  | 'COMMUNICATION_SERVICE'
  | 'PAYMENT_PROVIDER'
  | 'EXTERNAL_API';

export type IntegrationAuthMethod =
  | 'OAUTH2_CLIENT_CREDENTIALS'
  | 'OAUTH2_PKCE_USER_DELEGATED'
  | 'OIDC_FEDERATED_ROLE'
  | 'HMAC_SIGNED_WEBHOOK'
  | 'SERVER_VAULT_API_TOKEN';

export type IntegrationAvailabilityStatus =
  | 'NOT_CONFIGURED_CONTRACT_ONLY'
  | 'CONFIGURED_PENDING_VERIFICATION'
  | 'ACTIVE_VERIFIED'
  | 'DEGRADED_RETRYING'
  | 'SUSPENDED_AUTH_ERROR';

export interface RetryBackoffPolicy {
  maxAttempts: number;
  initialDelayMs: number;
  backoffMultiplier: number;
  deadLetterQueueEnabled: boolean;
}

export interface IntegrationSyncRunRecord {
  runId: string;
  integrationId: string;
  organizationId: string;
  startedAt: string;
  completedAt: string | null;
  status: 'SUCCEEDED' | 'FAILED_RETRYABLE' | 'FAILED_PERMANENT' | 'DRY_RUN_CONTRACT';
  recordsIngested: number;
  validationErrorsCount: number;
  errorCode?: string | null;
  safeErrorSummary?: string | null;
}

export interface ExternalIntegrationContract {
  id: string;
  category: IntegrationCategory;
  providerKey: string;
  displayName: string;
  tenantScope: 'PER_ORGANIZATION' | 'GLOBAL_PLATFORM_LEVEL_1';
  authMethod: IntegrationAuthMethod;
  /** Strictly references a server-side secret vault alias; NEVER stores raw keys */
  credentialVaultKeyPattern: string;
  availabilityStatus: IntegrationAvailabilityStatus;
  readOnlyByDefault: boolean;
  validationSchemaRef: string;
  retryPolicy: RetryBackoffPolicy;
  targetModules: ('ASSESS' | 'RISK' | 'GOVERN' | 'ASSURANCE' | 'TRUST' | 'PLATFORM')[];
  targetDatabaseTable: string;
  honestStatusNote: string;
}

export const EXTERNAL_INTEGRATION_CONTRACTS: ExternalIntegrationContract[] = [
  {
    id: 'int-cloud-aws-gcp-azure',
    category: 'CLOUD_INFRASTRUCTURE',
    providerKey: 'cloud-cspm-connector',
    displayName: 'Cloud Infrastructure (AWS / GCP / Azure Read-Only Posture)',
    tenantScope: 'PER_ORGANIZATION',
    authMethod: 'OIDC_FEDERATED_ROLE',
    credentialVaultKeyPattern: 'vault://org/{organizationId}/cloud/{providerKey}/role-arn',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: true,
    validationSchemaRef: 'TelemetrySyncSchema',
    retryPolicy: { maxAttempts: 5, initialDelayMs: 2000, backoffMultiplier: 2, deadLetterQueueEnabled: true },
    targetModules: ['ASSURANCE', 'RISK'],
    targetDatabaseTable: 'public.external_integrations + public.integration_sync_runs',
    honestStatusNote: 'Contract and schema prepared; requires tenant OIDC role trust setup before live cloud polling.',
  },
  {
    id: 'int-idp-okta-entra-google',
    category: 'IDENTITY_PROVIDER',
    providerKey: 'idp-directory-connector',
    displayName: 'Identity Providers (Okta / Microsoft Entra ID / Google Workspace)',
    tenantScope: 'PER_ORGANIZATION',
    authMethod: 'OAUTH2_CLIENT_CREDENTIALS',
    credentialVaultKeyPattern: 'vault://org/{organizationId}/idp/{providerKey}/oauth-secret',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: true,
    validationSchemaRef: 'IdentityDirectorySnapshotSchema',
    retryPolicy: { maxAttempts: 4, initialDelayMs: 3000, backoffMultiplier: 2, deadLetterQueueEnabled: true },
    targetModules: ['ASSURANCE', 'GOVERN'],
    targetDatabaseTable: 'public.external_integrations + public.integration_sync_runs',
    honestStatusNote: 'Contract prepared for MFA coverage and deprovisioning checks; no live IdP credentials connected.',
  },
  {
    id: 'int-hris-workday-bamboohr',
    category: 'HR_SYSTEM',
    providerKey: 'hris-roster-connector',
    displayName: 'Human Resources Systems (Workday / BambooHR / Rippling)',
    tenantScope: 'PER_ORGANIZATION',
    authMethod: 'OAUTH2_CLIENT_CREDENTIALS',
    credentialVaultKeyPattern: 'vault://org/{organizationId}/hris/{providerKey}/token',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: true,
    validationSchemaRef: 'WorkforceRosterEventSchema',
    retryPolicy: { maxAttempts: 4, initialDelayMs: 5000, backoffMultiplier: 2, deadLetterQueueEnabled: true },
    targetModules: ['GOVERN'],
    targetDatabaseTable: 'public.external_integrations + public.workforce_training_records',
    honestStatusNote: 'Prepared to emit EMPLOYEE_ONBOARDED and EMPLOYEE_DEPARTED workflow events once configured.',
  },
  {
    id: 'int-sec-edr-siem-vuln',
    category: 'CYBERSECURITY_PLATFORM',
    providerKey: 'cybersecurity-telemetry-connector',
    displayName: 'Cybersecurity Platforms (CrowdStrike / Snyk / Qualys / GitHub Security)',
    tenantScope: 'PER_ORGANIZATION',
    authMethod: 'SERVER_VAULT_API_TOKEN',
    credentialVaultKeyPattern: 'vault://org/{organizationId}/security/{providerKey}/api-token',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: true,
    validationSchemaRef: 'SecurityControlFindingSchema',
    retryPolicy: { maxAttempts: 5, initialDelayMs: 2000, backoffMultiplier: 2, deadLetterQueueEnabled: true },
    targetModules: ['ASSURANCE', 'RISK'],
    targetDatabaseTable: 'public.external_integrations + public.integration_sync_runs',
    honestStatusNote: 'Read-only vulnerability & posture ingestion contract ready; live webhooks not provisioned.',
  },
  {
    id: 'int-dms-sharepoint-gdrive',
    category: 'DOCUMENT_MANAGEMENT',
    providerKey: 'dms-evidence-connector',
    displayName: 'Document Management Platforms (Google Drive / SharePoint / Confluence)',
    tenantScope: 'PER_ORGANIZATION',
    authMethod: 'OAUTH2_PKCE_USER_DELEGATED',
    credentialVaultKeyPattern: 'vault://org/{organizationId}/dms/{providerKey}/oauth-token',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: true,
    validationSchemaRef: 'DocumentMetadataSyncSchema',
    retryPolicy: { maxAttempts: 3, initialDelayMs: 2000, backoffMultiplier: 2, deadLetterQueueEnabled: false },
    targetModules: ['GOVERN', 'ASSURANCE'],
    targetDatabaseTable: 'public.external_integrations + public.shared_documents',
    honestStatusNote: 'All imported artifacts still default to UPLOADED_UNVERIFIED and require independent review.',
  },
  {
    id: 'int-regintel-feeds',
    category: 'REGULATORY_INTELLIGENCE',
    providerKey: 'global-regulatory-feed',
    displayName: 'Regulatory Intelligence Sources (Official Gazettes / ODPC / EDPB / NIST)',
    tenantScope: 'GLOBAL_PLATFORM_LEVEL_1',
    authMethod: 'SERVER_VAULT_API_TOKEN',
    credentialVaultKeyPattern: 'vault://platform/regintel/{providerKey}/feed-key',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: true,
    validationSchemaRef: 'GlobalObligationAmendmentDraftSchema',
    retryPolicy: { maxAttempts: 3, initialDelayMs: 10000, backoffMultiplier: 2, deadLetterQueueEnabled: true },
    targetModules: ['PLATFORM', 'ASSESS'],
    targetDatabaseTable: 'public.external_integrations + public.global_obligation_versions',
    honestStatusNote: 'Ingested drafts require Level 1 Global Admin approval before publishing to Global Knowledge Registry.',
  },
  {
    id: 'int-comms-smtp-slack-teams',
    category: 'COMMUNICATION_SERVICE',
    providerKey: 'transactional-comms-connector',
    displayName: 'Communication Services (Custom SMTP / Slack / Microsoft Teams)',
    tenantScope: 'GLOBAL_PLATFORM_LEVEL_1',
    authMethod: 'SERVER_VAULT_API_TOKEN',
    credentialVaultKeyPattern: 'vault://platform/comms/{providerKey}/smtp-or-webhook',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: false,
    validationSchemaRef: 'RedactedNotificationDispatchSchema',
    retryPolicy: { maxAttempts: 5, initialDelayMs: 1500, backoffMultiplier: 2, deadLetterQueueEnabled: true },
    targetModules: ['PLATFORM'],
    targetDatabaseTable: 'public.external_integrations + public.notifications',
    honestStatusNote: 'Custom production SMTP is required before production launch; outbound alerts always redact confidential data.',
  },
  {
    id: 'int-payments-stripe',
    category: 'PAYMENT_PROVIDER',
    providerKey: 'stripe-billing-connector',
    displayName: 'Payment & Subscription Provider (Stripe Webhooks)',
    tenantScope: 'GLOBAL_PLATFORM_LEVEL_1',
    authMethod: 'HMAC_SIGNED_WEBHOOK',
    credentialVaultKeyPattern: 'vault://platform/billing/stripe/webhook-signing-secret',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: false,
    validationSchemaRef: 'SubscriptionWebhookSchema',
    retryPolicy: { maxAttempts: 5, initialDelayMs: 2000, backoffMultiplier: 2, deadLetterQueueEnabled: true },
    targetModules: ['PLATFORM'],
    targetDatabaseTable: 'public.external_integrations + public.organizations',
    honestStatusNote: 'Stripe secret & webhook signing keys are not configured; commercial changes stay Level 1 admin-gated.',
  },
  {
    id: 'int-external-apis',
    category: 'EXTERNAL_API',
    providerKey: 'custom-enterprise-api',
    displayName: 'External Enterprise REST / Webhook APIs (Allowlisted HTTPS)',
    tenantScope: 'PER_ORGANIZATION',
    authMethod: 'HMAC_SIGNED_WEBHOOK',
    credentialVaultKeyPattern: 'vault://org/{organizationId}/webhooks/{providerKey}/hmac-secret',
    availabilityStatus: 'NOT_CONFIGURED_CONTRACT_ONLY',
    readOnlyByDefault: true,
    validationSchemaRef: 'SignedWebhookEnvelopeSchema',
    retryPolicy: { maxAttempts: 4, initialDelayMs: 2000, backoffMultiplier: 2, deadLetterQueueEnabled: true },
    targetModules: ['PLATFORM', 'ASSURANCE'],
    targetDatabaseTable: 'public.external_integrations + public.integration_sync_runs',
    honestStatusNote: 'Outbound URLs enforce HTTPS allowlist and block private/metadata IP ranges.',
  },
];

class ExternalIntegrationArchitectureService {
  listContracts(): ExternalIntegrationContract[] {
    return [...EXTERNAL_INTEGRATION_CONTRACTS];
  }

  validateCredentialBoundary(credentialReference: string): { valid: boolean; reason: string } {
    const trimmed = credentialReference.trim();
    if (!trimmed.startsWith('vault://')) {
      return {
        valid: false,
        reason: 'Raw credentials or plaintext secrets are forbidden; supply only a server-side vault:// reference.',
      };
    }
    return { valid: true, reason: 'Valid server-side vault credential reference.' };
  }
}

export const externalIntegrationArchitecture = new ExternalIntegrationArchitectureService();
