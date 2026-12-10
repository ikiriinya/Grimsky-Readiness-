// ==============================================================================
// GRIMSKY READINESS — Controlled Record Lifecycle & Transition Registry
// Founder & Lead Architect: Caroline Ikiriinya
//
// Enforces controlled status transitions across all 15 compliance, assurance,
// governance, identity, and commercial record types. Arbitrary status jumps
// that bypass required review, approval, or auditor independence are rejected.
// ==============================================================================

export type LifecycleEntityType =
  | 'REGULATORY_FRAMEWORK_OR_OBLIGATION'
  | 'ORGANIZATIONAL_CONTROL'
  | 'POLICY'
  | 'RISK'
  | 'EVIDENCE'
  | 'ASSESSMENT_OBSERVATION'
  | 'ASSESSMENT'
  | 'READINESS_EVALUATION'
  | 'AUDIT_ENGAGEMENT'
  | 'AUDIT_FINDING'
  | 'REMEDIATION_ACTION'
  | 'TRUST_DISCLOSURE'
  | 'INVITATION'
  | 'MEMBERSHIP'
  | 'SUBSCRIPTION';

export interface RecordTransitionRule {
  from: string;
  to: string;
  requiredPermission: string;
  requiresApproval: boolean;
  requiresSeparationOfDuties: boolean;
  resultingWorkflowEvent?: string;
  guardNote: string;
}

export interface RecordLifecycleDefinition {
  entityType: LifecycleEntityType;
  states: string[];
  terminalStates: string[];
  transitions: RecordTransitionRule[];
}

