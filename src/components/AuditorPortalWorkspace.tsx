// ==============================================================================
// GRIMSKY READINESS — Independent External Assurance Environment
// Grimsky Auditor Portal Workspace (15 Engagement-Scoped Professional Sections)
// Founder & Lead Architect: Caroline Ikiriinya
//
// Architectural Boundaries:
// - Independent professional assurance workspace — NOT a 6th commercial module.
// - Consumes explicitly authorized Grimsky Assurance controls & evidence records
//   without duplicating client compliance documents.
// - Strictly enforces engagement authorization, auditor independence, immutable
//   original findings with append-only revision history, isolated confidential
//   audit workpapers (blocked for Clients, Advisors & Global Admins), and GRAM
//   Readiness Engine neutrality.
// ==============================================================================

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ShieldCheck,
  Building2,
  Target,
  BookOpen,
  ClipboardCheck,
  FolderLock,
  FilePlus2,
  CheckSquare,
  AlertTriangle,
  MessageSquare,
  BadgeCheck,
  Lock,
  FileText,
  History,
  KeyRound,
  RefreshCw,
  Plus,
  CheckCircle2,
  XCircle,
  Info,
} from 'lucide-react';
import { Control } from '../types/schema';
import {
  AuditAccessLogEntry,
  AuditFirmMembership,
  AuditorPortalSubView,
  ConfidentialAuditWorkpaper,
  EvidenceAccessPermission,
  ExternalAuditEngagement,
  ExternalEvidenceRequest,
  IndependentAuditFinding,
  IndependentAuditReport,
  IndependentControlTest,
  ManagementResponseRecord,
} from '../types/externalAssurance';
import { useAuthSession } from '../context/AuthSessionContext';
import { globalKnowledgeRegistry } from '../services/globalKnowledgeRegistry';

interface AuditorPortalWorkspaceProps {
  subView: string;
  onChangeSubView: (subView: string) => void;
  controls: Control[];
}

export const AUDITOR_PORTAL_NAV_ITEMS: { id: AuditorPortalSubView; label: string }[] = [
  { id: 'engagement-overview', label: 'Engagement Overview' },
  { id: 'assigned-organizations', label: 'Assigned Organizations' },
  { id: 'audit-scope', label: 'Audit Scope' },
  { id: 'applicable-frameworks', label: 'Applicable Frameworks' },
  { id: 'control-assessments', label: 'Control Assessments' },
  { id: 'evidence-repository', label: 'Evidence Repository' },
  { id: 'evidence-requests', label: 'Evidence Requests' },
  { id: 'control-testing', label: 'Control Testing' },
  { id: 'audit-findings', label: 'Audit Findings' },
  { id: 'management-responses', label: 'Management Responses' },
  { id: 'remediation-verification', label: 'Remediation Verification' },
  { id: 'audit-workpapers', label: 'Audit Workpapers' },
  { id: 'independent-reports', label: 'Independent Reports' },
  { id: 'engagement-history', label: 'Engagement History' },
  { id: 'account-security', label: 'Account and Security' },
];

