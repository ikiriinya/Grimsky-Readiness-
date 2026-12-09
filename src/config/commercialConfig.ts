// ==============================================================================
// GRIMSKY READINESS — Centralized Commercial Configuration & Entitlement Catalog
// Founder & Lead Architect: Caroline Ikiriinya
//
// Single source of truth for product modules, subscription plans, entitlements,
// seat/storage limits, advisory packages, and payment provider adapter contracts.
//
// Architectural Invariants:
// - Commercial authorization is strictly decoupled from Readiness Engine scoring.
// - Commercial mutations require Grimsky Global Administration (never self-edited
//   by ordinary client admins on live database records).
// - Plan pricing uses minor currency units + currency codes (never hardcoded
//   formatted strings duplicated inside React components).
// ==============================================================================

import { ProductModuleId } from '../types/gre';

export type SubscriptionPlanCode = 'STARTER' | 'GROWTH_TIER' | 'ENTERPRISE_ANNUAL';
export type BillingCycleCode = 'ANNUAL' | 'MONTHLY' | 'CUSTOM_CONTRACT';
export type SubscriptionLifecycleStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'SUSPENDED_READ_ONLY'
  | 'CANCELED_ARCHIVED';

export interface CommercialPlanDefinition {
  code: SubscriptionPlanCode;
  displayName: string;
  tierSummary: string;
  badge?: string;
  recommended?: boolean;
  /** Minor currency units (cents); null indicates negotiated enterprise contract */
  annualAmountMinor: number | null;
  monthlyAmountMinor: number | null;
  defaultCurrency: 'USD' | 'EUR' | 'GBP' | 'KES';
  includedModules: ProductModuleId[];
  limits: {
    maxFrameworks: number | null; // null = unlimited
    maxSeats: number | null;
    storageQuotaMb: number | null;
    maxActiveAuditorGrants: number | null;
    automatedTelemetryChecks: number | null;
  };
  includedAdvisoryPackage: 'SELF_GUIDED' | 'QUARTERLY_CALIBRATION' | 'DEDICATED_ADVISOR_CONCIERGE';
  capabilitiesSummary: string[];
}

export interface CommercialSubscriptionRecord {
  organizationId: string;
  tenantId: string;
  planCode: SubscriptionPlanCode;
  billingCycle: BillingCycleCode;
  currencyCode: string;
  status: SubscriptionLifecycleStatus;
  entitledModules: ProductModuleId[];
  trialEndsAt?: string | null;
  contractStartDate: string;
  contractRenewalDate: string;
  enterpriseAgreementRef?: string | null;
  advisoryPackageCode: 'SELF_GUIDED' | 'QUARTERLY_CALIBRATION' | 'DEDICATED_ADVISOR_CONCIERGE';
  seatLimit: number | null;
  storageQuotaMb: number | null;
  managedBy: 'GRIMSKY_GLOBAL_ADMIN';
}

/**
 * Payment Provider Adapter interface (prepared for future Stripe/billing webhook
 * integration without introducing unnecessary payment infrastructure now).
 */
export interface PaymentProviderAdapter {
  readonly providerName: 'NONE_CONFIGURED' | 'STRIPE_ADAPTER' | 'ENTERPRISE_INVOICING';
  createCustomerReference(input: { organizationId: string; legalName: string; billingEmail: string }): Promise<{
    externalCustomerId: string | null;
    status: 'NOT_CONFIGURED' | 'CREATED';
  }>;
  verifySubscriptionStatus(externalSubscriptionId: string): Promise<{
    status: SubscriptionLifecycleStatus;
    verified: boolean;
  }>;
}