export const RECORD_LIFECYCLE_DEFINITIONS: Record<LifecycleEntityType, RecordLifecycleDefinition> = {
  REGULATORY_FRAMEWORK_OR_OBLIGATION: {
    entityType: 'REGULATORY_FRAMEWORK_OR_OBLIGATION',
    states: ['DRAFT', 'IN_REVIEW', 'ACTIVE', 'AMENDED_SUPERSEDED', 'RETIRED'],
    terminalStates: ['RETIRED'],
    transitions: [
      { from: 'DRAFT', to: 'IN_REVIEW', requiredPermission: 'platform.admin', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Global Knowledge author submits version.' },
      { from: 'IN_REVIEW', to: 'ACTIVE', requiredPermission: 'platform.admin', requiresApproval: true, requiresSeparationOfDuties: true, resultingWorkflowEvent: 'REGULATORY_AMENDMENT_PUBLISHED', guardNote: 'Independent Level 1 approval activates version without overwriting historical snapshots.' },
      { from: 'ACTIVE', to: 'AMENDED_SUPERSEDED', requiredPermission: 'platform.admin', requiresApproval: true, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'REGULATORY_AMENDMENT_PUBLISHED', guardNote: 'Superseded only when newer semantic version becomes ACTIVE.' },
      { from: 'AMENDED_SUPERSEDED', to: 'RETIRED', requiredPermission: 'platform.admin', requiresApproval: true, requiresSeparationOfDuties: false, guardNote: 'Retained for historical reproducibility; never hard-deleted.' },
    ],
  },
  ORGANIZATIONAL_CONTROL: {
    entityType: 'ORGANIZATIONAL_CONTROL',
    states: ['NOT_ASSESSED', 'PLANNED', 'IN_PROGRESS', 'IMPLEMENTED_SELF_REPORTED', 'ADVISOR_VALIDATED', 'EFFECTIVE', 'FAILING', 'EXCLUDED_APPROVED'],
    terminalStates: [],
    transitions: [
      { from: 'NOT_ASSESSED', to: 'PLANNED', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Assigns owner and target implementation date.' },
      { from: 'PLANNED', to: 'IN_PROGRESS', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Implementation underway.' },
      { from: 'IN_PROGRESS', to: 'IMPLEMENTED_SELF_REPORTED', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'CONTROL_IMPLEMENTATION_CHANGED', guardNote: 'Client self-report never auto-marks control as EFFECTIVE.' },
      { from: 'IMPLEMENTED_SELF_REPORTED', to: 'ADVISOR_VALIDATED', requiredPermission: 'assessment.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Requires Grimsky Advisor review with verified evidence.' },
      { from: 'ADVISOR_VALIDATED', to: 'EFFECTIVE', requiredPermission: 'evidence.verify', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Requires positive operational testing over observation period.' },
      { from: 'EFFECTIVE', to: 'FAILING', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'CRITICAL_CONTROL_FAILED', guardNote: 'Triggered by failed test or telemetry drift.' },
      { from: 'FAILING', to: 'IN_PROGRESS', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Remediation reopened.' },
      { from: 'NOT_ASSESSED', to: 'EXCLUDED_APPROVED', requiredPermission: 'assessment.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'N/A exclusion requires documented justification and independent approval.' },
    ],
  },
  POLICY: {
    entityType: 'POLICY',
    states: ['DRAFT', 'UNDER_REVIEW', 'APPROVED', 'EFFECTIVE', 'AMENDMENT_REQUIRED', 'SUPERSEDED', 'ARCHIVED'],
    terminalStates: ['ARCHIVED'],
    transitions: [
      { from: 'DRAFT', to: 'UNDER_REVIEW', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Submitted for executive/compliance review.' },
      { from: 'UNDER_REVIEW', to: 'APPROVED', requiredPermission: 'policies.approve', requiresApproval: true, requiresSeparationOfDuties: true, resultingWorkflowEvent: 'POLICY_APPROVED', guardNote: 'Author cannot self-approve policy.' },
      { from: 'APPROVED', to: 'EFFECTIVE', requiredPermission: 'policies.approve', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'POLICY_APPROVED', guardNote: 'Triggers workforce attestation distribution.' },
      { from: 'EFFECTIVE', to: 'AMENDMENT_REQUIRED', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'POLICY_AMENDED', guardNote: 'Regulatory or annual review amendment initiated.' },
      { from: 'EFFECTIVE', to: 'SUPERSEDED', requiredPermission: 'policies.approve', requiresApproval: true, requiresSeparationOfDuties: false, guardNote: 'Replaced by newly approved version.' },
      { from: 'SUPERSEDED', to: 'ARCHIVED', requiredPermission: 'policies.approve', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Preserved under retention policy.' },
    ],
  },
  RISK: {
    entityType: 'RISK',
    states: ['IDENTIFIED', 'ASSESSED', 'TREATMENT_PLANNED', 'MITIGATING', 'ACCEPTED_APPROVED', 'MITIGATED_VERIFIED', 'ESCALATED', 'CLOSED'],
    terminalStates: ['CLOSED'],
    transitions: [
      { from: 'IDENTIFIED', to: 'ASSESSED', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Inherent likelihood and impact scored.' },
      { from: 'ASSESSED', to: 'TREATMENT_PLANNED', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Mitigation controls and owner assigned.' },
      { from: 'ASSESSED', to: 'ESCALATED', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'RISK_ESCALATED', guardNote: 'High/Critical risk escalated to governance oversight.' },
      { from: 'ASSESSED', to: 'ACCEPTED_APPROVED', requiredPermission: 'policies.approve', requiresApproval: true, requiresSeparationOfDuties: true, resultingWorkflowEvent: 'RISK_ACCEPTED', guardNote: 'Executive acceptance with mandatory expiry; never overrides binding statutory obligations.' },
      { from: 'TREATMENT_PLANNED', to: 'MITIGATING', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Remediation actions active.' },
      { from: 'MITIGATING', to: 'MITIGATED_VERIFIED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Residual risk verified below tolerance.' },
      { from: 'MITIGATED_VERIFIED', to: 'CLOSED', requiredPermission: 'policies.approve', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Risk closed with evidence reference.' },
    ],
  },
  EVIDENCE: {
    entityType: 'EVIDENCE',
    states: ['UPLOADED_UNVERIFIED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED', 'ARCHIVED'],
    terminalStates: ['ARCHIVED'],
    transitions: [
      { from: 'UPLOADED_UNVERIFIED', to: 'UNDER_REVIEW', requiredPermission: 'evidence.verify', requiresApproval: false, requiresSeparationOfDuties: true, guardNote: 'Upload NEVER auto-verifies evidence.' },
      { from: 'UNDER_REVIEW', to: 'VERIFIED', requiredPermission: 'evidence.verify', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Independent reviewer confirms relevance, completeness & provenance.' },
      { from: 'UNDER_REVIEW', to: 'REJECTED', requiredPermission: 'evidence.verify', requiresApproval: true, requiresSeparationOfDuties: true, resultingWorkflowEvent: 'EVIDENCE_REJECTED', guardNote: 'Opens remediation task for replacement artifact.' },
      { from: 'VERIFIED', to: 'EXPIRED', requiredPermission: 'evidence.read', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'EVIDENCE_EXPIRED', guardNote: 'Automated freshness expiry triggers re-collection.' },
      { from: 'EXPIRED', to: 'ARCHIVED', requiredPermission: 'evidence.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Retained immutably for historical assessments.' },
    ],
  },
  ASSESSMENT_OBSERVATION: {
    entityType: 'ASSESSMENT_OBSERVATION',
    states: ['NOT_ASSESSED', 'SELF_ASSESSED', 'ADVISOR_REVIEWED', 'VERIFIED', 'NOT_APPLICABLE_APPROVED'],
    terminalStates: [],
    transitions: [
      { from: 'NOT_ASSESSED', to: 'SELF_ASSESSED', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Client indicator score recorded with evidence links.' },
      { from: 'SELF_ASSESSED', to: 'ADVISOR_REVIEWED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Grimsky Advisor validates rubric alignment.' },
      { from: 'ADVISOR_REVIEWED', to: 'VERIFIED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Verified observation ready for snapshot locking.' },
      { from: 'NOT_ASSESSED', to: 'NOT_APPLICABLE_APPROVED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Requires approved ApplicabilityExclusion rationale.' },
    ],
  },
  ASSESSMENT: {
    entityType: 'ASSESSMENT',
    states: ['DRAFT_SCOPING', 'ACTIVE', 'SUBMITTED_FOR_VALIDATION', 'ADVISOR_VALIDATED', 'APPROVED_LOCKED', 'SUPERSEDED', 'ARCHIVED'],
    terminalStates: ['ARCHIVED'],
    transitions: [
      { from: 'DRAFT_SCOPING', to: 'ACTIVE', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Scope, framework versions, and period confirmed.' },
      { from: 'ACTIVE', to: 'SUBMITTED_FOR_VALIDATION', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Client completes self-assessment.' },
      { from: 'SUBMITTED_FOR_VALIDATION', to: 'ADVISOR_VALIDATED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Independent Grimsky Advisor validation.' },
      { from: 'ADVISOR_VALIDATED', to: 'APPROVED_LOCKED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: true, resultingWorkflowEvent: 'ASSESSMENT_APPROVED', guardNote: 'Creates immutable historical snapshot; cannot be silently overwritten.' },
      { from: 'APPROVED_LOCKED', to: 'SUPERSEDED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: false, guardNote: 'New subsequent period assessment approved.' },
      { from: 'SUPERSEDED', to: 'ARCHIVED', requiredPermission: 'organization.update', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Preserved for historical trend comparison.' },
    ],
  },
  READINESS_EVALUATION: {
    entityType: 'READINESS_EVALUATION',
    states: ['CALCULATED_DRAFT', 'GATES_BLOCKED', 'VALIDATED', 'SNAPSHOT_LOCKED'],
    terminalStates: ['SNAPSHOT_LOCKED'],
    transitions: [
      { from: 'CALCULATED_DRAFT', to: 'GATES_BLOCKED', requiredPermission: 'controls.read', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'READINESS_GATE_FAILED', guardNote: 'Non-compensatory readiness gate failed.' },
      { from: 'CALCULATED_DRAFT', to: 'VALIDATED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'All mandatory gates passed and reviewed.' },
      { from: 'VALIDATED', to: 'SNAPSHOT_LOCKED', requiredPermission: 'assessments.validate', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Frozen with methodology version and deterministic hash.' },
    ],
  },
  AUDIT_ENGAGEMENT: {
    entityType: 'AUDIT_ENGAGEMENT',
    states: ['DRAFT_SCOPING', 'PENDING_AUTHORIZATION', 'ACTIVE', 'FIELDWORK_COMPLETE', 'REPORT_ISSUED', 'EXPIRED', 'REVOKED'],
    terminalStates: ['EXPIRED', 'REVOKED'],
    transitions: [
      { from: 'DRAFT_SCOPING', to: 'PENDING_AUTHORIZATION', requiredPermission: 'external_audit.initiate', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Client Admin defines scope and selects verified audit firm.' },
      { from: 'PENDING_AUTHORIZATION', to: 'ACTIVE', requiredPermission: 'external_audit.initiate', requiresApproval: true, requiresSeparationOfDuties: false, guardNote: 'Activates time-limited Auditor Portal access; GRAM score delta = 0.' },
      { from: 'ACTIVE', to: 'FIELDWORK_COMPLETE', requiredPermission: 'external_audit.initiate', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Fieldwork window concluded.' },
      { from: 'FIELDWORK_COMPLETE', to: 'REPORT_ISSUED', requiredPermission: 'auditor.portal.access', requiresApproval: true, requiresSeparationOfDuties: false, guardNote: 'Only designated external Lead Auditor issues independent report.' },
      { from: 'ACTIVE', to: 'REVOKED', requiredPermission: 'external_audit.initiate', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'AUDITOR_ACCESS_EXPIRED', guardNote: 'Immediate termination of external auditor access.' },
      { from: 'ACTIVE', to: 'EXPIRED', requiredPermission: 'external_audit.initiate', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'AUDITOR_ACCESS_EXPIRED', guardNote: 'Automatic expiry at engagement expirationDate.' },
    ],
  },
  AUDIT_FINDING: {
    entityType: 'AUDIT_FINDING',
    states: ['OPEN', 'MANAGEMENT_RESPONSE_SUBMITTED', 'REMEDIATION_UNDER_AUDITOR_REVIEW', 'VERIFIED_RESOLVED', 'UNRESOLVED_CARRIED_TO_REPORT'],
    terminalStates: ['VERIFIED_RESOLVED', 'UNRESOLVED_CARRIED_TO_REPORT'],
    transitions: [
      { from: 'OPEN', to: 'MANAGEMENT_RESPONSE_SUBMITTED', requiredPermission: 'external_audit.respond', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Client submits separate Management Response without editing original finding text.' },
      { from: 'MANAGEMENT_RESPONSE_SUBMITTED', to: 'REMEDIATION_UNDER_AUDITOR_REVIEW', requiredPermission: 'auditor.portal.access', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'External auditor initiates independent re-testing.' },
      { from: 'REMEDIATION_UNDER_AUDITOR_REVIEW', to: 'VERIFIED_RESOLVED', requiredPermission: 'auditor.portal.access', requiresApproval: true, requiresSeparationOfDuties: false, guardNote: 'ONLY external engagement auditor may close finding; appends revision history.' },
      { from: 'REMEDIATION_UNDER_AUDITOR_REVIEW', to: 'UNRESOLVED_CARRIED_TO_REPORT', requiredPermission: 'auditor.portal.access', requiresApproval: true, requiresSeparationOfDuties: false, guardNote: 'Carried into independent external report.' },
    ],
  },
  REMEDIATION_ACTION: {
    entityType: 'REMEDIATION_ACTION',
    states: ['OPEN', 'IN_PROGRESS', 'EVIDENCE_SUBMITTED', 'VERIFIED_CLOSED', 'OVERDUE_ESCALATED'],
    terminalStates: ['VERIFIED_CLOSED'],
    transitions: [
      { from: 'OPEN', to: 'IN_PROGRESS', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Owner accepts remediation task.' },
      { from: 'IN_PROGRESS', to: 'EVIDENCE_SUBMITTED', requiredPermission: 'evidence.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Remediation evidence attached.' },
      { from: 'EVIDENCE_SUBMITTED', to: 'VERIFIED_CLOSED', requiredPermission: 'evidence.verify', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Independent verification required before closure.' },
      { from: 'IN_PROGRESS', to: 'OVERDUE_ESCALATED', requiredPermission: 'controls.read', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'SLA threshold breached.' },
    ],
  },
  TRUST_DISCLOSURE: {
    entityType: 'TRUST_DISCLOSURE',
    states: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED_PUBLISHED', 'INVALIDATED_REVIEW_REQUIRED', 'UNPUBLISHED'],
    terminalStates: ['UNPUBLISHED'],
    transitions: [
      { from: 'DRAFT', to: 'PENDING_APPROVAL', requiredPermission: 'controls.write', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Prepared from approved readiness or report records.' },
      { from: 'PENDING_APPROVAL', to: 'APPROVED_PUBLISHED', requiredPermission: 'policies.approve', requiresApproval: true, requiresSeparationOfDuties: true, guardNote: 'Requires executive approval; never exposes confidential workpapers or raw evidence.' },
      { from: 'APPROVED_PUBLISHED', to: 'INVALIDATED_REVIEW_REQUIRED', requiredPermission: 'controls.read', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'TRUST_DISCLOSURE_INVALIDATED', guardNote: 'Triggered when underlying control/certification expires or fails.' },
      { from: 'INVALIDATED_REVIEW_REQUIRED', to: 'UNPUBLISHED', requiredPermission: 'policies.approve', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Removed from Public Trust Center.' },
    ],
  },
  INVITATION: {
    entityType: 'INVITATION',
    states: ['PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED'],
    terminalStates: ['ACCEPTED', 'EXPIRED', 'REVOKED'],
    transitions: [
      { from: 'PENDING', to: 'ACCEPTED', requiredPermission: 'auth.verified_email_match', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Requires authenticated email match; transactional acceptance prevents reuse.' },
      { from: 'PENDING', to: 'REVOKED', requiredPermission: 'invitation.manage', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Admin revokes pending invite.' },
      { from: 'PENDING', to: 'EXPIRED', requiredPermission: 'invitation.manage', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Automatic expiry after TTL.' },
    ],
  },
  MEMBERSHIP: {
    entityType: 'MEMBERSHIP',
    states: ['INVITED', 'ACTIVE', 'SUSPENDED', 'REVOKED'],
    terminalStates: ['REVOKED'],
    transitions: [
      { from: 'INVITED', to: 'ACTIVE', requiredPermission: 'membership.manage', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Activated via invitation acceptance; self-escalation blocked.' },
      { from: 'ACTIVE', to: 'SUSPENDED', requiredPermission: 'membership.manage', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Immediately halts workspace access.' },
      { from: 'SUSPENDED', to: 'ACTIVE', requiredPermission: 'membership.manage', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Reinstated by authorized Org Admin.' },
      { from: 'ACTIVE', to: 'REVOKED', requiredPermission: 'membership.manage', requiresApproval: false, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'EMPLOYEE_DEPARTED', guardNote: 'Revocation triggers ownership reassignment workflow.' },
    ],
  },
  SUBSCRIPTION: {
    entityType: 'SUBSCRIPTION',
    states: ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED_READ_ONLY_PRESERVATION'],
    terminalStates: ['CANCELLED_READ_ONLY_PRESERVATION'],
    transitions: [
      { from: 'TRIAL', to: 'ACTIVE', requiredPermission: 'platform.commercial.manage', requiresApproval: true, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'SUBSCRIPTION_CHANGED', guardNote: 'Level 1 Global Admin commercial authority only.' },
      { from: 'ACTIVE', to: 'PAST_DUE', requiredPermission: 'platform.commercial.manage', requiresApproval: false, requiresSeparationOfDuties: false, guardNote: 'Payment grace window active.' },
      { from: 'PAST_DUE', to: 'SUSPENDED', requiredPermission: 'platform.commercial.manage', requiresApproval: true, requiresSeparationOfDuties: false, guardNote: 'Halts operational writes while preserving audit data.' },
      { from: 'ACTIVE', to: 'CANCELLED_READ_ONLY_PRESERVATION', requiredPermission: 'platform.commercial.manage', requiresApproval: true, requiresSeparationOfDuties: false, resultingWorkflowEvent: 'SUBSCRIPTION_CHANGED', guardNote: 'Never auto-deletes organizational audit or evidence records.' },
    ],
  },
};

export function validateRecordLifecycleTransition(params: {
  entityType: LifecycleEntityType;
  fromStatus: string;
  toStatus: string;
  callerPermissions: string[];
  approvalSatisfied: boolean;
  sameActorAsSubmitter?: boolean;
}):
  | { allowed: true; rule: RecordTransitionRule }
  | { allowed: false; status: number; code: string; message: string } {
  const def = RECORD_LIFECYCLE_DEFINITIONS[params.entityType];
  const rule = def.transitions.find((t) => t.from === params.fromStatus && t.to === params.toStatus);
  if (!rule) {
    return {
      allowed: false,
      status: 409,
      code: 'ARBITRARY_STATUS_TRANSITION_BLOCKED',
      message: `Transition ${params.entityType}: ${params.fromStatus} -> ${params.toStatus} is not permitted. Records cannot skip required review or lifecycle stages.`,
    };
  }

  const hasPerm =
    params.callerPermissions.includes('platform.admin') ||
    params.callerPermissions.includes(rule.requiredPermission);

  if (!hasPerm) {
    return {
      allowed: false,
      status: 403,
      code: 'TRANSITION_PERMISSION_DENIED',
      message: `Transition ${params.entityType} (${params.fromStatus} -> ${params.toStatus}) requires permission '${rule.requiredPermission}'.`,
    };
  }

  if (rule.requiresApproval && !params.approvalSatisfied) {
    return {
      allowed: false,
      status: 403,
      code: 'REQUIRED_APPROVAL_MISSING',
      message: `Transition ${params.entityType} (${params.fromStatus} -> ${params.toStatus}) requires formal approval before completion.`,
    };
  }

  if (rule.requiresSeparationOfDuties && params.sameActorAsSubmitter) {
    return {
      allowed: false,
      status: 403,
      code: 'SEPARATION_OF_DUTIES_VIOLATION',
      message: `Submitter cannot self-approve transition ${params.entityType} (${params.fromStatus} -> ${params.toStatus}).`,
    };
  }

  return { allowed: true, rule };
}
