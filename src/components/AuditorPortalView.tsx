import React, { useState, useEffect } from 'react';
import {
  Lock,
  Key,
  ShieldCheck,
  Calendar,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  Plus,
  Eye,
  Trash2,
  FileCheck2,
  FileText,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import { AuditShareToken, Control, EvidenceItem } from '../types/schema';
import { useAuthSession } from '../context/AuthSessionContext';

interface AuditorPortalViewProps {
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
}

export const AuditorPortalView: React.FC<AuditorPortalViewProps> = ({
  onAttemptRestrictedAction,
}) => {
  const { perspective, backendRole, currentOrg, fetchApi } = useAuthSession();
  const [tokens, setTokens] = useState<AuditShareToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [activeAuditorSimulatorToken, setActiveAuditorSimulatorToken] = useState<AuditShareToken | null>(null);
  const [simulatedAuditorData, setSimulatedAuditorData] = useState<any | null>(null);
  const [simulatorLoading, setSimulatorLoading] = useState(false);
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);

  // New Token Form State
  const [tokenName, setTokenName] = useState('Deloitte SOC 2 Type II Annual Audit 2025');
  const [auditorFirm, setAuditorFirm] = useState('Deloitte & Touche LLP');
  const [auditorEmail, setAuditorEmail] = useState('engagement-lead@deloitte.com');
  const [selectedFws, setSelectedFws] = useState<string[]>(['SOC2', 'ISO27001']);
  const [watermark, setWatermark] = useState(true);

  const loadTokensFromApi = async () => {
    setLoading(true);
    try {
      const res = await fetchApi('/api/v1/auditor-tokens');
      const data = await res.json();
      if (data.success && data.tokens) {
        setTokens(data.tokens);
      }
    } catch (err) {
      console.error('Failed to load auditor tokens:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTokensFromApi();
  }, [currentOrg.id, perspective]);

  const handleOpenCreateToken = () => {
    if (perspective === 'STAFF' || perspective === 'AUDITOR') {
      onAttemptRestrictedAction(
        'Generate / Issue Auditor Share Token (/api/v1/auditor-share/{token})',
        'OWNER',
        'CREATE POLICY "tokens_insert_owner_only" ON public.audit_share_tokens FOR INSERT WITH CHECK (has_org_role(organization_id, ARRAY[\'OWNER\']))'
      );
      return;
    }
    setShowCreateModal(true);
  };

  const handleRevokeToken = async (token: AuditShareToken) => {
    if (perspective === 'STAFF' || perspective === 'AUDITOR') {
      onAttemptRestrictedAction(
        `Revoke Auditor Token (${token.name})`,
        'OWNER',
        'CREATE POLICY "tokens_update_owner_only" ON public.audit_share_tokens FOR UPDATE USING (has_org_role(organization_id, ARRAY[\'OWNER\']))'
      );
      return;
    }

    try {
      const res = await fetchApi(`/api/v1/auditor-share/${token.id}/revoke`, {
        method: 'POST',
      });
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
      alert(`Error revoking token: ${err.message}`);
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
          auditorFirm: auditorFirm,
          auditorEmail: auditorEmail,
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
        setShowCreateModal(false);
      }
    } catch (err: any) {
      alert(`Failed to create auditor token: ${err.message}`);
    }
  };

  const handleSimulateAuditorSession = async (tok: AuditShareToken) => {
    setActiveAuditorSimulatorToken(tok);
    setSimulatorLoading(true);
    try {
      const res = await fetch(`/api/v1/auditor-share/${tok.tokenSecretDisplay}`);
      const data = await res.json();
      setSimulatedAuditorData(data);
    } catch (err) {
      console.error('Failed to load simulated auditor endpoint data:', err);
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
      {/* View Header */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                /api/v1/auditor-share/:token
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Scoped Bearer Tokens & Watermarked Evidence
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Auditor Portal & Token Gateways
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              Issue time-limited, cryptographic audit share tokens to external CPA & ISO assessors. 
              Auditors receive strictly read-only access to approved controls and S3 evidence with automated forensic watermarking.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleOpenCreateToken}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Generate Auditor Token
            </button>
          </div>
        </div>

        {/* RBAC Notice */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-600" />
            <span>
              <strong>RBAC Boundary:</strong> Only users in the <span className="font-semibold text-slate-800">Advisor</span> or <span className="font-semibold text-slate-800">Client</span> owner roles can generate or revoke audit share tokens.
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            Active: <code className="text-slate-800 font-bold">{perspective}</code> ({backendRole})
          </span>
        </div>
      </div>

      {/* Active Tokens Table */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-purple-600 mx-auto" />
          <p className="text-xs font-mono">Loading issued tokens from /api/v1/auditor-tokens...</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 px-6 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Key className="w-4 h-4 text-purple-600" />
              Issued Audit Share Tokens ({tokens.length})
            </h2>
            <button
              onClick={loadTokensFromApi}
              className="text-xs font-mono text-slate-500 hover:text-purple-700 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {tokens.map((tok) => (
              <div
                key={tok.id}
                className={`p-4 px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors ${
                  tok.isRevoked ? 'opacity-60 bg-slate-50' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-xs font-bold text-slate-900">{tok.name}</h3>
                    {tok.isRevoked ? (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-red-100 text-red-800 font-bold">
                        REVOKED
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ACTIVE
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600">
                    Assigned to <strong className="text-slate-800">{tok.auditorFirm}</strong> ({tok.auditorEmail}) • Created by {tok.createdBy}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[10px] text-slate-400 font-mono">Scopes:</span>
                    {tok.allowedFrameworks.map((fw) => (
                      <span
                        key={fw}
                        className="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-blue-50 text-[#00205b] border border-blue-200"
                      >
                        {fw}
                      </span>
                    ))}
                    {tok.watermarkDownloads && (
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        Watermarked
                      </span>
                    )}
                  </div>
                </div>

                {/* Endpoint URL & Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                  <div className="bg-slate-900 text-teal-300 font-mono text-[10px] p-2 rounded-lg border border-slate-800 flex items-center justify-between gap-3 max-w-xs">
                    <span className="truncate">/api/v1/auditor-share/{tok.tokenSecretDisplay}</span>
                    <button
                      onClick={() => copyShareLink(tok)}
                      className="text-slate-400 hover:text-white shrink-0"
                      title="Copy Auditor Endpoint URL"
                    >
                      {copiedTokenId === tok.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleSimulateAuditorSession(tok)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#00205b] rounded-lg text-xs font-semibold transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Live Auditor View
                    </button>
                    {!tok.isRevoked && (
                      <button
                        onClick={() => handleRevokeToken(tok)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Revoke Token Access Immediately"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Auditor Portal Live Simulation Modal */}
      {activeAuditorSimulatorToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border-2 border-purple-500/50 max-w-4xl w-full overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-[#00205b] text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-500/30 rounded-lg">
                  <Lock className="w-5 h-5 text-purple-200" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base">
                      Grimsky Auditor Secure Gateway
                    </span>
                    <span className="bg-purple-900/80 text-purple-200 font-mono text-[10px] px-2 py-0.5 rounded border border-purple-700">
                      LIVE API RESPONSE
                    </span>
                  </div>
                  <p className="text-xs text-blue-200">
                    Client: <strong className="text-white">{currentOrg.name}</strong> • Assessor: <strong className="text-white">{activeAuditorSimulatorToken.auditorFirm}</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setActiveAuditorSimulatorToken(null);
                  setSimulatedAuditorData(null);
                }}
                className="text-blue-300 hover:text-white p-1 rounded-md"
              >
                ✕ Close Simulator
              </button>
            </div>

            {/* Forensic Watermark Banner */}
            <div className="bg-amber-100 border-b border-amber-200 p-2 text-center text-amber-900 font-mono text-[10px] font-semibold uppercase tracking-wider">
              CONFIDENTIAL AUDIT EVIDENCE • FOR OFFICIAL USE ONLY BY {activeAuditorSimulatorToken.auditorFirm.toUpperCase()} • TOKEN #{activeAuditorSimulatorToken.tokenSecretDisplay}
            </div>

            {/* Auditor Content fetched from real endpoint */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-800">
              {simulatorLoading ? (
                <div className="py-12 text-center text-slate-500 space-y-2">
                  <RefreshCw className="w-6 h-6 animate-spin text-purple-600 mx-auto" />
                  <p className="font-mono">Querying /api/v1/auditor-share/{activeAuditorSimulatorToken.tokenSecretDisplay}...</p>
                </div>
              ) : simulatedAuditorData?.success ? (
                <>
                  <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-2">
                    <h4 className="font-bold text-slate-900 text-xs">
                      Auditor Session Restrictions & Watermark Metadata
                    </h4>
                    <p className="text-slate-600 text-xs leading-relaxed font-mono">
                      Watermark Stamp: "{simulatedAuditorData.watermark?.watermarkText}"
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {simulatedAuditorData.watermark?.sessionRestrictions?.map((r: string, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 bg-purple-50 text-purple-900 rounded border border-purple-200 font-mono text-[10px]">
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Scoped Controls List */}
                  <div className="space-y-3">
                    <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                      Approved Controls ({simulatedAuditorData.data?.controls?.length || 0}) & Verified Artifacts ({simulatedAuditorData.data?.evidenceLockers?.length || 0})
                    </h4>
                    <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100">
                      {simulatedAuditorData.data?.controls?.slice(0, 5).map((ctrl: any) => (
                        <div key={ctrl.id} className="p-4 hover:bg-slate-50 flex items-start justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-[#00205b] border border-blue-200">
                                {ctrl.code?.toUpperCase()}
                              </span>
                              <span className="font-bold text-slate-900 text-xs">{ctrl.title}</span>
                              <span className="text-[10px] font-mono px-2 py-0.2 rounded bg-emerald-100 text-emerald-800">
                                {ctrl.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1">{ctrl.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-800">
                  <p className="font-bold">Error Loading Token Data:</p>
                  <pre className="font-mono text-xs mt-1">{JSON.stringify(simulatedAuditorData, null, 2)}</pre>
                </div>
              )}
            </div>

            <div className="bg-slate-50 border-t border-slate-200 p-4 px-6 flex justify-between items-center">
              <span className="text-[11px] text-slate-500 font-mono">
                API: /api/v1/auditor-share/{activeAuditorSimulatorToken.tokenSecretDisplay}
              </span>
              <button
                onClick={() => {
                  setActiveAuditorSimulatorToken(null);
                  setSimulatedAuditorData(null);
                }}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold"
              >
                Exit Auditor View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Token Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="bg-[#00205b] text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Key className="w-5 h-5 text-purple-300" />
                <h3 className="font-bold text-base">
                  Issue Scoped Auditor Share Token
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-blue-300 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTokenSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Audit Engagement / Token Name:
                </label>
                <input
                  type="text"
                  required
                  value={tokenName}
                  onChange={(e) => setTokenName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Auditor Firm:
                  </label>
                  <input
                    type="text"
                    required
                    value={auditorFirm}
                    onChange={(e) => setAuditorFirm(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Lead Auditor Email:
                  </label>
                  <input
                    type="email"
                    required
                    value={auditorEmail}
                    onChange={(e) => setAuditorEmail(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Permitted Compliance Frameworks:
                </label>
                <div className="flex flex-wrap gap-2">
                  {['SOC2', 'ISO27001', 'GDPR', 'HIPAA', 'KDPA', 'PCIDSS'].map((fw) => {
                    const isSelected = selectedFws.includes(fw);
                    return (
                      <button
                        type="button"
                        key={fw}
                        onClick={() => {
                          if (isSelected) {
                            setSelectedFws(selectedFws.filter((f) => f !== fw));
                          } else {
                            setSelectedFws([...selectedFws, fw]);
                          }
                        }}
                        className={`px-3 py-1 rounded-md text-xs font-mono font-semibold border transition-colors ${
                          isSelected
                            ? 'bg-[#00205b] text-white border-[#00205b]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {fw}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="watermark"
                  checked={watermark}
                  onChange={(e) => setWatermark(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="watermark" className="font-medium text-slate-700">
                  Enforce dynamic PDF watermarking with firm name and timestamp
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-lg font-semibold flex items-center gap-2"
                >
                  <Key className="w-4 h-4" />
                  POST /api/v1/auditor-share
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
