// ==============================================================================
// GRIMSKY READINESS — Central Workflow Engine, Unified Notifications & Audit Log
// Founder & Lead Architect: Caroline Ikiriinya
//
// Operates alongside the central Grimsky Readiness Engine (GRE) to coordinate:
// - Persistent, idempotent event processing (never duplicates remediation tasks
//   when the same event or idempotencyKey is replayed)
// - Automated Business Rules evaluation (16 platform rules)
// - Unified Notifications (in-app + email adapter interface; strictly redacted
//   so confidential organizational data never leaks via notification summaries)
// - Append-only Platform Audit & Activity Logging (zero secrets/passwords)
//
// Adapter Note: Uses an explicitly labeled DEVELOPMENT_IN_MEMORY_ADAPTER until
// Supabase persistent workflow/notification migrations are executed.
// ==============================================================================

import {
  AdministrativeTier,
  PlatformAuditDomain,
  PlatformAuditEventRecord,
  UnifiedNotificationRecord,
  WorkflowEvent,
  WorkflowProcessingResult,
  WorkflowRemediationTask,
} from '../types/platformArchitecture';
import { getRulesForEvent } from './businessRulesRegistry';

const SECRET_FIELD_PATTERN = /(password|token|secret|apikey|authorization|private_key)/i;

function sanitizeAuditText(input: string): string {
  if (!input) return '';
  return input.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]').slice(0, 500);
}

class GrimskyWorkflowEngineService {
  private readonly processedIdempotencyResults = new Map<string, WorkflowProcessingResult>();
  private readonly eventLog: WorkflowEvent[] = [];
  private readonly tasks: WorkflowRemediationTask[] = [];
  private readonly notifications: UnifiedNotificationRecord[] = [
    {
      id: 'ntf-seed-001',
      organizationId: 'org-acme-001',
      recipientRole: 'OWNER',
      priority: 'HIGH',
      title: 'Independent Evidence Verification Pending',
      safeSummary: 'One uploaded evidence artifact is awaiting independent review in Grimsky Assurance.',
      sourceEntityType: 'ApprovalRecord',
      sourceEntityId: 'appr-seed-001',
      sourceModule: 'ASSURANCE',
      channelInApp: true,
      channelEmailQueued: false,
      readStatus: 'UNREAD',
      deliveryStatus: 'DELIVERED_IN_APP',
      escalationStatus: 'NONE',
      createdAt: new Date(Date.now() - 3600000).toISOString(),
    },
  ];
  private readonly auditEvents: PlatformAuditEventRecord[] = [];

  /**
   * Processes a platform workflow event idempotently.
   * Replaying the same `idempotencyKey` returns the prior result with
   * `deduplicated: true` and creates ZERO duplicate remediation tasks.
   */
  processEvent(
    event: WorkflowEvent,
    actorTier: AdministrativeTier = 'CLIENT_ORG_ADMIN'
  ): WorkflowProcessingResult {
    const existing = this.processedIdempotencyResults.get(event.idempotencyKey);
    if (existing) {
      return {
        ...existing,
        deduplicated: true,
      };
    }

    this.eventLog.unshift(event);
    const matchedRules = getRulesForEvent(event.eventType);
    const tasksCreated: WorkflowRemediationTask[] = [];
    const notificationsCreated: UnifiedNotificationRecord[] = [];
    let reassessmentTriggered = false;

    for (const rule of matchedRules) {
      const dueDate = new Date(Date.now() + rule.slaDays * 86400000).toISOString().slice(0, 10);

      // Create deterministic, idempotency-keyed remediation task
      const task: WorkflowRemediationTask = {
        id: `wft-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        idempotencyKey: `${event.idempotencyKey}:${rule.ruleId}`,
        organizationId: event.organizationId,
        sourceEventId: event.eventId,
        triggeredByRuleId: rule.ruleId,
        title: `${rule.name} (${event.sourceEntityType} ${event.sourceEntityId})`,
        description: rule.requiredActions.join(' · '),
        assignedRole: rule.responsibleRole,
        priority: rule.priority,
        dueDate,
        status: 'OPEN',
        affectedEntityType: event.sourceEntityType,
        affectedEntityId: event.sourceEntityId,
        createdAt: new Date().toISOString(),
      };
      this.tasks.unshift(task);
      tasksCreated.push(task);

      // Generate safe, redacted notifications referencing the authoritative entity ID
      for (const recipientRole of rule.notificationRecipients) {
        const notification: UnifiedNotificationRecord = {
          id: `ntf-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          organizationId: event.organizationId,
          recipientRole,
          priority: rule.priority,
          title: rule.name,
          safeSummary: `Action required under ${rule.ruleId} for ${event.sourceEntityType} (${event.sourceEntityId}). Open Grimsky Readiness to review details securely.`,
          sourceEntityType: event.sourceEntityType,
          sourceEntityId: event.sourceEntityId,
          sourceModule:
            event.sourceModule === 'PLATFORM' ||
            event.sourceModule === 'IAM' ||
            event.sourceModule === 'COMMERCIAL'
              ? 'SETTINGS'
              : event.sourceModule,
          channelInApp: true,
          channelEmailQueued: rule.priority === 'CRITICAL' || rule.priority === 'HIGH',
          readStatus: 'UNREAD',
          deliveryStatus: 'DELIVERED_IN_APP',
          escalationStatus: rule.priority === 'CRITICAL' ? 'PENDING_ESCALATION' : 'NONE',
          createdAt: new Date().toISOString(),
        };
        this.notifications.unshift(notification);
        notificationsCreated.push(notification);
      }

      if (
        event.eventType === 'CRITICAL_CONTROL_FAILED' ||
        event.eventType === 'CONTROL_IMPLEMENTATION_CHANGED' ||
        event.eventType === 'EVIDENCE_EXPIRED' ||
        event.eventType === 'READINESS_GATE_FAILED' ||
        event.eventType === 'REGULATORY_AMENDMENT_PUBLISHED'
      ) {
        reassessmentTriggered = true;
      }
    }

