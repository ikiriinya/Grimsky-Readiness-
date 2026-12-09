// ==============================================================================
// GRIMSKY READINESS — Grimsky Assurance: External Audit Coordination &
// 10-Step Engagement Onboarding (Client-Facing Coordination View)
// Founder & Lead Architect: Caroline Ikiriinya
//
// Connects client-facing Grimsky Assurance directly to the independent Grimsky
// Auditor Portal without duplicating compliance documents or compromising
// auditor independence.
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  Key,
  ShieldCheck,
  Copy,
  Check,
  AlertTriangle,
  Plus,
  Eye,
  Trash2,
  RefreshCw,
  Building2,
  FileCheck2,
  MessageSquare,
  Ban,
  CheckCircle2,
} from 'lucide-react';
import { AuditShareToken } from '../types/schema';
import {
  AuditEngagementType,
  AuditFirm,
  ExternalAuditEngagement,
  IndependentAuditFinding,
  ManagementResponseRecord,
} from '../types/externalAssurance';
import { useAuthSession } from '../context/AuthSessionContext';

interface AuditorPortalViewProps {
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
}

const TEN_STEP_ONBOARDING_STAGES = [
  '1. Client Admin initiates engagement',
  '2. Select verified external audit firm',
  '3. Define scope, framework version & period',
  '4. Obtain formal client executive authorization',
  '5. Invite designated external auditors',
  '6. Auditors authenticate via Supabase Auth + MFA',
  '7. Platform validates firm membership & engagement auth',
  '8. Auditors enter independent Grimsky Auditor Portal',
  '9. Record-level Assurance evidence access granted',
  '10. Access expires or is revoked per engagement terms',
];

