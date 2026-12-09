// ==============================================================================
// GRIMSKY READINESS — Centralized International & Domain Configuration Registry
// Founder & Lead Architect: Caroline Ikiriinya
//
// Eliminates hardcoded assumptions about countries, jurisdictions, currencies,
// time zones, industries, organization sizes, and regulatory applicability.
//
// Invariant: Regulatory framework applicability is NEVER inferred solely from a
// country name — organizations operating across multiple jurisdictions declare
// explicit operating jurisdictions, regulated activities, and contractual scopes.
// ==============================================================================

export interface JurisdictionConfig {
  id: string; // Stable ISO / supranational identifier
  code: string;
  name: string;
  scopeType: 'NATIONAL' | 'SUPRANATIONAL' | 'SUBNATIONAL' | 'SECTORAL_GLOBAL';
  primaryAuthorityIds: string[];
  defaultTimeZones: string[];
}

export interface RegulatoryAuthorityConfig {
  id: string;
  acronym: string;
  fullName: string;
  jurisdictionId: string;
  domain: string;
}

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  decimalPlaces: number;
}

export interface IndustryClassificationConfig {
  code: string; // Stable ISIC / NAICS-aligned code
  label: string;
  commonRegulatedActivities: string[];
}

export interface OrganizationSizeBand {
  code: 'MICRO' | 'SMALL' | 'MID_MARKET' | 'ENTERPRISE' | 'GLOBAL_ENTERPRISE';
  label: string;
  headcountRange: string;
}

export interface AssessmentPeriodTemplate {
  code: 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL' | 'CONTINUOUS_ROLLING' | 'CUSTOM_WINDOW';
  label: string;
  durationDays: number | null;
}

export const JURISDICTIONS_REGISTRY: readonly JurisdictionConfig[] = [
  {
    id: 'jur-eu-eea',
    code: 'EU-EEA',
    name: 'European Union & EEA',
    scopeType: 'SUPRANATIONAL',
    primaryAuthorityIds: ['auth-edpb'],
    defaultTimeZones: ['Europe/Brussels', 'Europe/Dublin', 'Europe/Frankfurt'],
  },
  {
    id: 'jur-us-fed',
    code: 'US-FED',
    name: 'United States (Federal)',
    scopeType: 'NATIONAL',
    primaryAuthorityIds: ['auth-hhs-ocr', 'auth-nist', 'auth-aicpa'],
    defaultTimeZones: ['America/New_York', 'America/Chicago', 'America/Los_Angeles'],
  },
  {
    id: 'jur-ke',
    code: 'KE',
    name: 'Republic of Kenya',
    scopeType: 'NATIONAL',
    primaryAuthorityIds: ['auth-odpc-ke'],
    defaultTimeZones: ['Africa/Nairobi'],
  },
  {
    id: 'jur-uk',
    code: 'GB',
    name: 'United Kingdom',
    scopeType: 'NATIONAL',
    primaryAuthorityIds: ['auth-ico-uk'],
    defaultTimeZones: ['Europe/London'],
  },
  {
    id: 'jur-global-voluntary',
    code: 'GLOBAL',
    name: 'International / Cross-Border Standards',
    scopeType: 'SECTORAL_GLOBAL',
    primaryAuthorityIds: ['auth-iso', 'auth-pci-ssc', 'auth-aicpa'],
    defaultTimeZones: ['UTC'],
  },
] as const;

