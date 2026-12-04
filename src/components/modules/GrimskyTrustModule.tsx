// ==============================================================================
// MODULE FIVE: GRIMSKY TRUST — External Transparency & Controlled Disclosure
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 13: Trust Profile, Public Trust Center preview, Certifications,
// Approved Disclosures (Workflow 6 / Test H — strictly ZERO GRI score inflation),
// Customer Due Diligence, Stakeholder Requests & Publication Controls.
// ==============================================================================

import React, { useState } from 'react';
import {
  Globe,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Info,
  ExternalLink,
} from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import { TrustProvenanceTier } from '../../types/gre';

interface GrimskyTrustModuleProps {
  subView: string;
  onChangeSubView: (sub: string) => void;
}

const PROVENANCE_LABELS: Record<TrustProvenanceTier, string> = {
  CLIENT_SELF_REPORTED: 'Client Self-Reported',
  GRIMSKY_ADVISOR_REVIEWED: 'Grimsky Advisor-Reviewed',
  EVIDENCE_VERIFIED_CRITERIA: 'Evidence Verified Against Criteria',
  INDEPENDENT_CERTIFICATION: 'Independent External Certification',
};

export const GrimskyTrustModule: React.FC<GrimskyTrustModuleProps> = ({
  subView,
  onChangeSubView,
}) => {
  const {
    activeAssessment,
    evaluation,
    trustDisclosures,
    certifications,
    infoRequests,
    approveTrustDisclosureWorkflow,
    updateStakeholderRequestStatus,
  } = useGramAssessment();
  const { session } = useAuthSession();
  const [notice, setNotice] = useState<string | null>(null);
  const [allowPublicProfile, setAllowPublicProfile] = useState(true);
  const [requireNdaForReports, setRequireNdaForReports] = useState(true);

  const publishedDisclosures = trustDisclosures.filter(
    (d) => d.approvalStatus === 'APPROVED_PUBLISHED'
  );
  const pendingRequests = infoRequests.filter((r) => r.status === 'PENDING_REVIEW');
  const expiringCerts = certifications.filter((c) => c.status === 'EXPIRING_SOON');

  const handleApproveDisclosure = (id: string, title: string) => {
    const griBefore = evaluation.griScore;
    approveTrustDisclosureWorkflow(id, session.user.fullName);
    setNotice(
      `Disclosure "${title}" approved and published. Internal GRI remained strictly unchanged (${griBefore !== null ? `${griBefore}%` : 'Insufficient Data'}) — external publication never inflates readiness.`
    );
    setTimeout(() => setNotice(null), 6500);
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#00205b]">Module 5 · Grimsky Trust</span>
            <span aria-hidden="true">·</span>
            <span>Consumes Verified Engine Outputs · Does Not Create a 7th Dimension or Inflate GRI</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            External Transparency, Trust Center & Stakeholder Disclosures
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onChangeSubView('disclosures')}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
          >
            Disclosures ({publishedDisclosures.length} published)
          </button>
          <button
            onClick={() => onChangeSubView('public-center')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#00205b] hover:bg-[#001740] rounded-lg whitespace-nowrap"
          >
            Preview Public Trust Center
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {notice}
          </span>
          <button onClick={() => setNotice(null)} className="text-emerald-700 font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW: TRUST OVERVIEW */}
      {subView === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Approved Public Disclosures</div>
              <div className="text-2xl font-bold text-[#00205b] font-mono tabular-nums mt-2">
                {publishedDisclosures.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Out of {trustDisclosures.length} managed records</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Pending Information Requests</div>
              <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-2">
                {pendingRequests.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Customer & investor due diligence</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Expiring External Attestations</div>
              <div className="text-2xl font-bold text-rose-700 font-mono tabular-nums mt-2">
                {expiringCerts.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Requires renewal within 90 days</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Publication Guardrail</div>
              <div className="text-base font-bold text-emerald-700 mt-2">Strict Opt-In Only</div>
              <div className="text-xs text-slate-500 mt-1">Internal scores & risks never auto-published</div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex items-start gap-3 text-xs text-slate-700">
            <Info className="w-4 h-4 text-[#00205b] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-slate-900">Methodological Integrity & Non-Certification Notice</div>
              <p className="leading-relaxed">
                Grimsky Trust distinguishes client self-reported statements, Grimsky advisor-reviewed posture briefs, evidence verified against defined criteria, and independent third-party certifications. Grimsky internal readiness assessments are never presented as independent certifications, and publishing disclosures never increases organizational GRI scores.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: PUBLIC TRUST CENTER & TRUST PROFILE */}
      {(subView === 'public-center' || subView === 'profile') && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="bg-[#00205b] text-white p-6 sm:p-8 space-y-2">
            <div className="text-xs text-blue-200 font-medium">
              Public Trust Center Preview · Explicitly Approved External Disclosures Only
            </div>
            <h2 className="text-2xl font-bold tracking-tight">
              {activeAssessment.organizationName} Trust Center
            </h2>
            <p className="text-xs text-blue-100 max-w-2xl leading-relaxed">
              Verified security, privacy, and governance transparency portal. Internal readiness scores, risk registers, and confidential evidence remain strictly private unless explicitly authorized under NDA.
            </p>
          </div>
          <div className="p-6 space-y-6">
            {/* Independent External Certifications */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Independent Certifications & Regulatory Registrations
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {certifications.map((cert) => (
                  <div key={cert.id} className="p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#00205b]">{cert.frameworkCode}</span>
                      <span
                        className={`font-semibold ${
                          cert.status === 'ACTIVE_VERIFIED'
                            ? 'text-emerald-700'
                            : cert.status === 'EXPIRING_SOON'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {cert.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 text-sm">{cert.name}</div>
                    <div className="text-slate-500">Issuer: {cert.issuingBody}</div>
                    <p className="text-slate-600 leading-snug">{cert.scopeSummary}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Approved Public Disclosures */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Approved Public Statements ({publishedDisclosures.filter((d) => d.audience === 'PUBLIC_TRUST_CENTER').length})
              </h3>
              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {publishedDisclosures
                  .filter((d) => d.audience === 'PUBLIC_TRUST_CENTER')
                  .map((d) => (
                    <div key={d.id} className="py-3.5 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm">{d.title}</span>
                        <span className="font-mono text-[#00205b] font-semibold">
                          {PROVENANCE_LABELS[d.provenance]}
                        </span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{d.publicSummary}</p>
                      <div className="text-slate-400 font-mono text-[11px]">
                        Version {d.version} · Approved {d.approvedAt} · Expires {d.expiresAt}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: APPROVED DISCLOSURES (LIVE WORKFLOW 6 / TEST H) */}
      {(subView === 'disclosures' || subView === 'certifications') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Controlled Disclosure Approval Workflow & Provenance Classification
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every external disclosure requires explicit approval and displays its exact verification provenance. Approving a disclosure logs a versioned publication event and never modifies internal GRI.
            </p>
          </div>
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {trustDisclosures.map((d) => (
              <div key={d.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{d.title}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono text-[#00205b] font-semibold">
                      {PROVENANCE_LABELS[d.provenance]}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span
                      className={`font-semibold ${
                        d.approvalStatus === 'APPROVED_PUBLISHED'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {d.approvalStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-slate-600 max-w-2xl leading-relaxed">{d.publicSummary}</p>
                  <div className="text-slate-500 font-mono text-[11px]">
                    Source: {d.sourceEntityType} ({d.sourceEntityRef}) · Audience: {d.audience.replace(/_/g, ' ')} · Expires: {d.expiresAt}
                  </div>
                </div>
                <div className="shrink-0">
                  {d.approvalStatus !== 'APPROVED_PUBLISHED' ? (
                    <button
                      onClick={() => handleApproveDisclosure(d.id, d.title)}
                      className="px-3.5 py-2 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg font-semibold whitespace-nowrap"
                    >
                      Approve & Publish
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <ShieldCheck className="w-4 h-4" /> Published ({d.version})
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: STAKEHOLDER REQUESTS / DUE DILIGENCE / SHARING */}
      {(subView === 'requests' || subView === 'due-diligence' || subView === 'sharing') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Customer Due Diligence & Stakeholder Information Requests
          </h2>
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {infoRequests.map((req) => (
              <div key={req.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{req.requesterOrg}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono text-[#00205b]">{req.requestType.replace(/_/g, ' ')}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className={req.ndaSigned ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                      {req.ndaSigned ? 'NDA Executed' : 'NDA Required'}
                    </span>
                  </div>
                  <div className="text-slate-500">
                    Contact: {req.requesterEmail} · Requested {req.requestedAt} · Owner: {req.ownerName}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {req.status === 'PENDING_REVIEW' ? (
                    <>
                      <button
                        onClick={() => updateStakeholderRequestStatus(req.id, 'APPROVED_SHARED', session.user.fullName)}
                        disabled={requireNdaForReports && !req.ndaSigned}
                        className="px-3 py-1.5 bg-[#00205b] hover:bg-[#001740] disabled:opacity-40 text-white rounded-lg font-semibold whitespace-nowrap"
                        title={!req.ndaSigned ? 'NDA required before sharing restricted disclosures' : 'Approve & share package'}
                      >
                        Approve & Share
                      </button>
                      <button
                        onClick={() => updateStakeholderRequestStatus(req.id, 'DECLINED', session.user.fullName)}
                        className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-lg font-semibold"
                      >
                        Decline
                      </button>
                    </>
                  ) : (
                    <span className="font-semibold text-emerald-700">{req.status.replace(/_/g, ' ')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: PUBLICATION SETTINGS & REPORTS */}
      {(subView === 'publication' || subView === 'reports') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#00205b]" />
            <h2 className="text-base font-bold text-slate-900">
              Publication Guardrails & Confidentiality Controls
            </h2>
          </div>
          <div className="space-y-3 text-xs">
            <label className="flex items-start justify-between gap-4 p-4 rounded-xl border border-slate-200 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900">Enable Public Trust Center Profile</div>
                <div className="text-slate-500 mt-0.5">Displays only disclosures marked Approved & Public.</div>
              </div>
              <input
                type="checkbox"
                checked={allowPublicProfile}
                onChange={(e) => setAllowPublicProfile(e.target.checked)}
                className="mt-1"
              />
            </label>
            <label className="flex items-start justify-between gap-4 p-4 rounded-xl border border-slate-200 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900">Enforce Executed NDA Before Restricted Sharing</div>
                <div className="text-slate-500 mt-0.5">Blocks sharing NDA-restricted readiness briefs until NDA is logged.</div>
              </div>
              <input
                type="checkbox"
                checked={requireNdaForReports}
                onChange={(e) => setRequireNdaForReports(e.target.checked)}
                className="mt-1"
              />
            </label>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-600">
              <strong className="text-slate-900">Hardcoded Security Policy (Cannot Be Disabled):</strong> Internal GRI scores, enterprise risk registers, unverified evidence, and failed control exceptions are never automatically published to Grimsky Trust.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