    this.recordAuditEvent({
      domain: this.mapEventTypeToAuditDomain(event.eventType),
      eventType: event.eventType,
      actorUserId: event.actorUserId,
      actorEmail: event.actorEmail,
      actorRole: event.actorRole,
      actorTier,
      organizationId: event.organizationId,
      entityType: event.sourceEntityType,
      entityId: event.sourceEntityId,
      changesSummary: `Workflow event processed (${matchedRules.map((r) => r.ruleId).join(', ') || 'NO_RULE'}); tasks created: ${tasksCreated.length}.`,
      reason: `Event ${event.eventId} (idempotencyKey=${event.idempotencyKey})`,
    });

    const result: WorkflowProcessingResult = {
      eventId: event.eventId,
      idempotencyKey: event.idempotencyKey,
      deduplicated: false,
      matchedRuleIds: matchedRules.map((r) => r.ruleId),
      tasksCreated,
      notificationsCreated,
      reassessmentTriggered,
      processedAt: new Date().toISOString(),
      adapterMode: 'DEVELOPMENT_IN_MEMORY_ADAPTER',
    };

    this.processedIdempotencyResults.set(event.idempotencyKey, result);
    return result;
  }

  recordAuditEvent(input: Omit<PlatformAuditEventRecord, 'id' | 'timestamp'>): PlatformAuditEventRecord {
    const safeSummary = SECRET_FIELD_PATTERN.test(input.changesSummary)
      ? '[REDACTED SENSITIVE FIELD REFERENCE]'
      : sanitizeAuditText(input.changesSummary);

    const record: PlatformAuditEventRecord = Object.freeze({
      ...input,
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      changesSummary: safeSummary,
      reason: input.reason ? sanitizeAuditText(input.reason) : null,
      timestamp: new Date().toISOString(),
    });
    this.auditEvents.unshift(record);
    if (this.auditEvents.length > 500) {
      this.auditEvents.length = 500;
    }
    return record;
  }

  listTasksForOrg(organizationId: string): WorkflowRemediationTask[] {
    return this.tasks.filter((t) => t.organizationId === organizationId);
  }

  listNotificationsForOrg(params: {
    organizationId: string;
    recipientRole?: string;
    isGlobalAdmin?: boolean;
  }): UnifiedNotificationRecord[] {
    return this.notifications.filter((n) => {
      if (n.organizationId !== params.organizationId) return false;
      if (params.isGlobalAdmin) return true;
      if (!params.recipientRole) return true;
      return n.recipientRole === params.recipientRole || params.recipientRole === 'OWNER' || params.recipientRole === 'ADMIN';
    });
  }

  markNotificationRead(notificationId: string, organizationId: string): UnifiedNotificationRecord | null {
    const target = this.notifications.find(
      (n) => n.id === notificationId && n.organizationId === organizationId
    );
    if (!target) return null;
    target.readStatus = 'READ';
    return { ...target };
  }

  listAuditEvents(params: { organizationId: string | null; isGlobalAdmin: boolean }): PlatformAuditEventRecord[] {
    if (params.isGlobalAdmin && params.organizationId === null) {
      return [...this.auditEvents];
    }
    return this.auditEvents.filter(
      (e) => e.organizationId === params.organizationId || (params.isGlobalAdmin && e.organizationId === null)
    );
  }

  listRecentEvents(organizationId: string): WorkflowEvent[] {
    return this.eventLog.filter((e) => e.organizationId === organizationId).slice(0, 50);
  }

  private mapEventTypeToAuditDomain(eventType: WorkflowEvent['eventType']): PlatformAuditDomain {
    switch (eventType) {
      case 'REGULATORY_AMENDMENT_PUBLISHED':
        return 'REGULATORY_OBLIGATIONS';
      case 'CONTROL_IMPLEMENTATION_CHANGED':
      case 'CRITICAL_CONTROL_FAILED':
        return 'CONTROL_MAPPINGS';
      case 'EVIDENCE_EXPIRED':
      case 'EVIDENCE_REJECTED':
        return 'EVIDENCE';
      case 'POLICY_APPROVED':
      case 'POLICY_AMENDED':
        return 'POLICIES';
      case 'RISK_ESCALATED':
      case 'RISK_ACCEPTED':
        return 'RISKS';
      case 'ADVISOR_ASSIGNED':
      case 'ADVISOR_REVOKED':
        return 'ADVISOR_ASSIGNMENTS';
      case 'SUBSCRIPTION_CHANGED':
        return 'COMMERCIAL_ENTITLEMENTS';
      case 'TRUST_DISCLOSURE_INVALIDATED':
        return 'EXTERNAL_DISCLOSURES';
      case 'ASSESSMENT_APPROVED':
      case 'READINESS_GATE_FAILED':
        return 'READINESS_CALCULATIONS';
      default:
        return 'USER_ACCESS';
    }
  }
}

export const workflowEngine = new GrimskyWorkflowEngineService();