export const COMMERCIAL_PLAN_CATALOG: readonly CommercialPlanDefinition[] = [
  {
    code: 'STARTER',
    displayName: 'Starter Readiness',
    tierSummary: 'Foundational readiness assessment and evidence workspace for single-framework preparation.',
    badge: 'Foundational',
    annualAmountMinor: 59000,
    monthlyAmountMinor: 6900,
    defaultCurrency: 'USD',
    includedModules: ['ASSESS', 'ASSURANCE'],
    limits: {
      maxFrameworks: 1,
      maxSeats: 5,
      storageQuotaMb: 10240,
      maxActiveAuditorGrants: 1,
      automatedTelemetryChecks: 10,
    },
    includedAdvisoryPackage: 'SELF_GUIDED',
    capabilitiesSummary: [
      'Grimsky Assess & Grimsky Assurance modules',
      '1 active compliance framework in scope',
      '10 GB private Supabase Storage evidence vault',
      'Up to 5 organizational seats & 1 active auditor grant',
      'Up to 10 automated telemetry checks',
    ],
  },
  {
    code: 'GROWTH_TIER',
    displayName: 'Growth Multi-Framework',
    tierSummary: 'Integrated multi-framework readiness, risk register, governance policies, and auditor collaboration.',
    badge: 'Standard Multi-Framework',
    recommended: true,
    annualAmountMinor: 149000,
    monthlyAmountMinor: 16900,
    defaultCurrency: 'USD',
    includedModules: ['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE'],
    limits: {
      maxFrameworks: 3,
      maxSeats: 20,
      storageQuotaMb: 51200,
      maxActiveAuditorGrants: 5,
      automatedTelemetryChecks: 50,
    },
    includedAdvisoryPackage: 'QUARTERLY_CALIBRATION',
    capabilitiesSummary: [
      'Grimsky Assess, Risk, Govern & Assurance modules',
      'Up to 3 cross-mapped compliance frameworks',
      '50 GB private evidence vault with SHA-256 verification',
      'Up to 20 seats with RBAC & mandatory privileged MFA',
      'Quarterly Grimsky Advisor methodology calibration',
    ],
  },
  {
    code: 'ENTERPRISE_ANNUAL',
    displayName: 'Enterprise Audit-Ready',
    tierSummary: 'Full five-module GRC platform with multi-jurisdiction knowledge, Trust Center, and dedicated advisory.',
    badge: 'Enterprise',
    annualAmountMinor: 389000,
    monthlyAmountMinor: 42000,
    defaultCurrency: 'USD',
    includedModules: ['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST'],
    limits: {
      maxFrameworks: null,
      maxSeats: null,
      storageQuotaMb: null,
      maxActiveAuditorGrants: null,
      automatedTelemetryChecks: null,
    },
    includedAdvisoryPackage: 'DEDICATED_ADVISOR_CONCIERGE',
    capabilitiesSummary: [
      'All 5 modules (Assess, Risk, Govern, Assurance, Trust)',
      'Multi-jurisdiction framework library & crosswalks',
      'Dedicated private evidence storage allocation & legal holds',
      'Unlimited organizational seats & engagement-scoped auditor grants',
      'Formal Grimsky Advisory engagement oversight',
    ],
  },
] as const;

export function getCommercialPlanByCode(code: string): CommercialPlanDefinition {
  return (
    COMMERCIAL_PLAN_CATALOG.find((p) => p.code === code) || COMMERCIAL_PLAN_CATALOG[2]
  );
}

/**
 * Resolves effective module entitlements from subscription plan + explicit
 * module_entitlements overrides (commercial authorization remains decoupled
 * from Readiness Engine scoring logic).
 */
export function resolveCommercialModuleEntitlements(params: {
  planCode: string;
  subscriptionStatus: SubscriptionLifecycleStatus;
  explicitModuleEntitlements?: ProductModuleId[];
}): {
  entitledModules: ProductModuleId[];
  readOnlyRestricted: boolean;
  restrictionReason?: string;
} {
  if (params.subscriptionStatus === 'SUSPENDED_READ_ONLY' || params.subscriptionStatus === 'CANCELED_ARCHIVED') {
    const base =
      params.explicitModuleEntitlements && params.explicitModuleEntitlements.length > 0
        ? params.explicitModuleEntitlements
        : getCommercialPlanByCode(params.planCode).includedModules;
    return {
      entitledModules: base,
      readOnlyRestricted: true,
      restrictionReason:
        'Commercial status restricts operational mutations; historical client records are preserved in read-only mode (never auto-deleted).',
    };
  }

  if (params.explicitModuleEntitlements && params.explicitModuleEntitlements.length > 0) {
    return {
      entitledModules: params.explicitModuleEntitlements,
      readOnlyRestricted: false,
    };
  }

  return {
    entitledModules: getCommercialPlanByCode(params.planCode).includedModules,
    readOnlyRestricted: false,
  };
}

export const defaultUnconfiguredPaymentAdapter: PaymentProviderAdapter = {
  providerName: 'NONE_CONFIGURED',
  async createCustomerReference() {
    return { externalCustomerId: null, status: 'NOT_CONFIGURED' };
  },
  async verifySubscriptionStatus() {
    return { status: 'ACTIVE', verified: false };
  },
};
