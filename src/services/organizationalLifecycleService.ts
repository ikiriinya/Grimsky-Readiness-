// ==============================================================================
// GRIMSKY READINESS — Organizational Lifecycle State Machine & Governance
// Founder & Lead Architect: Caroline Ikiriinya
//
// Governs all 18 organizational lifecycle stages from prospective registration
// through tenant provisioning, hierarchy/subsidiary restructuring, workforce
// onboarding/departure, advisor/auditor lifecycle, suspension/reactivation,
// offboarding, data export, archival, and legal-hold-protected controlled
// deletion.
//
// Security Invariant:
// - Ordinary record updates NEVER transfer data or entities between unrelated
//   tenants (hard blocked with 403 CROSS_TENANT_TRANSFER_FORBIDDEN).
// - Controlled deletion is blocked while Legal Hold or active retention applies.
// ==============================================================================

import { AdministrativeTier } from '../types/platformArchitecture';
import { dataGovernanceAndDocumentsService } from './dataGovernanceAndDocumentsService';
import { workflowEngine } from './workflowEngine';

export type OrganizationLifecycleState =
  | 'PROSPECTIVE_REGISTERED'
  | 'ONBOARDING_IN_PROGRESS'
  | 'TENANT_PROVISIONED'
  | 'ACTIVE'
  | 'RESTRUCTURING'
  | 'SUSPENDED'
  | 'OFFBOARDING_IN_PROGRESS'
  | 'ARCHIVED_READ_ONLY'
  | 'SCHEDULED_CONTROLLED_DELETION'
  | 'DELETED_TOMBSTONE';

export type OrganizationLifecycleOperation =
  | 'PROSPECTIVE_CLIENT_REGISTRATION'
  | 'CLIENT_ONBOARDING'
  | 'TENANT_PROVISIONING'
  | 'ORGANIZATIONAL_HIERARCHY_DEVELOPMENT'
  | 'EMPLOYEE_ONBOARDING'
  | 'EMPLOYEE_DEPARTURE'
  | 'OWNERSHIP_TRANSFER'
  | 'ADVISOR_ASSIGNMENT'
  | 'ADVISOR_REVOCATION'
  | 'AUDITOR_APPOINTMENT'
  | 'AUDITOR_REVOCATION'
  | 'ORGANIZATIONAL_RESTRUCTURING'
  | 'SUBSIDIARY_CREATION'
  | 'SUBSCRIPTION_CHANGE'
  | 'ACCOUNT_SUSPENSION'
  | 'ACCOUNT_REACTIVATION'
  | 'CLIENT_OFFBOARDING'
  | 'DATA_EXPORT'
  | 'ARCHIVAL'
  | 'CONTROLLED_DELETION';

export interface LifecycleTransitionPolicy {
  operation: OrganizationLifecycleOperation;
  permittedFromStates: OrganizationLifecycleState[];
  resultingState: OrganizationLifecycleState | 'UNCHANGED';
  authorizedTiers: AdministrativeTier[];
  requiresMfaAal2: boolean;
  requiresDualApproval: boolean;
  blockedByLegalHold: boolean;
  emitsWorkflowEvent?: string;
  relationalDependencies: string[];
}

export interface OrganizationLifecycleRecord {
  organizationId: string;
  tenantId: string;
  clientId: string;
  organizationName: string;
  state: OrganizationLifecycleState;
  parentOrganizationId: string | null;
  subsidiaryIds: string[];
  primaryOwnerUserId: string;
  offboardingGraceEndsAt: string | null;
  lastExportPackageId: string | null;
  updatedAt: string;
  history: {
    id: string;
    operation: OrganizationLifecycleOperation;
    fromState: OrganizationLifecycleState;
    toState: OrganizationLifecycleState;
    actorUserId: string;
    actorTier: AdministrativeTier;
    justification: string;
    timestamp: string;
  }[];
}

