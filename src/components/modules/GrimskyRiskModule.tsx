// ==============================================================================
// MODULE TWO: GRIMSKY RISK — Enterprise & Third-Party Risk Management
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 10: Enterprise risk register, 5x5 inherent/residual heatmap,
// third-party vendor assessments (Workflow 3), treatment plans (Test D),
// emerging risks, monitoring & reporting.
// ==============================================================================

import React, { useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Building,
  ArrowUpRight,
} from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import { PrimaryNavSection } from '../../types/gre';

interface GrimskyRiskModuleProps {
  subView: string;
  onChangeSubView: (sub: string) => void;
  onNavigateModule: (section: PrimaryNavSection, sub?: string) => void;
}

export const GrimskyRiskModule: React.FC<GrimskyRiskModuleProps> = ({
  subView,
  onChangeSubView,
  onNavigateModule,
}) => {
  const {
    activeAssessment,
    evaluation,
    vendors,
    updateRiskEntry,
    updateRiskIdentificationAdequacy,
    completeVendorAssessmentWorkflow,
  } = useGramAssessment();
  const { session } = useAuthSession();
  const [notice, setNotice] = useState<string | null>(null);
  const [heatmapMode, setHeatmapMode] = useState<'RESIDUAL' | 'INHERENT'>('RESIDUAL');

  const risks = activeAssessment.risks;
  const criticalRisks = risks.filter((r) => r.residualRiskScore >= 15);
  const outOfTolerance = risks.filter((r) => !r.withinTolerance);
  const vendorsRequiringAction = vendors.filter((v) => v.assessmentStatus !== 'ASSESSED_APPROVED');

  const handleMitigateRisk = (riskId: string, riskCode: string) => {
    updateRiskEntry(riskId, {
      residualLikelihood: 2,
      residualImpact: 3,
      treatmentStatus: 'RESOLVED',
    });
    setNotice(
      `Risk ${riskCode} treatment verified: residual exposure reduced to 6/25 (within tolerance) and associated readiness gates reevaluated.`
    );
    setTimeout(() => setNotice(null), 6000);
  };

  const handleAssessVendor = (vendorId: string, name: string, approve: boolean) => {
    completeVendorAssessmentWorkflow({
      vendorId,
      newResidualScore: approve ? 6 : 16,
      dpaSigned: approve,
      soc2OrIsoVerified: approve,
      reviewerName: session.user.fullName,
    });
    setNotice(
      approve
        ? `Vendor "${name}" approved (Residual Risk 6/25, DPA & attestation verified). Observation transmitted to Readiness Engine.`
        : `Vendor "${name}" flagged for remediation (Residual Risk 16/25). Unified treatment action created across linked controls.`
    );
    setTimeout(() => setNotice(null), 6000);
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#00205b]">Module 2 · Grimsky Risk</span>
            <span aria-hidden="true">·</span>
            <span>Primary Engine Contribution: Risk Management (15%) & Mandatory Risk Gates</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Enterprise & Third-Party Risk Management
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onChangeSubView('third-party')}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
          >
            Third-Party Risk ({vendors.length})
          </button>
          <button
            onClick={() => onChangeSubView('register')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#00205b] hover:bg-[#001740] rounded-lg whitespace-nowrap"
          >
            Enterprise Risk Register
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

      {/* VIEW: RISK OVERVIEW */}
      {subView === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Critical Residual Risks</div>
              <div className="text-2xl font-bold text-rose-700 font-mono tabular-nums mt-2">
                {criticalRisks.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Residual score ≥15/25</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Exceeding Risk Appetite</div>
              <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-2">
                {outOfTolerance.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Eligible to block readiness gates</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Vendors Requiring Action</div>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
                {vendorsRequiringAction.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Out of {vendors.length} monitored third parties</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">D4 Risk Management Score</div>
              <div className="text-2xl font-bold text-[#00205b] font-mono tabular-nums mt-2">
                {evaluation.dimensions.RISK_MANAGEMENT.score ?? 'N/A'}%
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Risk Identification Adequacy: {activeAssessment.riskIdentificationAdequacyScore}/4
              </div>
            </div>
          </div>

          {/* Risk Identification Adequacy Control (Spec guardrail: low risk count never inflates score) */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Risk Identification Adequacy (Scored Separately from Risk Count)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  A sparse risk register never artificially inflates D4. Adjust adequacy rigor to observe immediate Readiness Engine recalculation.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((val) => (
                  <button
                    key={val}
                    onClick={() =>
                      updateRiskIdentificationAdequacy(val, activeAssessment.riskIdentificationNotes)
                    }
                    className={`w-8 h-8 rounded-lg font-mono text-xs font-bold border transition-colors ${
                      activeAssessment.riskIdentificationAdequacyScore === val
                        ? 'bg-[#00205b] text-white border-[#00205b]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-600">{activeAssessment.riskIdentificationNotes}</p>
          </div>
        </div>
      )}

      {/* VIEW: ENTERPRISE RISK REGISTER / TREATMENTS / ASSESSMENTS / MONITORING */}
      {(subView === 'register' ||
        subView === 'treatments' ||
        subView === 'assessments' ||
        subView === 'monitoring') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Integrated Enterprise Risk Register & Treatment Workflows
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Single risk records link across multiple frameworks and controls without duplication. Accepting a risk cannot override a mandatory regulatory obligation.
              </p>
            </div>
            <button
              onClick={() => onChangeSubView('heatmap')}
              className="text-xs font-semibold text-[#00205b] hover:underline whitespace-nowrap"
            >
              View 5×5 Risk Heatmap →
            </button>
          </div>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {risks.map((risk) => (
              <div key={risk.id} className="py-4 space-y-2.5">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#00205b]">{risk.code}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-semibold text-slate-900 text-sm">{risk.title}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className={risk.withinTolerance ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-bold'}>
                        {risk.withinTolerance ? 'Within Tolerance' : 'Exceeds Risk Appetite'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Category: {risk.category} · Controls: <span className="font-mono text-slate-700">{risk.linkedControlCodes.join(', ')}</span> · Frameworks:{' '}
                      <span className="font-mono text-slate-700">{risk.applicableFrameworks.join(', ')}</span> · Owner: {risk.ownerName}
                    </div>
                    <p className="text-xs text-slate-600">{risk.existingMitigations}</p>
                    {risk.acceptanceOverridesMandatoryBlocked && (
                      <div className="text-xs text-rose-700 font-semibold flex items-center gap-1.5 pt-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Guardrail enforced: Risk acceptance cannot override mandatory regulatory obligations.
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0 text-xs">
                    <div className="font-mono tabular-nums text-right">
                      <div className="text-slate-500">Inherent → Residual (Target)</div>
                      <div className="font-bold text-slate-900">
                        {risk.inherentRiskScore} →{' '}
                        <span className={risk.withinTolerance ? 'text-emerald-700' : 'text-rose-700'}>
                          {risk.residualRiskScore}
                        </span>{' '}
                        <span className="text-slate-400">(≤{risk.riskAppetiteThreshold})</span>
                      </div>
                    </div>

                    <select
                      value={risk.treatmentStatus}
                      onChange={(e) =>
                        updateRiskEntry(risk.id, { treatmentStatus: e.target.value as any })
                      }
                      className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-medium"
                    >
                      <option value="IDENTIFIED">Identified</option>
                      <option value="MITIGATING">Mitigating</option>
                      <option value="TRANSFERRED">Transferred</option>
                      <option value="ACCEPTED_WITH_APPROVAL">Accepted w/ Approval</option>
                      <option value="RESOLVED">Resolved</option>
                    </select>

                    {!risk.withinTolerance && (
                      <button
                        onClick={() => handleMitigateRisk(risk.id, risk.code)}
                        className="px-3 py-1.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold whitespace-nowrap"
                      >
                        Verify Treatment
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: 5x5 RISK HEATMAP */}
      {subView === 'heatmap' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                5×5 Enterprise Risk Heatmap (Likelihood × Impact)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare inherent risk exposure against current residual exposure after control mitigations.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              <button
                onClick={() => setHeatmapMode('RESIDUAL')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                  heatmapMode === 'RESIDUAL' ? 'bg-white text-[#00205b] shadow-xs' : 'text-slate-600'
                }`}
              >
                Residual Risk
              </button>
              <button
                onClick={() => setHeatmapMode('INHERENT')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                  heatmapMode === 'INHERENT' ? 'bg-white text-[#00205b] shadow-xs' : 'text-slate-600'
                }`}
              >
                Inherent Risk
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[560px]">
              <div className="grid grid-cols-6 gap-1.5 text-xs">
                <div className="font-semibold text-slate-500 flex items-end pb-2">
                  Likelihood ↓ / Impact →
                </div>
                {[1, 2, 3, 4, 5].map((imp) => (
                  <div key={imp} className="text-center font-mono font-semibold text-slate-600 pb-2">
                    Impact {imp}
                  </div>
                ))}

                {[5, 4, 3, 2, 1].map((lik) => (
                  <React.Fragment key={lik}>
                    <div className="font-mono font-semibold text-slate-600 flex items-center">
                      Likelihood {lik}
                    </div>
                    {[1, 2, 3, 4, 5].map((imp) => {
                      const score = lik * imp;
                      const cellRisks = risks.filter((r) =>
                        heatmapMode === 'RESIDUAL'
                          ? r.residualLikelihood === lik && r.residualImpact === imp
                          : r.inherentLikelihood === lik && r.inherentImpact === imp
                      );
                      const cellBg =
                        score >= 15
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : score >= 10
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : score >= 5
                          ? 'bg-blue-50/70 border-blue-200 text-slate-800'
                          : 'bg-emerald-50/70 border-emerald-200 text-emerald-900';

                      return (
                        <div
                          key={`${lik}-${imp}`}
                          className={`min-h-[68px] p-2 rounded-lg border flex flex-col justify-between ${cellBg}`}
                        >
                          <div className="font-mono text-[10px] opacity-70">{score}</div>
                          <div className="space-y-1">
                            {cellRisks.map((r) => (
                              <div key={r.id} className="font-mono text-[11px] font-bold truncate" title={r.title}>
                                {r.code}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: THIRD-PARTY VENDOR RISK (LIVE WORKFLOW 3) */}
      {subView === 'third-party' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Third-Party & Sub-Processor Risk Assessments
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Completing a vendor assessment updates linked organizational controls, regulatory obligations, and generates unified treatment actions when deficiencies exist.
            </p>
          </div>
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {vendors.map((v) => (
              <div key={v.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Building className="w-3.5 h-3.5 text-[#00205b]" />
                    <span className="font-bold text-slate-900 text-sm">{v.name}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono text-slate-600">{v.tier.replace(/_/g, ' ')}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span
                      className={`font-semibold ${
                        v.assessmentStatus === 'ASSESSED_APPROVED'
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {v.assessmentStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    {v.category} · Jurisdiction: {v.jurisdiction} · DPA: {v.dpaSigned ? 'Signed' : 'Missing'} · Attestation:{' '}
                    {v.soc2OrIsoVerified ? 'Verified' : 'Missing'}
                  </div>
                  <div className="text-xs text-slate-500">
                    Linked Controls: <span className="font-mono text-slate-700">{v.linkedControlCodes.join(', ')}</span> · Obligations:{' '}
                    <span className="font-mono text-slate-700">{v.linkedObligations.join(', ')}</span>
                  </div>
                  {v.openDeficiencies.length > 0 && (
                    <ul className="list-disc pl-4 text-xs text-rose-700 space-y-0.5 pt-1">
                      {v.openDeficiencies.map((d, idx) => (
                        <li key={idx}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                  <div className="font-mono tabular-nums text-right mr-2">
                    <div className="text-slate-500">Residual Risk</div>
                    <div className={`font-bold ${v.residualRiskScore > 9 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {v.residualRiskScore}/25
                    </div>
                  </div>
                  <button
                    onClick={() => handleAssessVendor(v.id, v.name, true)}
                    className="px-3 py-1.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg font-semibold whitespace-nowrap"
                  >
                    Approve Assessment
                  </button>
                  <button
                    onClick={() => handleAssessVendor(v.id, v.name, false)}
                    className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-semibold whitespace-nowrap"
                  >
                    Flag Deficiencies
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: EMERGING RISKS & RISK REPORTS */}
      {(subView === 'emerging' || subView === 'reports') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {subView === 'emerging' ? 'Emerging Regulatory & Technology Risks' : 'Enterprise Risk Reporting'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 space-y-1.5">
              <div className="font-semibold text-slate-900">AI Governance & Automated Decisioning (EU AI Act / ODPC)</div>
              <p className="text-slate-600 leading-relaxed">
                Expansion of automated credit-risk scoring introduces algorithmic transparency and explainability obligations across EU and East African jurisdictions.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 space-y-1.5">
              <div className="font-semibold text-slate-900">Fourth-Party Cloud Concentration & Key Custody</div>
              <p className="text-slate-600 leading-relaxed">
                Sub-processors hosting transaction ledgers on shared regional infrastructure require documented exit plans and customer-managed encryption keys.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigateModule('REPORTS', 'overview')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00205b] hover:underline"
          >
            Open Full Reports & Analytics Suite <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