export const AuditorPortalView: React.FC<AuditorPortalViewProps> = ({
  onAttemptRestrictedAction,
}) => {
  const { perspective, backendRole, currentOrg, fetchApi } = useAuthSession();

  const [activeTab, setActiveTab] = useState<'ENGAGEMENTS' | 'RESPONSES' | 'LEGACY_TOKENS'>(
    'ENGAGEMENTS'
  );

  // External Assurance Engagement state
  const [firms, setFirms] = useState<AuditFirm[]>([]);
  const [engagements, setEngagements] = useState<ExternalAuditEngagement[]>([]);
  const [selectedEngId, setSelectedEngId] = useState<string>('');
  const [findings, setFindings] = useState<IndependentAuditFinding[]>([]);
  const [responses, setResponses] = useState<ManagementResponseRecord[]>([]);
  const [engLoading, setEngLoading] = useState(true);
  const [showInitiateModal, setShowInitiateModal] = useState(false);

  // 10-Step Onboarding Form state
  const [selectedFirmId, setSelectedFirmId] = useState('firm-deloitte-001');
  const [engTitle, setEngTitle] = useState('FY2026 Independent SOC 2 Type II Examination');
  const [engType, setEngType] = useState<AuditEngagementType>('SOC2_TYPE_II');
  const [engFramework, setEngFramework] = useState('SOC2');
  const [engFrameworkVer, setEngFrameworkVer] = useState('2017-PoF-2022');
  const [engLeadEmail, setEngLeadEmail] = useState('lead.assessor@deloitte-example.invalid');
  const [engLeadName, setEngLeadName] = useState('Elena Rostova, CPA, CISA');
  const [engExpiresDays, setEngExpiresDays] = useState(90);

  // Client Management Response Form state
  const [respFindingId, setRespFindingId] = useState('');
  const [respText, setRespText] = useState('');
  const [respCap, setRespCap] = useState('');
  const [respTargetDate, setRespTargetDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );

  // Legacy share tokens state
  const [tokens, setTokens] = useState<AuditShareToken[]>([]);
  const [tokensLoading, setTokensLoading] = useState(true);
  const [showCreateTokenModal, setShowCreateTokenModal] = useState(false);
  const [activeAuditorSimulatorToken, setActiveAuditorSimulatorToken] =
    useState<AuditShareToken | null>(null);
  const [simulatedAuditorData, setSimulatedAuditorData] = useState<any | null>(null);
  const [simulatorLoading, setSimulatorLoading] = useState(false);
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [tokenName, setTokenName] = useState('Deloitte SOC 2 Type II Annual Audit 2026');
  const [auditorFirm, setAuditorFirm] = useState('Deloitte & Touche Assurance LLP');
  const [auditorEmail, setAuditorEmail] = useState('engagement-lead@deloitte-example.invalid');
  const [selectedFws, setSelectedFws] = useState<string[]>(['SOC2', 'ISO27001']);
  const [watermark, setWatermark] = useState(true);

  const loadExternalAssuranceData = useCallback(async () => {
    setEngLoading(true);
    try {
      const [firmsRes, engRes] = await Promise.all([
        fetchApi('/api/v1/external-assurance/firms'),
        fetchApi('/api/v1/external-assurance/engagements'),
      ]);
      const [firmsJson, engJson] = await Promise.all([
        firmsRes.json().catch(() => ({})),
        engRes.json().catch(() => ({})),
      ]);

      if (firmsRes.ok && firmsJson.success) {
        const list: AuditFirm[] = firmsJson.firms || [];
        setFirms(list);
        if (list.length > 0 && !selectedFirmId) setSelectedFirmId(list[0].id);
      }
      if (engRes.ok && engJson.success) {
        const orgEngs: ExternalAuditEngagement[] = (engJson.engagements || []).filter(
          (e: ExternalAuditEngagement) => e.organizationId === currentOrg.id
        );
        setEngagements(orgEngs);
        setSelectedEngId((prev) =>
          prev && orgEngs.some((e) => e.id === prev) ? prev : orgEngs[0]?.id || ''
        );
      }
    } catch {
      // Non-fatal during switch
    } finally {
      setEngLoading(false);
    }
  }, [fetchApi, currentOrg.id, selectedFirmId]);

  const loadFindingsForEngagement = useCallback(
    async (engagementId: string) => {
      if (!engagementId) {
        setFindings([]);
        setResponses([]);
        return;
      }
      try {
        const res = await fetchApi(`/api/v1/external-assurance/engagements/${engagementId}/findings`);
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.success) {
          const fList: IndependentAuditFinding[] = json.findings || [];
          setFindings(fList);
          setResponses(json.managementResponses || []);
          if (!respFindingId && fList.length > 0) setRespFindingId(fList[0].id);
        }
      } catch {
        // Ignore transient cancellation
      }
    },
    [fetchApi, respFindingId]
  );

  const loadTokensFromApi = useCallback(async () => {
    setTokensLoading(true);
    try {
      const res = await fetchApi('/api/v1/auditor-tokens');
      const data = await res.json();
      if (data.success && data.tokens) {
        setTokens(data.tokens);
      }
    } catch {
      // Non-fatal
    } finally {
      setTokensLoading(false);
    }
  }, [fetchApi]);

  useEffect(() => {
    void loadExternalAssuranceData();
    void loadTokensFromApi();
  }, [currentOrg.id, perspective, loadExternalAssuranceData, loadTokensFromApi]);

  useEffect(() => {
    if (selectedEngId) {
      void loadFindingsForEngagement(selectedEngId);
    }
  }, [selectedEngId, loadFindingsForEngagement]);

  const handleInitiateEngagement = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const res = await fetchApi('/api/v1/external-assurance/engagements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: currentOrg.id,
        organizationName: currentOrg.name,
        auditFirmId: selectedFirmId,
        title: engTitle,
        engagementType: engType,
        frameworkCode: engFramework,
        frameworkVersion: engFrameworkVer,
        assessmentPeriodStart: '2026-01-01',
        assessmentPeriodEnd: '2026-12-31',
        includedOrganizationalUnits: ['Core Engineering', 'Security & Identity'],
        includedSystemsAndEnvironments: ['Production Cloud Platform', 'Identity Provider'],
        authorizedControlIds: ['ctrl-iam-1', 'ctrl-iam-2', 'ctrl-enc-1', 'ctrl-chg-1'],
        expiresInDays: Number(engExpiresDays),
        leadAuditorEmail: engLeadEmail,
        leadAuditorName: engLeadName,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      setErrorMessage(json.error || 'Failed to initiate external audit engagement.');
      return;
    }
    setShowInitiateModal(false);
    setSuccessMessage(
      `External audit engagement ${json.engagement?.engagementCode || ''} authorized (GRAM Readiness auto-delta: ${json.readinessScoreDelta ?? 0}).`
    );
    void loadExternalAssuranceData();
  };

  const handleRevokeEngagement = async (eng: ExternalAuditEngagement) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const res = await fetchApi(`/api/v1/external-assurance/engagements/${eng.id}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason: 'Client Organization Administrator revoked external auditor access window.',
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      setErrorMessage(json.error || 'Unable to revoke engagement.');
      return;
    }
    setSuccessMessage(
      `Engagement ${eng.engagementCode} revoked immediately. Assigned external auditors can no longer access client records.`
    );
    void loadExternalAssuranceData();
  };

  const handleSubmitManagementResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!respFindingId) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    const res = await fetchApi(
      `/api/v1/external-assurance/findings/${respFindingId}/management-response`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          responseText: respText,
          correctiveActionPlan: respCap,
          targetRemediationDate: respTargetDate,
        }),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      setErrorMessage(json.error || 'Unable to submit client management response.');
      return;
    }
    setRespText('');
    setRespCap('');
    setSuccessMessage(
      'Management response and corrective action plan recorded alongside the immutable independent audit finding.'
    );
    if (selectedEngId) void loadFindingsForEngagement(selectedEngId);
  };

  // Legacy share token handlers
  const handleOpenCreateToken = () => {
    if (perspective === 'STAFF' || perspective === 'AUDITOR') {
      onAttemptRestrictedAction(
        'Generate / Issue Auditor Share Token (/api/v1/auditor-share/{token})',
        'OWNER',
        "CREATE POLICY \"tokens_insert_owner_only\" ON public.audit_share_tokens FOR INSERT WITH CHECK (has_org_role(organization_id, ARRAY['OWNER']))"
      );
      return;
    }
    setShowCreateTokenModal(true);
  };

  const handleRevokeToken = async (token: AuditShareToken) => {
    if (perspective === 'STAFF' || perspective === 'AUDITOR') {
      onAttemptRestrictedAction(
        `Revoke Auditor Token (${token.name})`,
        'OWNER',
        "CREATE POLICY \"tokens_update_owner_only\" ON public.audit_share_tokens FOR UPDATE USING (has_org_role(organization_id, ARRAY['OWNER']))"
      );
      return;
    }
    try {
      const res = await fetchApi(`/api/v1/auditor-share/${token.id}/revoke`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        onAttemptRestrictedAction(
          `Revoke Auditor Token (${token.name})`,
          'OWNER',
          data.policyTriggered || 'tokens_update_owner_only'
        );
      } else {
        setTokens(tokens.map((t) => (t.id === token.id ? { ...t, isRevoked: true } : t)));
      }
    } catch (err: any) {
      setErrorMessage(`Error revoking token: ${err.message}`);
    }
  };

  const handleCreateTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetchApi('/api/v1/auditor-share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: currentOrg.id,
          name: tokenName,
          auditorFirm,
          auditorEmail,
          expiresInDays: 90,
          allowedFrameworkCodes: selectedFws,
          watermarkDownloads: watermark,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        onAttemptRestrictedAction(
          'Issue Auditor Share Token',
          'OWNER',
          data.policyTriggered || 'tokens_insert_owner_only'
        );
      } else {
        setTokens([data.token, ...tokens]);
        setShowCreateTokenModal(false);
      }
    } catch (err: any) {
      setErrorMessage(`Failed to create auditor token: ${err.message}`);
    }
  };

  const handleSimulateAuditorSession = async (tok: AuditShareToken) => {
    setActiveAuditorSimulatorToken(tok);
    setSimulatorLoading(true);
    try {
      const res = await fetch(`/api/v1/auditor-share/${tok.tokenSecretDisplay}`);
      const data = await res.json();
      setSimulatedAuditorData(data);
    } finally {
      setSimulatorLoading(false);
    }
  };

  const copyShareLink = (token: AuditShareToken) => {
    const url = `https://${currentOrg.customDomain || 'compliance.grimsky.com'}/api/v1/auditor-share/${token.tokenSecretDisplay}`;
    navigator.clipboard?.writeText(url);
    setCopiedTokenId(token.id);
    setTimeout(() => setCopiedTokenId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2 py-0.5 rounded bg-blue-50 text-[#00205b] border border-blue-200 font-semibold">
                Grimsky Assurance · External Audit Coordination
              </span>
              <span className="text-slate-500">
                10-Step Engagement Onboarding &amp; Independence Boundary
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              External Audit Engagements &amp; Assurance Handoff
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Initiate formal external audit engagements with Level 1–verified audit firms, grant
              record-level access to Grimsky Assurance evidence, and submit client management
              responses to independent auditor findings. External auditors operate inside the
              separate <strong>Grimsky Auditor Portal</strong> with isolated confidential workpapers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => setShowInitiateModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Initiate External Audit Engagement
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'ENGAGEMENTS' as const, label: `Authorized Engagements (${engagements.length})` },
              { id: 'RESPONSES' as const, label: `Management Responses (${findings.length})` },
              { id: 'LEGACY_TOKENS' as const, label: `Watermarked Share Tokens (${tokens.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === t.id
                    ? 'bg-[#00205b] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            Active Role: <strong className="text-slate-800">{perspective}</strong> ({backendRole})
          </span>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="underline font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="underline font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: 10-STEP EXTERNAL AUDIT ENGAGEMENTS */}
      {activeTab === 'ENGAGEMENTS' && (
        <div className="space-y-5">
          {/* 10-Step Workflow Strip */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#00205b]">
                10-Step Engagement-Based External Auditor Onboarding Workflow
              </h2>
              <span className="font-mono text-[10px] text-emerald-700 font-semibold">
                GRAM Auto-Score Delta: 0.0%
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[11px]">
              {TEN_STEP_ONBOARDING_STAGES.map((stage) => (
                <div
                  key={stage}
                  className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 leading-snug"
                >
                  {stage}
                </div>
              ))}
            </div>
          </div>

          {/* Active Engagements List */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#00205b]" />
                External Audit Engagements for {currentOrg.name}
              </h2>
              <button
                onClick={() => void loadExternalAssuranceData()}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-[#00205b] font-mono"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${engLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {engagements.length === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  No external audit engagements initiated for {currentOrg.name}. Click &ldquo;Initiate
                  External Audit Engagement&rdquo; to select a verified audit firm and define scope.
                </div>
              ) : (
                engagements.map((eng) => (
                  <div
                    key={eng.id}
                    className={`p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                      eng.status === 'REVOKED' ? 'bg-slate-50 opacity-70' : ''
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#00205b]">
                          {eng.engagementCode}
                        </span>
                        <span className="font-bold text-sm text-slate-900">{eng.title}</span>
                        <span
                          className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded ${
                            eng.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : eng.status === 'REVOKED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {eng.status}
                        </span>
                      </div>
                      <div className="text-slate-700">
                        Audit Firm: <strong>{eng.auditFirmName}</strong> · Framework:{' '}
                        <span className="font-mono font-semibold">
                          {eng.frameworkCode} ({eng.frameworkVersion})
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Period: {eng.assessmentPeriod} · Expires: {eng.expirationDate.slice(0, 10)}{' '}
                        · Scoped Controls:{' '}
                        {eng.approvedOrganizationalScope.authorizedControlIds.length} · Audit Team:{' '}
                        {eng.authorizedAuditTeam.length}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          setSelectedEngId(eng.id);
                          setActiveTab('RESPONSES');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#00205b] font-semibold"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Findings &amp; Responses
                      </button>
                      {eng.status !== 'REVOKED' && (
                        <button
                          onClick={() => void handleRevokeEngagement(eng)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Revoke Access
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CLIENT MANAGEMENT RESPONSES TO INDEPENDENT FINDINGS */}
      {activeTab === 'RESPONSES' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900 flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#00205b]" />
              Independent External Findings (Read-Only for Client)
            </div>
            <div className="divide-y divide-slate-100">
              {findings.length === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  No independent external auditor findings recorded for this engagement.
                </div>
              ) : (
                findings.map((f) => (
                  <div key={f.id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {f.findingCode} · {f.title}
                      </span>
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                        {f.severity}
                      </span>
                    </div>
                    <p className="text-slate-700 bg-slate-50 p-2.5 rounded border border-slate-200">
                      {f.originalFindingText}
                    </p>
                    <div className="font-mono text-[10px] text-slate-500">
                      Status: {f.status} · Authored by {f.authoredByName} (Cannot be edited by
                      client or Grimsky advisor)
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSubmitManagementResponse(e)}
            className="bg-white rounded-xl border border-slate-200 p-5 space-y-3.5 self-start"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Submit Client Management Response &amp; Corrective Action Plan
            </h3>
            <p className="text-slate-600">
              Client responses are appended cleanly alongside the external auditor&apos;s finding
              without altering the immutable original finding record.
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Target Finding</label>
              <select
                value={respFindingId}
                onChange={(e) => setRespFindingId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
              >
                {findings.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.findingCode} · {f.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Management Response</label>
              <textarea
                rows={3}
                required
                value={respText}
                onChange={(e) => setRespText(e.target.value)}
                placeholder="Management acknowledges the finding and has initiated corrective engineering controls."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Corrective Action Plan
              </label>
              <textarea
                rows={3}
                required
                value={respCap}
                onChange={(e) => setRespCap(e.target.value)}
                placeholder="Automate quarterly privileged-access certification tickets and archive signed reviews."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Target Remediation Date
              </label>
              <input
                type="date"
                required
                value={respTargetDate}
                onChange={(e) => setRespTargetDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
              />
            </div>
            <button
              type="submit"
              disabled={findings.length === 0}
              className="w-full py-2.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold disabled:opacity-50"
            >
              Submit Management Response
            </button>

            {responses.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="font-semibold text-slate-900">
                  Recorded Responses ({responses.length})
                </div>
                {responses.map((r) => (
                  <div key={r.id} className="p-2.5 rounded bg-slate-50 border border-slate-200">
                    <div className="font-semibold text-slate-800">{r.responseText}</div>
                    <div className="text-[10px] font-mono text-slate-500 mt-1">
                      Submitted by {r.submittedByName} · Target {r.targetRemediationDate}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 3: LEGACY WATERMARKED SHARE TOKENS */}
      {activeTab === 'LEGACY_TOKENS' && (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 px-6 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Key className="w-4 h-4 text-[#00205b]" />
              Watermarked Read-Only Share Tokens ({tokens.length})
            </h2>
            <button
              onClick={handleOpenCreateToken}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Generate Share Token
            </button>
          </div>

          {tokensLoading ? (
            <div className="p-8 text-center text-slate-500 text-xs">Loading tokens...</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {tokens.map((tok) => (
                <div
                  key={tok.id}
                  className={`p-4 px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    tok.isRevoked ? 'opacity-60 bg-slate-50' : ''
                  }`}
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{tok.name}</span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                          tok.isRevoked
                            ? 'bg-red-100 text-red-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {tok.isRevoked ? 'REVOKED' : 'ACTIVE'}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      {tok.auditorFirm} ({tok.auditorEmail})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => copyShareLink(tok)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      {copiedTokenId === tok.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Copy Link
                    </button>
                    <button
                      onClick={() => void handleSimulateAuditorSession(tok)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-[#00205b] text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Inspect
                    </button>
                    {!tok.isRevoked && (
                      <button
                        onClick={() => void handleRevokeToken(tok)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                        title="Revoke Token"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Initiate External Audit Engagement Modal */}
      {showInitiateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden">
            <div className="bg-[#00205b] text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-teal-300" />
                <h3 className="font-bold text-sm">
                  Initiate External Audit Engagement (10-Step Workflow)
                </h3>
              </div>
              <button
                onClick={() => setShowInitiateModal(false)}
                className="text-blue-200 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => void handleInitiateEngagement(e)} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Verified External Audit Firm (Level 1 Registered)
                </label>
                <select
                  value={selectedFirmId}
                  onChange={(e) => setSelectedFirmId(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {firms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.legalName} ({f.firmCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Engagement Title</label>
                <input
                  type="text"
                  required
                  value={engTitle}
                  onChange={(e) => setEngTitle(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Engagement Type</label>
                  <select
                    value={engType}
                    onChange={(e) => setEngType(e.target.value as AuditEngagementType)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="SOC2_TYPE_II">SOC 2 Type II</option>
                    <option value="SOC2_TYPE_I">SOC 2 Type I</option>
                    <option value="ISO27001_CERTIFICATION">ISO 27001 Certification</option>
                    <option value="HIPAA_INDEPENDENT_ASSESSMENT">HIPAA Independent Assessment</option>
                    <option value="KDPA_COMPLIANCE_AUDIT">KDPA Compliance Audit</option>
                    <option value="PCI_DSS_ROC">PCI-DSS ROC</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Access Window (Days)
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    required
                    value={engExpiresDays}
                    onChange={(e) => setEngExpiresDays(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Framework Code</label>
                  <input
                    type="text"
                    required
                    value={engFramework}
                    onChange={(e) => setEngFramework(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Framework Version
                  </label>
                  <input
                    type="text"
                    required
                    value={engFrameworkVer}
                    onChange={(e) => setEngFrameworkVer(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Designated Lead Auditor Name
                  </label>
                  <input
                    type="text"
                    required
                    value={engLeadName}
                    onChange={(e) => setEngLeadName(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Designated Lead Auditor Email
                  </label>
                  <input
                    type="email"
                    required
                    value={engLeadEmail}
                    onChange={(e) => setEngLeadEmail(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-[#00205b]">
                <strong>Readiness Neutrality Guarantee:</strong> Opening this external audit
                engagement does not alter the organization&apos;s GRAM Readiness Index.
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowInitiateModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold"
                >
                  Authorize Engagement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Legacy Share Token Inspector Modal */}
      {activeAuditorSimulatorToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-3xl w-full overflow-hidden max-h-[85vh] flex flex-col">
            <div className="bg-[#00205b] text-white p-4 px-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-teal-300" />
                <span className="font-bold text-sm">
                  Watermarked Token Preview · {activeAuditorSimulatorToken.auditorFirm}
                </span>
              </div>
              <button
                onClick={() => {
                  setActiveAuditorSimulatorToken(null);
                  setSimulatedAuditorData(null);
                }}
                className="text-blue-200 hover:text-white text-xs"
              >
                ✕ Close
              </button>
            </div>
            <div className="p-6 overflow-y-auto text-xs space-y-4">
              {simulatorLoading ? (
                <div className="py-8 text-center text-slate-500">Loading token response...</div>
              ) : (
                <pre className="bg-slate-900 text-teal-300 p-4 rounded-lg font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(simulatedAuditorData, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Legacy Create Share Token Modal */}
      {showCreateTokenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="bg-[#00205b] text-white p-5 flex items-center justify-between">
              <h3 className="font-bold text-sm">Issue Scoped Watermarked Share Token</h3>
              <button
                onClick={() => setShowCreateTokenModal(false)}
                className="text-blue-200 hover:text-white"
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateTokenSubmit(e)} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Token Name</label>
                <input
                  type="text"
                  required
                  value={tokenName}
                  onChange={(e) => setTokenName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Audit Firm</label>
                  <input
                    type="text"
                    required
                    value={auditorFirm}
                    onChange={(e) => setAuditorFirm(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Lead Email</label>
                  <input
                    type="email"
                    required
                    value={auditorEmail}
                    onChange={(e) => setAuditorEmail(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {['SOC2', 'ISO27001', 'GDPR', 'HIPAA', 'KDPA', 'PCIDSS'].map((fw) => {
                  const selected = selectedFws.includes(fw);
                  return (
                    <button
                      type="button"
                      key={fw}
                      onClick={() =>
                        setSelectedFws(
                          selected ? selectedFws.filter((x) => x !== fw) : [...selectedFws, fw]
                        )
                      }
                      className={`px-2.5 py-1 rounded font-mono text-[11px] font-semibold border ${
                        selected
                          ? 'bg-[#00205b] text-white border-[#00205b]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {fw}
                    </button>
                  );
                })}
              </div>
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={watermark}
                  onChange={(e) => setWatermark(e.target.checked)}
                />
                Enforce forensic PDF watermarking
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateTokenModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#00205b] text-white font-semibold"
                >
                  Issue Token
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