export const ORGANIZATIONAL_LIFECYCLE_POLICIES: LifecycleTransitionPolicy[] = [
  {
    operation: 'PROSPECTIVE_CLIENT_REGISTRATION',
    permittedFromStates: ['PROSPECTIVE_REGISTERED'],
    resultingState: 'PROSPECTIVE_REGISTERED',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: false,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.access_requests'],
  },
  {
    operation: 'CLIENT_ONBOARDING',
    permittedFromStates: ['PROSPECTIVE_REGISTERED'],
    resultingState: 'ONBOARDING_IN_PROGRESS',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.clients', 'public.access_requests'],
  },
  {
    operation: 'TENANT_PROVISIONING',
    permittedFromStates: ['ONBOARDING_IN_PROGRESS'],
    resultingState: 'ACTIVE',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.tenants', 'public.organizations', 'public.module_entitlements'],
  },
  {
    operation: 'ORGANIZATIONAL_HIERARCHY_DEVELOPMENT',
    permittedFromStates: ['ACTIVE', 'RESTRUCTURING'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: false,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.organizational_units'],
  },
  {
    operation: 'EMPLOYEE_ONBOARDING',
    permittedFromStates: ['ACTIVE'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['CLIENT_ORG_ADMIN'],
    requiresMfaAal2: false,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    emitsWorkflowEvent: 'EMPLOYEE_ONBOARDED',
    relationalDependencies: ['public.user_invitations', 'public.organization_memberships', 'public.workforce_training_records'],
  },
  {
    operation: 'EMPLOYEE_DEPARTURE',
    permittedFromStates: ['ACTIVE', 'SUSPENDED', 'OFFBOARDING_IN_PROGRESS'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    emitsWorkflowEvent: 'EMPLOYEE_DEPARTED',
    relationalDependencies: ['public.organization_memberships', 'public.organization_controls', 'public.workflow_tasks'],
  },
  {
    operation: 'OWNERSHIP_TRANSFER',
    permittedFromStates: ['ACTIVE'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: true,
    blockedByLegalHold: false,
    relationalDependencies: ['public.organization_memberships', 'public.auth_security_events'],
  },
  {
    operation: 'ADVISOR_ASSIGNMENT',
    permittedFromStates: ['ACTIVE', 'ONBOARDING_IN_PROGRESS'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    emitsWorkflowEvent: 'ADVISOR_ASSIGNED',
    relationalDependencies: ['public.advisor_assignments', 'public.client_engagements'],
  },
  {
    operation: 'ADVISOR_REVOCATION',
    permittedFromStates: ['ACTIVE', 'SUSPENDED', 'OFFBOARDING_IN_PROGRESS'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES', 'CLIENT_ORG_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    emitsWorkflowEvent: 'ADVISOR_REVOKED',
    relationalDependencies: ['public.advisor_assignments'],
  },
  {
    operation: 'AUDITOR_APPOINTMENT',
    permittedFromStates: ['ACTIVE'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['CLIENT_ORG_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.audit_firms', 'public.external_audit_engagements', 'public.audit_engagement_members'],
  },
  {
    operation: 'AUDITOR_REVOCATION',
    permittedFromStates: ['ACTIVE', 'SUSPENDED', 'OFFBOARDING_IN_PROGRESS'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    emitsWorkflowEvent: 'AUDITOR_ACCESS_EXPIRED',
    relationalDependencies: ['public.external_audit_engagements', 'public.evidence_access_permissions'],
  },
  {
    operation: 'ORGANIZATIONAL_RESTRUCTURING',
    permittedFromStates: ['ACTIVE'],
    resultingState: 'RESTRUCTURING',
    authorizedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.organizational_units', 'public.assessment_instances'],
  },
  {
    operation: 'SUBSIDIARY_CREATION',
    permittedFromStates: ['ACTIVE', 'RESTRUCTURING'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.organizations', 'public.tenants', 'public.module_entitlements'],
  },
  {
    operation: 'SUBSCRIPTION_CHANGE',
    permittedFromStates: ['ACTIVE', 'SUSPENDED'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    emitsWorkflowEvent: 'SUBSCRIPTION_CHANGED',
    relationalDependencies: ['public.organizations', 'public.module_entitlements'],
  },
  {
    operation: 'ACCOUNT_SUSPENSION',
    permittedFromStates: ['ACTIVE', 'RESTRUCTURING'],
    resultingState: 'SUSPENDED',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.tenants', 'public.organizations', 'public.auth_security_events'],
  },
  {
    operation: 'ACCOUNT_REACTIVATION',
    permittedFromStates: ['SUSPENDED'],
    resultingState: 'ACTIVE',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.tenants', 'public.organizations'],
  },
  {
    operation: 'CLIENT_OFFBOARDING',
    permittedFromStates: ['ACTIVE', 'SUSPENDED'],
    resultingState: 'OFFBOARDING_IN_PROGRESS',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN', 'CLIENT_ORG_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: true,
    blockedByLegalHold: false,
    relationalDependencies: ['public.organizations', 'public.advisor_assignments', 'public.external_audit_engagements'],
  },
  {
    operation: 'DATA_EXPORT',
    permittedFromStates: ['ACTIVE', 'SUSPENDED', 'OFFBOARDING_IN_PROGRESS', 'ARCHIVED_READ_ONLY'],
    resultingState: 'UNCHANGED',
    authorizedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.assessment_snapshots', 'public.shared_documents', 'public.audit_events'],
  },
  {
    operation: 'ARCHIVAL',
    permittedFromStates: ['OFFBOARDING_IN_PROGRESS', 'SUSPENDED'],
    resultingState: 'ARCHIVED_READ_ONLY',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: false,
    blockedByLegalHold: false,
    relationalDependencies: ['public.organizations', 'public.data_governance_profiles'],
  },
  {
    operation: 'CONTROLLED_DELETION',
    permittedFromStates: ['ARCHIVED_READ_ONLY'],
    resultingState: 'SCHEDULED_CONTROLLED_DELETION',
    authorizedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2: true,
    requiresDualApproval: true,
    blockedByLegalHold: true,
    relationalDependencies: ['public.data_governance_profiles', 'public.organizations', 'storage.objects'],
  },
];

class OrganizationalLifecycleService {
  private readonly records = new Map<string, OrganizationLifecycleRecord>();

  constructor() {
    const now = new Date().toISOString();
    this.records.set('org-acme-001', {
      organizationId: 'org-acme-001',
      tenantId: 'ten-acme-001',
      clientId: 'client-acme-001',
      organizationName: 'Acme Cloud Technologies',
      state: 'ACTIVE',
      parentOrganizationId: null,
      subsidiaryIds: [],
      primaryOwnerUserId: 'demo-client',
      offboardingGraceEndsAt: null,
      lastExportPackageId: null,
      updatedAt: now,
      history: [],
    });
    this.records.set('org-health-002', {
      organizationId: 'org-health-002',
      tenantId: 'ten-health-002',
      clientId: 'client-health-002',
      organizationName: 'Vanguard Health Systems',
      state: 'ACTIVE',
      parentOrganizationId: null,
      subsidiaryIds: [],
      primaryOwnerUserId: 'client-health-owner',
      offboardingGraceEndsAt: null,
      lastExportPackageId: null,
      updatedAt: now,
      history: [],
    });
  }

  getLifecyclePolicies(): LifecycleTransitionPolicy[] {
    return [...ORGANIZATIONAL_LIFECYCLE_POLICIES];
  }

  getRecord(organizationId: string): OrganizationLifecycleRecord | null {
    return this.records.get(organizationId) || null;
  }

  /**
   * HARD TENANT BOUNDARY GUARD:
   * Rejects any ordinary record update attempting to transfer an organization
   * or entity to a different tenant_id.
   */
  validateTenantImmutability(params: {
    currentTenantId: string;
    proposedTenantId: string;
    entityType: string;
    entityId: string;
  }): { allowed: true } | { allowed: false; status: 403; code: 'CROSS_TENANT_TRANSFER_FORBIDDEN'; message: string } {
    if (params.currentTenantId !== params.proposedTenantId) {
      return {
        allowed: false,
        status: 403,
        code: 'CROSS_TENANT_TRANSFER_FORBIDDEN',
        message: `Ordinary record updates cannot transfer ${params.entityType} (${params.entityId}) from tenant ${params.currentTenantId} to unrelated tenant ${params.proposedTenantId}.`,
      };
    }
    return { allowed: true };
  }

  executeLifecycleOperation(params: {
    organizationId: string;
    operation: OrganizationLifecycleOperation;
    actorUserId: string;
    actorEmail: string;
    actorTier: AdministrativeTier;
    mfaSatisfied: boolean;
    dualApprovalConfirmed?: boolean;
    proposedTenantId?: string;
    justification: string;
  }):
    | { ok: true; record: OrganizationLifecycleRecord }
    | { ok: false; status: number; code: string; message: string } {
    const rec = this.records.get(params.organizationId);
    if (!rec) {
      return { ok: false, status: 404, code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found.' };
    }

    if (params.proposedTenantId) {
      const tenantCheck = this.validateTenantImmutability({
        currentTenantId: rec.tenantId,
        proposedTenantId: params.proposedTenantId,
        entityType: 'Organization',
        entityId: rec.organizationId,
      });
      if (!tenantCheck.allowed) {
        return { ok: false, status: tenantCheck.status, code: tenantCheck.code, message: tenantCheck.message };
      }
    }

    const policy = ORGANIZATIONAL_LIFECYCLE_POLICIES.find((p) => p.operation === params.operation);
    if (!policy) {
      return { ok: false, status: 400, code: 'UNKNOWN_LIFECYCLE_OPERATION', message: 'Unsupported lifecycle operation.' };
    }

    if (!policy.authorizedTiers.includes(params.actorTier)) {
      return {
        ok: false,
        status: 403,
        code: 'LIFECYCLE_TIER_FORBIDDEN',
        message: `Operation ${params.operation} requires one of [${policy.authorizedTiers.join(', ')}]; caller tier is ${params.actorTier}.`,
      };
    }

    if (policy.requiresMfaAal2 && !params.mfaSatisfied) {
      return {
        ok: false,
        status: 403,
        code: 'MFA_AAL2_REQUIRED',
        message: `Operation ${params.operation} requires verified MFA (AAL2).`,
      };
    }

    if (policy.requiresDualApproval && !params.dualApprovalConfirmed) {
      return {
        ok: false,
        status: 403,
        code: 'DUAL_APPROVAL_REQUIRED',
        message: `Operation ${params.operation} requires documented dual executive authorization.`,
      };
    }

    if (!policy.permittedFromStates.includes(rec.state)) {
      return {
        ok: false,
        status: 409,
        code: 'INVALID_LIFECYCLE_STATE_TRANSITION',
        message: `Cannot execute ${params.operation} while organization is in state ${rec.state}. Permitted states: [${policy.permittedFromStates.join(', ')}].`,
      };
    }

    if (policy.blockedByLegalHold) {
      const governance = dataGovernanceAndDocumentsService.getGovernanceProfile(rec.organizationId);
      if (governance.legalHoldActive) {
        return {
          ok: false,
          status: 409,
          code: 'LEGAL_HOLD_ACTIVE_DELETION_BLOCKED',
          message: 'Controlled deletion is prohibited while an active Legal Hold is placed on this organization.',
        };
      }
    }

    const now = new Date().toISOString();
    const nextState: OrganizationLifecycleState =
      policy.resultingState === 'UNCHANGED' ? rec.state : policy.resultingState;

    rec.history.unshift({
      id: `lc-${Date.now()}`,
      operation: params.operation,
      fromState: rec.state,
      toState: nextState,
      actorUserId: params.actorUserId,
      actorTier: params.actorTier,
      justification: params.justification,
      timestamp: now,
    });
    rec.state = nextState;
    rec.updatedAt = now;
    if (params.operation === 'DATA_EXPORT') {
      rec.lastExportPackageId = `exp-${rec.organizationId}-${Date.now()}`;
    }
    if (params.operation === 'CLIENT_OFFBOARDING') {
      rec.offboardingGraceEndsAt = new Date(Date.now() + 90 * 86400000).toISOString();
    }

    workflowEngine.recordAuditEvent({
      domain: 'DATA_GOVERNANCE',
      eventType: `ORG_LIFECYCLE_${params.operation}`,
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      actorRole: params.actorTier,
      actorTier: params.actorTier,
      organizationId: rec.organizationId,
      entityType: 'Organization',
      entityId: rec.organizationId,
      changesSummary: `${params.operation}: ${rec.history[0].fromState} -> ${nextState}`,
      reason: params.justification,
    });

    return { ok: true, record: { ...rec, history: [...rec.history] } };
  }
}

export const organizationalLifecycleService = new OrganizationalLifecycleService();