export const REGULATORY_AUTHORITIES_REGISTRY: readonly RegulatoryAuthorityConfig[] = [
  {
    id: 'auth-aicpa',
    acronym: 'AICPA',
    fullName: 'American Institute of Certified Public Accountants',
    jurisdictionId: 'jur-global-voluntary',
    domain: 'Trust Services Criteria (SOC 2)',
  },
  {
    id: 'auth-iso',
    acronym: 'ISO/IEC',
    fullName: 'International Organization for Standardization',
    jurisdictionId: 'jur-global-voluntary',
    domain: 'Information Security & AI Management Systems',
  },
  {
    id: 'auth-edpb',
    acronym: 'EDPB',
    fullName: 'European Data Protection Board',
    jurisdictionId: 'jur-eu-eea',
    domain: 'Data Protection & Privacy (GDPR)',
  },
  {
    id: 'auth-hhs-ocr',
    acronym: 'HHS OCR',
    fullName: 'U.S. Department of Health & Human Services Office for Civil Rights',
    jurisdictionId: 'jur-us-fed',
    domain: 'Healthcare Privacy & Security (HIPAA)',
  },
  {
    id: 'auth-odpc-ke',
    acronym: 'ODPC',
    fullName: 'Office of the Data Protection Commissioner (Kenya)',
    jurisdictionId: 'jur-ke',
    domain: 'Kenya Data Protection Act (KDPA)',
  },
  {
    id: 'auth-ico-uk',
    acronym: 'ICO',
    fullName: "Information Commissioner's Office (UK)",
    jurisdictionId: 'jur-uk',
    domain: 'UK GDPR & Data Protection',
  },
  {
    id: 'auth-nist',
    acronym: 'NIST',
    fullName: 'National Institute of Standards and Technology',
    jurisdictionId: 'jur-us-fed',
    domain: 'Cybersecurity & AI Risk Frameworks',
  },
  {
    id: 'auth-pci-ssc',
    acronym: 'PCI SSC',
    fullName: 'Payment Card Industry Security Standards Council',
    jurisdictionId: 'jur-global-voluntary',
    domain: 'Payment Card Data Security (PCI DSS)',
  },
] as const;

export const SUPPORTED_CURRENCIES: readonly CurrencyConfig[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', decimalPlaces: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', decimalPlaces: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimalPlaces: 2 },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', decimalPlaces: 2 },
] as const;

export const SUPPORTED_LOCALES: readonly { code: string; label: string; dateFormatHint: string }[] = [
  { code: 'en-US', label: 'English (United States)', dateFormatHint: 'YYYY-MM-DD (ISO preferred)' },
  { code: 'en-GB', label: 'English (International / UK)', dateFormatHint: 'YYYY-MM-DD (ISO preferred)' },
  { code: 'en-KE', label: 'English (Kenya)', dateFormatHint: 'YYYY-MM-DD (ISO preferred)' },
] as const;

export const INDUSTRY_CLASSIFICATIONS: readonly IndustryClassificationConfig[] = [
  {
    code: 'IND_FINTECH',
    label: 'Financial Services & FinTech',
    commonRegulatedActivities: ['PAYMENT_PROCESSING', 'CROSS_BORDER_TRANSFERS', 'CUSTOMER_IDENTITY_VERIFICATION'],
  },
  {
    code: 'IND_HEALTHTECH',
    label: 'Healthcare & Life Sciences',
    commonRegulatedActivities: ['PROTECTED_HEALTH_DATA', 'CLINICAL_ANALYTICS', 'CROSS_BORDER_TRANSFERS'],
  },
  {
    code: 'IND_B2B_SAAS',
    label: 'Enterprise Cloud & B2B SaaS',
    commonRegulatedActivities: ['DATA_PROCESSING_FOR_ENTERPRISE', 'AI_AUTOMATED_DECISIONS', 'MULTI_TENANT_HOSTING'],
  },
  {
    code: 'IND_COMMERCE',
    label: 'Digital Commerce & Infrastructure',
    commonRegulatedActivities: ['PAYMENT_PROCESSING', 'CONSUMER_PERSONAL_DATA'],
  },
] as const;

export const ORGANIZATION_SIZE_BANDS: readonly OrganizationSizeBand[] = [
  { code: 'MICRO', label: 'Micro', headcountRange: '1–15' },
  { code: 'SMALL', label: 'Small', headcountRange: '16–100' },
  { code: 'MID_MARKET', label: 'Mid-Market', headcountRange: '101–500' },
  { code: 'ENTERPRISE', label: 'Enterprise', headcountRange: '501–5,000' },
  { code: 'GLOBAL_ENTERPRISE', label: 'Global Enterprise', headcountRange: '5,000+' },
] as const;