export const AuditorPortalWorkspace: React.FC<AuditorPortalWorkspaceProps> = ({
  subView,
  onChangeSubView,
  controls,
}) => {
  const { authOrgContext, mfaState, fetchApi, authMode } = useAuthSession();

  const activeView = (AUDITOR_PORTAL_NAV_ITEMS.some((i) => i.id === subView)
    ? subView
    : 'engagement-overview') as AuditorPortalSubView;

  const [engagements, setEngagements] = useState<ExternalAuditEngagement[]>([]);
  const [callerTier, setCallerTier] = useState<string>('INDEPENDENT_EXTERNAL_ASSURANCE');
  const [firmAffiliations, setFirmAffiliations] = useState<AuditFirmMembership[]>([]);
  const [selectedEngagementId, setSelectedEngagementId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Engagement-scoped records
  const [evidencePermissions, setEvidencePermissions] = useState<EvidenceAccessPermission[]>([]);
  const [evidenceRequests, setEvidenceRequests] = useState<ExternalEvidenceRequest[]>([]);
  const [controlTests, setControlTests] = useState<IndependentControlTest[]>([]);
  const [findings, setFindings] = useState<IndependentAuditFinding[]>([]);
  const [managementResponses, setManagementResponses] = useState<ManagementResponseRecord[]>([]);
  const [workpapers, setWorkpapers] = useState<ConfidentialAuditWorkpaper[]>([]);
  const [workpapersBlockedReason, setWorkpapersBlockedReason] = useState<string | null>(null);
  const [reports, setReports] = useState<IndependentAuditReport[]>([]);
  const [accessLogs, setAccessLogs] = useState<AuditAccessLogEntry[]>([]);

  // Forms state
  const [pbcControlCode, setPbcControlCode] = useState('CC6.1');
  const [pbcTitle, setPbcTitle] = useState('');
  const [pbcDescription, setPbcDescription] = useState('');
  const [pbcDueDate, setPbcDueDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );

  const [testControlId, setTestControlId] = useState('ctrl-iam-1');
  const [testProcedure, setTestProcedure] = useState('');
  const [testSampleSize, setTestSampleSize] = useState(25);
  const [testExceptions, setTestExceptions] = useState(0);
  const [testConclusion, setTestConclusion] =
    useState<IndependentControlTest['conclusion']>('OPERATING_EFFECTIVELY');
  const [testNotes, setTestNotes] = useState('');

  const [findingControlId, setFindingControlId] = useState('ctrl-iam-1');
  const [findingSeverity, setFindingSeverity] =
    useState<IndependentAuditFinding['severity']>('MEDIUM');
  const [findingTitle, setFindingTitle] = useState('');
  const [findingText, setFindingText] = useState('');
  const [findingRec, setFindingRec] = useState('');

  const [verifyFindingId, setVerifyFindingId] = useState('');
  const [verifyStatus, setVerifyStatus] =
    useState<IndependentAuditFinding['status']>('VERIFIED_RESOLVED');
  const [verifySummary, setVerifySummary] = useState('');

  const [wpTitle, setWpTitle] = useState('');
  const [wpCategory, setWpCategory] =
    useState<ConfidentialAuditWorkpaper['category']>('TESTING_EVALUATION');
  const [wpSummary, setWpSummary] = useState('');

  const [reportTitle, setReportTitle] = useState('');
  const [reportOpinion, setReportOpinion] =
    useState<IndependentAuditReport['opinionType']>('UNQUALIFIED_OPINION');
  const [reportSummary, setReportSummary] = useState('');

  const loadEngagements = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await fetchApi('/api/v1/external-assurance/engagements');
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        const list: ExternalAuditEngagement[] = json.engagements || [];
        setEngagements(list);
        setCallerTier(json.callerTier || 'INDEPENDENT_EXTERNAL_ASSURANCE');
        setFirmAffiliations(json.callerFirmAffiliations || []);
        setSelectedEngagementId((prev) =>
          prev && list.some((e) => e.id === prev) ? prev : list[0]?.id || ''
        );
      } else {
        setErrorBanner(json.error || 'Unable to load authorized audit engagements.');
      }
    } catch {
      setErrorBanner('Network error while loading authorized external audit engagements.');
    } finally {
      setLoading(false);
    }
  }, [fetchApi]);

  useEffect(() => {
    void loadEngagements();
  }, [loadEngagements]);

  const activeEngagement = useMemo(
    () => engagements.find((e) => e.id === selectedEngagementId) || engagements[0] || null,
    [engagements, selectedEngagementId]
  );

  const loadEngagementDetails = useCallback(
    async (engagementId: string) => {
      if (!engagementId) return;
      try {
        const [evRes, reqRes, testRes, findRes, wpRes, repRes, logRes] = await Promise.all([
          fetchApi(`/api/v1/external-assurance/engagements/${engagementId}/evidence`),
          fetchApi(`/api/v1/external-assurance/engagements/${engagementId}/evidence-requests`),
          fetchApi(`/api/v1/external-assurance/engagements/${engagementId}/control-tests`),
          fetchApi(`/api/v1/external-assurance/engagements/${engagementId}/findings`),
          fetchApi(`/api/v1/external-assurance/engagements/${engagementId}/workpapers`),
          fetchApi(`/api/v1/external-assurance/engagements/${engagementId}/reports`),
          fetchApi(`/api/v1/external-assurance/engagements/${engagementId}/access-logs`),
        ]);

        const [ev, reqs, tests, finds, wps, reps, logs] = await Promise.all([
          evRes.json().catch(() => ({})),
          reqRes.json().catch(() => ({})),
          testRes.json().catch(() => ({})),
          findRes.json().catch(() => ({})),
          wpRes.json().catch(() => ({})),
          repRes.json().catch(() => ({})),
          logRes.json().catch(() => ({})),
        ]);

        if (evRes.ok && ev.success) setEvidencePermissions(ev.evidencePermissions || []);
        if (reqRes.ok && reqs.success) setEvidenceRequests(reqs.requests || []);
        if (testRes.ok && tests.success) setControlTests(tests.controlTests || []);
        if (findRes.ok && finds.success) {
          setFindings(finds.findings || []);
          setManagementResponses(finds.managementResponses || []);
          if (!verifyFindingId && (finds.findings || []).length > 0) {
            setVerifyFindingId(finds.findings[0].id);
          }
        }
        if (wpRes.ok && wps.success) {
          setWorkpapers(wps.workpapers || []);
          setWorkpapersBlockedReason(null);
        } else {
          setWorkpapers([]);
          setWorkpapersBlockedReason(
            wps.error ||
              '403 CONFIDENTIAL_WORKPAPERS_ISOLATED: Confidential audit workpapers are strictly restricted to authorized engagement audit team members.'
          );
        }
        if (repRes.ok && reps.success) setReports(reps.reports || []);
        if (logRes.ok && logs.success) setAccessLogs(logs.accessLogs || []);
      } catch {
        // Non-fatal during workspace switching
      }
    },
    [fetchApi, verifyFindingId]
  );

  useEffect(() => {
    if (activeEngagement?.id) {
      void loadEngagementDetails(activeEngagement.id);
    }
  }, [activeEngagement?.id, loadEngagementDetails]);

  // Scoped Assurance controls (read-only consumption of authoritative Assurance controls)
  const scopedControls = useMemo(() => {
    if (!activeEngagement) return [];
    const allowedIds = new Set(activeEngagement.approvedOrganizationalScope.authorizedControlIds);
    return controls.filter((c) => allowedIds.size === 0 || allowedIds.has(c.id));
  }, [activeEngagement, controls]);

  const knowledgeFrameworks = useMemo(
    () => globalKnowledgeRegistry.getSnapshot().frameworks,
    []
  );

  const authorizedFrameworkInfo = useMemo(() => {
    if (!activeEngagement) return null;
    return (
      knowledgeFrameworks.find(
        (f) => f.code.toUpperCase() === activeEngagement.frameworkCode.toUpperCase()
      ) || null
    );
  }, [activeEngagement, knowledgeFrameworks]);

  const handleApiFeedback = (ok: boolean, msg: string) => {
    if (ok) {
      setSuccessBanner(msg);
      setErrorBanner(null);
    } else {
      setErrorBanner(msg);
      setSuccessBanner(null);
    }
  };

  const handleCreateEvidenceRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEngagement) return;
    const ctrl = scopedControls.find((c) => c.code === pbcControlCode) || scopedControls[0];
    const res = await fetchApi(
      `/api/v1/external-assurance/engagements/${activeEngagement.id}/evidence-requests`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          controlId: ctrl?.id || 'ctrl-iam-1',
          controlCode: pbcControlCode || ctrl?.code || 'CC6.1',
          title: pbcTitle,
          description: pbcDescription,
          dueDate: pbcDueDate,
        }),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      setPbcTitle('');
      setPbcDescription('');
      handleApiFeedback(true, 'Evidence request (PBC) issued to client compliance workspace.');
      void loadEngagementDetails(activeEngagement.id);
    } else {
      handleApiFeedback(false, json.error || 'Unable to issue PBC request.');
    }
  };

  const handleRecordControlTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEngagement) return;
    const ctrl = scopedControls.find((c) => c.id === testControlId) || scopedControls[0];
    const res = await fetchApi(
      `/api/v1/external-assurance/engagements/${activeEngagement.id}/control-tests`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          controlId: ctrl?.id || testControlId,
          controlCode: ctrl?.code || 'CC6.1',
          controlTitle: ctrl?.title || 'Authorized Control Sample',
          testProcedure,
          sampleSize: Number(testSampleSize),
          exceptionsObserved: Number(testExceptions),
          conclusion: testConclusion,
          notes: testNotes,
        }),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      setTestProcedure('');
      setTestNotes('');
      handleApiFeedback(true, 'Independent external control test recorded.');
      void loadEngagementDetails(activeEngagement.id);
    } else {
      handleApiFeedback(false, json.error || 'Unable to record independent control test.');
    }
  };

  const handleAuthorFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEngagement) return;
    const ctrl = scopedControls.find((c) => c.id === findingControlId) || scopedControls[0];
    const res = await fetchApi(
      `/api/v1/external-assurance/engagements/${activeEngagement.id}/findings`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          controlId: ctrl?.id || findingControlId,
          controlCode: ctrl?.code || 'CC6.1',
          severity: findingSeverity,
          title: findingTitle,
          findingText,
          recommendation: findingRec,
        }),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      setFindingTitle('');
      setFindingText('');
      setFindingRec('');
      handleApiFeedback(
        true,
        'Independent external audit finding published with immutable original finding record.'
      );
      void loadEngagementDetails(activeEngagement.id);
    } else {
      handleApiFeedback(false, json.error || 'Unable to publish independent finding.');
    }
  };

  const handleVerifyRemediation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyFindingId || !activeEngagement) return;
    const res = await fetchApi(`/api/v1/external-assurance/findings/${verifyFindingId}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        newStatus: verifyStatus,
        revisionSummary: verifySummary,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      setVerifySummary('');
      handleApiFeedback(
        true,
        'Remediation verification appended to revision history (original finding text preserved immutably).'
      );
      void loadEngagementDetails(activeEngagement.id);
    } else {
      handleApiFeedback(false, json.error || 'Unable to update finding verification status.');
    }
  };

  const handleCreateWorkpaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEngagement) return;
    const res = await fetchApi(
      `/api/v1/external-assurance/engagements/${activeEngagement.id}/workpapers`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: wpTitle,
          category: wpCategory,
          contentSummary: wpSummary,
          linkedControlIds: activeEngagement.approvedOrganizationalScope.authorizedControlIds.slice(0, 2),
        }),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      setWpTitle('');
      setWpSummary('');
      handleApiFeedback(true, 'Confidential audit workpaper stored inside isolated auditor vault.');
      void loadEngagementDetails(activeEngagement.id);
    } else {
      handleApiFeedback(false, json.error || 'Unable to store confidential workpaper.');
    }
  };

  const handleIssueReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEngagement) return;
    const res = await fetchApi(
      `/api/v1/external-assurance/engagements/${activeEngagement.id}/reports`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: reportTitle,
          opinionType: reportOpinion,
          executiveSummary: reportSummary,
        }),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      setReportTitle('');
      setReportSummary('');
      handleApiFeedback(true, 'Independent audit report issued by designated external audit firm.');
      void loadEngagementDetails(activeEngagement.id);
    } else {
      handleApiFeedback(false, json.error || 'Unable to issue independent audit report.');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3 text-slate-600">
        <RefreshCw className="w-6 h-6 animate-spin text-[#00205b] mx-auto" />
        <div className="text-sm font-semibold">Loading Grimsky Auditor Portal...</div>
        <p className="text-xs text-slate-500">
          Verifying audit firm affiliation and explicit client engagement authorizations.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Independent External Assurance Header */}
      <div className="bg-[#00205b] text-white rounded-xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-white/15 text-blue-100 border border-white/20">
                INDEPENDENT EXTERNAL ASSURANCE ENVIRONMENT
              </span>
              <span className="text-blue-200">Tier: {callerTier}</span>
              <span className="text-blue-300">·</span>
              <span className="text-blue-200">
                MFA: {(mfaState.currentLevel || 'aal1').toUpperCase()}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Grimsky Auditor Portal
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 max-w-3xl leading-relaxed">
              Independent, engagement-scoped workspace for external CPA, ISO, and regulatory
              audit teams. Access is strictly limited to approved client engagements, approved
              framework versions, and explicitly granted Assurance records.
            </p>
          </div>

          {engagements.length > 0 && (
            <div className="bg-white/10 border border-white/20 rounded-lg p-3 min-w-[260px] space-y-1.5">
              <label className="block text-[10px] font-mono uppercase tracking-wider text-blue-200">
                Active Authorized Engagement
              </label>
              <select
                value={activeEngagement?.id || ''}
                onChange={(e) => setSelectedEngagementId(e.target.value)}
                className="w-full bg-[#001740] text-white text-xs font-medium rounded-md px-2.5 py-2 border border-blue-700 focus:outline-none"
              >
                {engagements.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.engagementCode} · {eng.organizationName} ({eng.frameworkCode})
                  </option>
                ))}
              </select>
              {activeEngagement && (
                <div className="text-[10px] font-mono text-blue-200 flex items-center justify-between">
                  <span>Status: {activeEngagement.status}</span>
                  <span>Expires: {activeEngagement.expirationDate.slice(0, 10)}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Non-Certification & Readiness Neutrality Banner */}
        <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-100">
          <div className="flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-teal-300 shrink-0" />
            <span>
              <strong>Independence Notice:</strong> Grimsky Readiness does not issue external
              certifications or audit opinions. Opening an engagement never automatically alters the
              client&apos;s GRAM Readiness Index.
            </span>
          </div>
          <button
            onClick={() => {
              void loadEngagements();
              if (activeEngagement?.id) void loadEngagementDetails(activeEngagement.id);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold"
          >
            <RefreshCw className="w-3 h-3" />
            Refresh
          </button>
        </div>
      </div>

      {/* Section Quick Switcher (All 15 Required Sections) */}
      <div className="bg-white rounded-xl border border-slate-200 p-2.5 overflow-x-auto">
        <div className="flex flex-wrap gap-1.5">
          {AUDITOR_PORTAL_NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeSubView(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#00205b] text-white font-semibold'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {errorBanner && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {successBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {!activeEngagement ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <Lock className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">
            No Active Authorized Audit Engagements
          </h2>
          <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
            Audit firm membership alone grants zero access to client workspaces. A Client
            Organization Administrator must formally initiate an engagement, define scope, and
            assign your verified audit account before records appear here.
          </p>
        </div>
      ) : (
        <>
          {/* 1. ENGAGEMENT OVERVIEW */}
          {activeView === 'engagement-overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[11px] text-slate-500">Scoped Controls</div>
                  <div className="text-2xl font-bold text-[#00205b] mt-1">
                    {activeEngagement.approvedOrganizationalScope.authorizedControlIds.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Consumed read-only from Assurance
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[11px] text-slate-500">Granted Evidence Files</div>
                  <div className="text-2xl font-bold text-[#00205b] mt-1">
                    {evidencePermissions.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Record-level watermarked grants
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[11px] text-slate-500">Independent Findings</div>
                  <div className="text-2xl font-bold text-amber-700 mt-1">{findings.length}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Immutable external audit record
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[11px] text-slate-500">GRAM Score Auto-Delta</div>
                  <div className="text-2xl font-bold text-emerald-700 mt-1">0.0%</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Readiness neutrality enforced
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
                <div className="space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#00205b]" />
                    Engagement Authorization Record
                  </h2>
                  <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4">
                    <div>
                      <dt className="text-slate-500">Engagement Code</dt>
                      <dd className="font-mono font-bold text-slate-900">
                        {activeEngagement.engagementCode}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Engagement Type</dt>
                      <dd className="font-mono font-semibold text-[#00205b]">
                        {activeEngagement.engagementType}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Client Organization</dt>
                      <dd className="font-semibold text-slate-900">
                        {activeEngagement.organizationName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Designated Audit Firm</dt>
                      <dd className="font-semibold text-slate-900">
                        {activeEngagement.auditFirmName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Framework &amp; Version</dt>
                      <dd className="font-mono text-slate-900">
                        {activeEngagement.frameworkCode} ({activeEngagement.frameworkVersion})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Assessment Period</dt>
                      <dd className="font-mono text-slate-900">
                        {activeEngagement.assessmentPeriod}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="space-y-3">
                  <h2 className="text-sm font-bold text-slate-900">
                    Authorized Audit Team ({activeEngagement.authorizedAuditTeam.length})
                  </h2>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {activeEngagement.authorizedAuditTeam.map((member) => (
                      <div key={member.id} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{member.fullName}</div>
                          <div className="text-[11px] font-mono text-slate-500">{member.email}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-[#00205b]">
                            {member.engagementRole}
                          </div>
                          <div className="text-[10px] text-emerald-700 mt-0.5">
                            {member.invitationStatus}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. ASSIGNED ORGANIZATIONS */}
          {activeView === 'assigned-organizations' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#00205b]" />
                  Explicitly Assigned Client Organizations ({engagements.length})
                </h2>
                <span className="text-[11px] font-mono text-slate-500">
                  Zero access to unassigned tenants
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {engagements.map((eng) => (
                  <div
                    key={eng.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          {eng.organizationName}
                        </span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                          {eng.status}
                        </span>
                      </div>
                      <div className="text-slate-600">
                        {eng.title} · Firm: <strong>{eng.auditFirmName}</strong>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Scope: {eng.frameworkCode} {eng.frameworkVersion} · Period:{' '}
                        {eng.assessmentPeriod} · Expires: {eng.expirationDate.slice(0, 10)}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedEngagementId(eng.id);
                        onChangeSubView('engagement-overview');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold shrink-0"
                    >
                      Open Engagement
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. AUDIT SCOPE */}
          {activeView === 'audit-scope' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#00205b]" />
                  Approved Organizational &amp; Technical Audit Scope
                </h2>
                <span className="font-mono text-[11px] text-slate-500">
                  Approved: {activeEngagement.approvedOrganizationalScope.approvedAt.slice(0, 10)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-semibold text-slate-900">Included Organizational Units</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {activeEngagement.approvedOrganizationalScope.includedOrganizationalUnits.map(
                      (u, idx) => (
                        <li key={idx}>{u}</li>
                      )
                    )}
                  </ul>
                </div>
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-semibold text-slate-900">
                    Included Systems &amp; Environments
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {activeEngagement.approvedOrganizationalScope.includedSystemsAndEnvironments.map(
                      (s, idx) => (
                        <li key={idx}>{s}</li>
                      )
                    )}
                  </ul>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-amber-50/70 border border-amber-200 text-amber-950 space-y-1">
                <div className="font-semibold">Excluded Systems Rationale</div>
                <p>
                  {activeEngagement.approvedOrganizationalScope.excludedSystemsRationale ||
                    'No exclusions recorded beyond approved system boundary.'}
                </p>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-slate-900">
                  Authorized Control IDs ({activeEngagement.approvedOrganizationalScope.authorizedControlIds.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeEngagement.approvedOrganizationalScope.authorizedControlIds.map((id) => (
                    <span
                      key={id}
                      className="font-mono text-[11px] px-2.5 py-1 rounded bg-blue-50 text-[#00205b] border border-blue-200 font-semibold"
                    >
                      {id}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. APPLICABLE FRAMEWORKS */}
          {activeView === 'applicable-frameworks' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#00205b]" />
                Engagement-Authorized Framework Version (Global Knowledge Reference)
              </h2>
              <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#00205b]">
                    {activeEngagement.frameworkCode} —{' '}
                    {authorizedFrameworkInfo?.name || activeEngagement.engagementType}
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-blue-200 text-[#00205b] font-bold">
                    Version {activeEngagement.frameworkVersion}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">
                  Locked framework version authorized under this client external audit engagement
                  {authorizedFrameworkInfo?.version?.semanticVersion
                    ? ` (Registry Baseline v${authorizedFrameworkInfo.version.semanticVersion})`
                    : ''}
                  . Framework definitions are maintained centrally in the Grimsky Global Knowledge
                  Registry and cannot be altered by client tenants.
                </p>
                <div className="font-mono text-[11px] text-slate-500">
                  Assessment Window: {activeEngagement.assessmentPeriod} · Watermark Required:{' '}
                  {String(activeEngagement.approvedOrganizationalScope.watermarkDownloadsRequired)}
                </div>
              </div>
            </div>
          )}

          {/* 5. CONTROL ASSESSMENTS (CONSUMED READ-ONLY FROM ASSURANCE) */}
          {activeView === 'control-assessments' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
              <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-[#00205b]" />
                    Authorized Control Assessments (Read-Only Assurance Source)
                  </h2>
                  <p className="text-slate-500 mt-0.5">
                    Displays client self-assessment &amp; Grimsky advisor states without duplicating
                    records. External auditors document independent conclusions under Control
                    Testing &amp; Audit Findings.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#00205b] font-semibold">
                  {scopedControls.length} controls in scope
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {scopedControls.length === 0 ? (
                  <div className="p-8 text-center text-slate-500">
                    No client controls currently loaded for organization{' '}
                    <span className="font-mono">{activeEngagement.organizationName}</span> in the
                    active workspace scope.
                  </div>
                ) : (
                  scopedControls.map((ctrl) => (
                    <div key={ctrl.id} className="p-4 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-[#00205b] border border-blue-200">
                            {ctrl.code}
                          </span>
                          <span className="font-bold text-slate-900">{ctrl.title}</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            CLIENT_SELF_ASSESSMENT
                          </span>
                        </div>
                        <p className="text-slate-600">{ctrl.description}</p>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <span className="inline-block font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          {ctrl.status}
                        </span>
                        <div className="text-[10px] font-mono text-slate-500">
                          Owner: {ctrl.ownerName}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 6. EVIDENCE REPOSITORY (RECORD-LEVEL AUTHORIZED GRANTS) */}
          {activeView === 'evidence-repository' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FolderLock className="w-4 h-4 text-[#00205b]" />
                    Authorized Evidence Repository ({evidencePermissions.length} Record-Level Grants)
                  </h2>
                  <p className="text-slate-500 mt-0.5">
                    Only evidence artifacts explicitly granted by the client via{' '}
                    <code className="font-mono">evidence_access_permissions</code> are visible here.
                  </p>
                </div>
                <span className="font-mono text-[10px] px-2 py-1 rounded bg-amber-50 text-amber-900 border border-amber-200 font-semibold">
                  WATERMARKED READ-ONLY
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {evidencePermissions.length === 0 ? (
                  <div className="p-8 text-center text-slate-500">
                    No Assurance evidence artifacts have been granted to this engagement yet.
                  </div>
                ) : (
                  evidencePermissions.map((perm) => (
                    <div key={perm.id} className="p-4 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-[#00205b]">
                            {perm.controlCode}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {perm.originalFilename}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          Evidence Ref: {perm.evidenceId} · Granted by {perm.grantedByName} ·
                          Expires {perm.expiresAt.slice(0, 10)}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold shrink-0">
                        {perm.downloadWatermarked ? 'WATERMARKED ACCESS' : 'VIEW ONLY'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 7. EVIDENCE REQUESTS (PBC) */}
          {activeView === 'evidence-requests' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
              <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900 flex items-center gap-2">
                  <FilePlus2 className="w-4 h-4 text-[#00205b]" />
                  Auditor Evidence Requests / PBC Tracker ({evidenceRequests.length})
                </div>
                <div className="divide-y divide-slate-100">
                  {evidenceRequests.map((req) => (
                    <div key={req.id} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#00205b]">
                            {req.requestCode}
                          </span>
                          <span className="font-semibold text-slate-900">{req.title}</span>
                        </div>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-blue-50 text-[#00205b] font-bold">
                          {req.status}
                        </span>
                      </div>
                      <p className="text-slate-600">{req.description}</p>
                      <div className="font-mono text-[10px] text-slate-500">
                        Control: {req.controlCode} · Requested by {req.requestedByName} · Due:{' '}
                        {req.dueDate}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleCreateEvidenceRequest(e)}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 self-start"
              >
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#00205b]" />
                  Issue New PBC Request
                </h3>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Control Code</label>
                  <input
                    type="text"
                    required
                    value={pbcControlCode}
                    onChange={(e) => setPbcControlCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Request Title</label>
                  <input
                    type="text"
                    required
                    value={pbcTitle}
                    onChange={(e) => setPbcTitle(e.target.value)}
                    placeholder="e.g., Q1 Production Access Review Population"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    required
                    rows={3}
                    value={pbcDescription}
                    onChange={(e) => setPbcDescription(e.target.value)}
                    placeholder="Specify sampling period, population completeness proof, and required sign-off."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={pbcDueDate}
                    onChange={(e) => setPbcDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold"
                >
                  Submit Evidence Request
                </button>
              </form>
            </div>
          )}

          {/* 8. CONTROL TESTING (INDEPENDENT EXTERNAL AUDITOR TESTING) */}
          {activeView === 'control-testing' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
              <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900 flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-[#00205b]" />
                  Independent External Control Tests ({controlTests.length})
                </div>
                <div className="divide-y divide-slate-100">
                  {controlTests.map((t) => (
                    <div key={t.id} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#00205b]">{t.controlCode}</span>
                          <span className="font-semibold text-slate-900">{t.controlTitle}</span>
                        </div>
                        <span
                          className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded ${
                            t.conclusion === 'OPERATING_EFFECTIVELY'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {t.conclusion}
                        </span>
                      </div>
                      <p className="text-slate-700">
                        <strong>Procedure:</strong> {t.testProcedure}
                      </p>
                      <p className="text-slate-600">{t.notes}</p>
                      <div className="font-mono text-[10px] text-slate-500">
                        Sample: {t.sampleSize} · Exceptions: {t.exceptionsObserved} · Tested by{' '}
                        {t.testedByName} · Classification: {t.originClassification}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleRecordControlTest(e)}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 self-start"
              >
                <h3 className="text-sm font-bold text-slate-900">Record Independent Control Test</h3>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Scoped Control</label>
                  <select
                    value={testControlId}
                    onChange={(e) => setTestControlId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    {activeEngagement.approvedOrganizationalScope.authorizedControlIds.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Test Procedure</label>
                  <input
                    type="text"
                    required
                    value={testProcedure}
                    onChange={(e) => setTestProcedure(e.target.value)}
                    placeholder="Inspect 25 sampled access tickets for manager approval"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Sample Size</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={testSampleSize}
                      onChange={(e) => setTestSampleSize(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Exceptions</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={testExceptions}
                      onChange={(e) => setTestExceptions(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Conclusion</label>
                  <select
                    value={testConclusion}
                    onChange={(e) =>
                      setTestConclusion(e.target.value as IndependentControlTest['conclusion'])
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <option value="OPERATING_EFFECTIVELY">OPERATING_EFFECTIVELY</option>
                    <option value="EXCEPTION_NOTED">EXCEPTION_NOTED</option>
                    <option value="DEFICIENCY">DEFICIENCY</option>
                    <option value="MATERIAL_WEAKNESS">MATERIAL_WEAKNESS</option>
                    <option value="NOT_TESTED">NOT_TESTED</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Testing Notes</label>
                  <textarea
                    rows={3}
                    required
                    value={testNotes}
                    onChange={(e) => setTestNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold"
                >
                  Save Independent Test
                </button>
              </form>
            </div>
          )}

          {/* 9. AUDIT FINDINGS (IMMUTABLE ORIGINAL TEXT + APPEND-ONLY REVISIONS) */}
          {activeView === 'audit-findings' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
              <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Independent External Audit Findings ({findings.length})
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    Immutable original text · Auditor-only edits
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {findings.map((f) => (
                    <div key={f.id} className="p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#00205b]">{f.findingCode}</span>
                          <span className="font-bold text-slate-900">{f.title}</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                            {f.severity}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-blue-50 text-[#00205b] font-bold">
                          {f.status}
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                          Original Finding Record (Immutable)
                        </div>
                        <p className="text-slate-800 leading-relaxed">{f.originalFindingText}</p>
                      </div>

                      <p className="text-slate-600">
                        <strong>Recommendation:</strong> {f.recommendation}
                      </p>

                      <div className="text-[10px] font-mono text-slate-500">
                        Control: {f.controlCode} · Authored by {f.authoredByName} · Revisions:{' '}
                        {f.revisionHistory.length}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleAuthorFinding(e)}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 self-start"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  Author Independent Audit Finding
                </h3>
                <p className="text-[11px] text-slate-500">
                  Restricted strictly to authorized external engagement auditors. Clients and
                  Grimsky Advisors receive HTTP 403 if attempted.
                </p>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Control ID</label>
                  <select
                    value={findingControlId}
                    onChange={(e) => setFindingControlId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    {activeEngagement.approvedOrganizationalScope.authorizedControlIds.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Severity</label>
                  <select
                    value={findingSeverity}
                    onChange={(e) =>
                      setFindingSeverity(e.target.value as IndependentAuditFinding['severity'])
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <option value="CRITICAL">CRITICAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                    <option value="OBSERVATION">OBSERVATION</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Finding Title</label>
                  <input
                    type="text"
                    required
                    value={findingTitle}
                    onChange={(e) => setFindingTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Original Finding Statement (Immutable)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={findingText}
                    onChange={(e) => setFindingText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Recommendation</label>
                  <textarea
                    rows={2}
                    required
                    value={findingRec}
                    onChange={(e) => setFindingRec(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold"
                >
                  Publish Independent Finding
                </button>
              </form>
            </div>
          )}

          {/* 10. MANAGEMENT RESPONSES */}
          {activeView === 'management-responses' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#00205b]" />
                  Client Management Responses &amp; Corrective Action Plans ({managementResponses.length})
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Submitted by authorized Client Administrators in Grimsky Assurance. Stored
                  separately from immutable auditor findings.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {managementResponses.length === 0 ? (
                  <div className="p-8 text-center text-slate-500">
                    No client management responses have been submitted yet for this engagement.
                  </div>
                ) : (
                  managementResponses.map((mr) => {
                    const finding = findings.find((f) => f.id === mr.findingId);
                    return (
                      <div key={mr.id} className="p-5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            Response to {finding?.findingCode || mr.findingId}:{' '}
                            {finding?.title || 'Independent Finding'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            Target Remediation: {mr.targetRemediationDate}
                          </span>
                        </div>
                        <p className="text-slate-700">
                          <strong>Management Response:</strong> {mr.responseText}
                        </p>
                        <p className="text-slate-700">
                          <strong>Corrective Action Plan:</strong> {mr.correctiveActionPlan}
                        </p>
                        <div className="font-mono text-[10px] text-slate-500">
                          Submitted by {mr.submittedByName} ({mr.submittedByRole}) ·{' '}
                          {mr.submittedAt.slice(0, 10)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 11. REMEDIATION VERIFICATION */}
          {activeView === 'remediation-verification' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
              <form
                onSubmit={(e) => void handleVerifyRemediation(e)}
                className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BadgeCheck className="w-4 h-4 text-[#00205b]" />
                  Auditor Remediation Verification (Append-Only Revision)
                </h2>
                <p className="text-slate-600">
                  Verifying remediation appends a signed auditor revision entry while preserving the
                  original finding statement intact.
                </p>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Finding</label>
                  <select
                    value={verifyFindingId}
                    onChange={(e) => setVerifyFindingId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    {findings.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.findingCode} · {f.title} ({f.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Updated Verification Status
                  </label>
                  <select
                    value={verifyStatus}
                    onChange={(e) =>
                      setVerifyStatus(e.target.value as IndependentAuditFinding['status'])
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <option value="REMEDIATION_UNDER_AUDITOR_REVIEW">
                      REMEDIATION_UNDER_AUDITOR_REVIEW
                    </option>
                    <option value="VERIFIED_RESOLVED">VERIFIED_RESOLVED</option>
                    <option value="UNRESOLVED_CARRIED_TO_REPORT">
                      UNRESOLVED_CARRIED_TO_REPORT
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Verification Evidence &amp; Rationale
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={verifySummary}
                    onChange={(e) => setVerifySummary(e.target.value)}
                    placeholder="Document re-testing sample results supporting resolution or continued exception."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold"
                >
                  Record Verification Revision
                </button>
              </form>

              <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Append-Only Revision Trail
                </h3>
                {findings.map((f) => (
                  <div key={f.id} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-semibold text-slate-900">
                      {f.findingCode} · Status: <span className="font-mono text-[#00205b]">{f.status}</span>
                    </div>
                    {f.revisionHistory.length === 0 ? (
                      <div className="text-slate-500">No verification revisions recorded yet.</div>
                    ) : (
                      f.revisionHistory.map((rev) => (
                        <div key={rev.revisionNumber} className="text-[11px] text-slate-700 pl-2 border-l-2 border-[#00205b]">
                          <strong>Rev #{rev.revisionNumber}</strong> ({rev.previousStatus} →{' '}
                          {rev.newStatus}): {rev.revisionSummary} — <em>{rev.revisedByName}</em>
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. AUDIT WORKPAPERS (STRICTLY ISOLATED VAULT) */}
          {activeView === 'audit-workpapers' && (
            <div className="space-y-4 text-xs">
              {workpapersBlockedReason ? (
                <div className="bg-rose-50 border border-rose-300 rounded-xl p-6 flex items-start gap-3 text-rose-950">
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold text-sm">
                      Confidential Audit Workpapers Strictly Isolated (HTTP 403)
                    </div>
                    <p className="leading-relaxed">{workpapersBlockedReason}</p>
                    <p className="text-[11px] font-mono text-rose-800">
                      Invariant Enforced: Clients, Grimsky Advisors, AND Global Platform Admins are
                      prohibited from viewing external audit firm workpapers.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                      <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#00205b]" />
                        Confidential Audit Firm Workpapers ({workpapers.length})
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-900 text-teal-300">
                        AUDITOR_FIRM_CONFIDENTIAL
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {workpapers.map((wp) => (
                        <div key={wp.id} className="p-4 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {wp.workpaperRef} · {wp.title}
                            </span>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {wp.category}
                            </span>
                          </div>
                          <p className="text-slate-600">{wp.contentSummary}</p>
                          <div className="font-mono text-[10px] text-slate-500">
                            Private Vault Path: {wp.storagePath} · Visible to Client/Advisor: FALSE
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => void handleCreateWorkpaper(e)}
                    className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 self-start"
                  >
                    <h3 className="text-sm font-bold text-slate-900">Add Confidential Workpaper</h3>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Title</label>
                      <input
                        type="text"
                        required
                        value={wpTitle}
                        onChange={(e) => setWpTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Category</label>
                      <select
                        value={wpCategory}
                        onChange={(e) =>
                          setWpCategory(e.target.value as ConfidentialAuditWorkpaper['category'])
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                      >
                        <option value="PLANNING">PLANNING</option>
                        <option value="SAMPLING_WORKSHEET">SAMPLING_WORKSHEET</option>
                        <option value="WALKTHROUGH_NOTES">WALKTHROUGH_NOTES</option>
                        <option value="TESTING_EVALUATION">TESTING_EVALUATION</option>
                        <option value="QUALITY_REVIEW">QUALITY_REVIEW</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Workpaper Notes
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={wpSummary}
                        onChange={(e) => setWpSummary(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold"
                    >
                      Save Confidential Workpaper
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* 13. INDEPENDENT REPORTS */}
          {activeView === 'independent-reports' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
              <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#00205b]" />
                  Independent Audit Firm Reports &amp; Opinions ({reports.length})
                </div>
                <div className="divide-y divide-slate-100">
                  {reports.length === 0 ? (
                    <div className="p-8 text-center text-slate-500">
                      No independent external audit report has been issued for this engagement yet.
                    </div>
                  ) : (
                    reports.map((rep) => (
                      <div key={rep.id} className="p-5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900">
                            {rep.reportCode} · {rep.title}
                          </span>
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            {rep.opinionType}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{rep.executiveSummary}</p>
                        <div className="font-mono text-[10px] text-slate-500">
                          Issued by {rep.issuedByName} ({rep.auditFirmName}) · Distinct from
                          Grimsky Readiness Assessment: TRUE
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleIssueReport(e)}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 self-start"
              >
                <h3 className="text-sm font-bold text-slate-900">Issue Independent Report</h3>
                <p className="text-[11px] text-slate-500">
                  Authorized Lead Auditor only. Clients and Grimsky Advisors cannot issue external
                  certifications or audit opinions.
                </p>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Report Title</label>
                  <input
                    type="text"
                    required
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                    placeholder="Independent Service Auditor's Report (SOC 2 Type II)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Opinion Type</label>
                  <select
                    value={reportOpinion}
                    onChange={(e) =>
                      setReportOpinion(e.target.value as IndependentAuditReport['opinionType'])
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <option value="UNQUALIFIED_OPINION">UNQUALIFIED_OPINION</option>
                    <option value="QUALIFIED_OPINION">QUALIFIED_OPINION</option>
                    <option value="ADVERSE_OPINION">ADVERSE_OPINION</option>
                    <option value="ATTESTATION_ISSUED">ATTESTATION_ISSUED</option>
                    <option value="DRAFT_IN_PROGRESS">DRAFT_IN_PROGRESS</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Executive Summary
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reportSummary}
                    onChange={(e) => setReportSummary(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold"
                >
                  Issue Independent Opinion
                </button>
              </form>
            </div>
          )}

          {/* 14. ENGAGEMENT HISTORY & ACCESS LOGS */}
          {activeView === 'engagement-history' && (
            <div className="space-y-5 text-xs">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-[#00205b]" />
                  Engagement Authorization &amp; Lifecycle Trail
                </h2>
                <div className="divide-y divide-slate-100">
                  {activeEngagement.approvalRecords.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-start justify-between gap-4">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {a.step} — <span className="text-[#00205b]">{a.decision}</span>
                        </div>
                        <p className="text-slate-600">{a.justification}</p>
                        <div className="text-[10px] font-mono text-slate-500">
                          {a.actorName} ({a.actorRole})
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {a.timestamp.slice(0, 19)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
                  Append-Only Audit Access Logs ({accessLogs.length})
                </div>
                <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                  {accessLogs.map((log) => (
                    <div key={log.id} className="p-3.5 px-5 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-mono font-semibold text-slate-900">
                          {log.action} · {log.resourceType}:{log.resourceId}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {log.actorEmail} ({log.actorRole}) {log.reason ? `— ${log.reason}` : ''}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                          log.outcome === 'ALLOWED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {log.outcome}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 15. ACCOUNT AND SECURITY */}
          {activeView === 'account-security' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 text-xs">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#00205b]" />
                External Auditor Account, Firm Affiliation &amp; Security Controls
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900">Verified Identity Session</div>
                  <div>Name: <strong>{authOrgContext?.fullName || 'External Auditor'}</strong></div>
                  <div>Email: <span className="font-mono">{authOrgContext?.email}</span></div>
                  <div>Auth Mode: <span className="font-mono">{authMode}</span></div>
                  <div>
                    MFA Level:{' '}
                    <span className="font-mono font-bold text-emerald-700">
                      {(mfaState.currentLevel || 'aal1').toUpperCase()} (AAL2 Required for Live Engagements)
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900">
                    Audit Firm Affiliations ({firmAffiliations.length})
                  </div>
                  {firmAffiliations.length === 0 ? (
                    <p className="text-slate-600">
                      No direct audit firm membership attached to this account (previewing via
                      authorized client/admin governance scope).
                    </p>
                  ) : (
                    firmAffiliations.map((aff) => (
                      <div key={aff.id} className="space-y-0.5">
                        <div className="font-semibold text-[#00205b]">{aff.auditFirmName}</div>
                        <div className="font-mono text-[11px] text-slate-600">
                          Role: {aff.firmRole} · Credentials: {aff.professionalCredentials}
                        </div>
                        <div className="text-[11px] text-emerald-800 font-semibold">
                          Direct Client Access From Firm Membership: FALSE (Engagement Authorization
                          Required)
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