export const ASSESSMENT_PERIOD_TEMPLATES: readonly AssessmentPeriodTemplate[] = [
  { code: 'QUARTERLY', label: 'Quarterly Readiness Cycle', durationDays: 90 },
  { code: 'SEMI_ANNUAL', label: 'Semi-Annual Cycle', durationDays: 180 },
  { code: 'ANNUAL', label: 'Annual Certification Window', durationDays: 365 },
  { code: 'CONTINUOUS_ROLLING', label: 'Continuous Rolling Assurance', durationDays: null },
  { code: 'CUSTOM_WINDOW', label: 'Custom Engagement Window', durationDays: null },
] as const;

/**
 * Evaluates candidate regulatory frameworks strictly from explicit scope attributes
 * (operating jurisdictions + regulated activities + contractual commitments) — NEVER
 * from a single country string alone.
 */
export function evaluateCandidateFrameworksFromScope(scope: {
  operatingJurisdictionIds: string[];
  regulatedActivities: string[];
  contractualAssuranceRequired: boolean;
}): { frameworkCode: string; rationale: string; requiresHumanConfirmation: true }[] {
  const candidates: { frameworkCode: string; rationale: string; requiresHumanConfirmation: true }[] = [];

  if (scope.contractualAssuranceRequired) {
    candidates.push({
      frameworkCode: 'SOC2',
      rationale: 'Enterprise customer assurance commitment declared in organizational scope.',
      requiresHumanConfirmation: true,
    });
    candidates.push({
      frameworkCode: 'ISO27001',
      rationale: 'International ISMS standard candidate for multi-jurisdiction assurance.',
      requiresHumanConfirmation: true,
    });
  }

  if (
    scope.operatingJurisdictionIds.includes('jur-eu-eea') &&
    (scope.regulatedActivities.includes('CONSUMER_PERSONAL_DATA') ||
      scope.regulatedActivities.includes('DATA_PROCESSING_FOR_ENTERPRISE') ||
      scope.regulatedActivities.includes('CROSS_BORDER_TRANSFERS'))
  ) {
    candidates.push({
      frameworkCode: 'GDPR',
      rationale: 'Personal data processing declared alongside EU/EEA operating jurisdiction.',
      requiresHumanConfirmation: true,
    });
  }

  if (
    scope.operatingJurisdictionIds.includes('jur-us-fed') &&
    scope.regulatedActivities.includes('PROTECTED_HEALTH_DATA')
  ) {
    candidates.push({
      frameworkCode: 'HIPAA',
      rationale: 'Protected health information handling declared in US federal scope.',
      requiresHumanConfirmation: true,
    });
  }

  if (
    scope.operatingJurisdictionIds.includes('jur-ke') &&
    (scope.regulatedActivities.includes('CONSUMER_PERSONAL_DATA') ||
      scope.regulatedActivities.includes('DATA_PROCESSING_FOR_ENTERPRISE'))
  ) {
    candidates.push({
      frameworkCode: 'KDPA',
      rationale: 'Personal data processing declared alongside Kenya operating jurisdiction.',
      requiresHumanConfirmation: true,
    });
  }

  if (scope.regulatedActivities.includes('PAYMENT_PROCESSING')) {
    candidates.push({
      frameworkCode: 'PCIDSS',
      rationale: 'Cardholder / payment processing activity declared.',
      requiresHumanConfirmation: true,
    });
  }

  return candidates;
}

export function formatCurrencyAmount(
  amountMinorUnits: number | null,
  currencyCode: string = 'USD',
  locale: string = 'en-US'
): string {
  if (amountMinorUnits === null) return 'Custom Enterprise Agreement';
  const currency = SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode) || SUPPORTED_CURRENCIES[0];
  const major = amountMinorUnits / Math.pow(10, currency.decimalPlaces);
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency.code,
      maximumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${currency.symbol}${major.toFixed(0)}`;
  }
}
