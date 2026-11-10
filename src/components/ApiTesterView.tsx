import React, { useState } from 'react';
import {
  Terminal,
  Send,
  Play,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Layers,
  Activity,
  FileCode,
  Shield,
  Clock,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';
import { useAuthSession } from '../context/AuthSessionContext';

export const ApiTesterView: React.FC = () => {
  const { currentOrg, perspective, backendRole, session } = useAuthSession();
  const [activeEndpoint, setActiveEndpoint] = useState<'AUDITOR' | 'EVIDENCE' | 'TELEMETRY' | 'HEALTH'>('AUDITOR');
  const [tokenInput, setTokenInput] = useState('grsk_aud_live_9a7f3e82bc19409b');
  const [responsePayload, setResponsePayload] = useState<string | null>(null);
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Evidence upload test state
  const [evidenceFilename, setEvidenceFilename] = useState('quarterly_access_review_q1.pdf');
  const [evidenceControlId, setEvidenceControlId] = useState('ctrl-acc-01');
  const [evidenceMime, setEvidenceMime] = useState('application/pdf');

  // Telemetry connectors test state
  const [selectedConnectors, setSelectedConnectors] = useState<string[]>(['AWS', 'GITHUB']);

  const handleTestAuditorEndpoint = async () => {
    setLoading(true);
    setResponsePayload(null);
    try {
      const res = await fetch(`/api/v1/auditor-share/${tokenInput.trim()}`, {
        headers: {
          'Authorization': `Bearer ${session.token}`,
          'x-organization-id': currentOrg.id,
          'x-user-role': backendRole,
          'x-user-perspective': perspective,
        },
      });
      setResponseStatus(res.status);
      const data = await res.json();
      setResponsePayload(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setResponseStatus(500);
      setResponsePayload(JSON.stringify({ error: err.message }, null, 2));
    } finally {
      setLoading(false);
    }
  };

  const handleTestEvidenceMiddleware = async () => {
    setLoading(true);
    setResponsePayload(null);
    try {
      const canonicalKey = `${currentOrg.id}/controls/${evidenceControlId}/${evidenceFilename.replace(/\s+/g, '_')}`;
      const randomChecksum = Array.from({ length: 64 }, () =>
        Math.floor(Math.random() * 16).toString(16)
      ).join('');

      const res = await fetch('/api/v1/evidence/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.token}`,
          'x-organization-id': currentOrg.id,
          'x-user-role': backendRole,
          'x-user-perspective': perspective,
        },
        body: JSON.stringify({
          organizationId: currentOrg.id,
          controlId: evidenceControlId,
          originalFilename: evidenceFilename,
          mimeType: evidenceMime,
          fileSizeBytes: 1845210,
          sha256Checksum: randomChecksum,
          s3Key: canonicalKey,
          version: 1,
          validUntil: '2026-02-15',
        }),
      });

      setResponseStatus(res.status);
      const data = await res.json();
      setResponsePayload(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setResponseStatus(500);
      setResponsePayload(JSON.stringify({ error: err.message }, null, 2));
    } finally {
      setLoading(false);
    }
  };

  const handleTestTelemetryWorker = async () => {
    setLoading(true);
    setResponsePayload(null);
    try {
      const res = await fetch('/api/v1/telemetry/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.token}`,
          'x-organization-id': currentOrg.id,
          'x-user-role': backendRole,
          'x-user-perspective': perspective,
        },
        body: JSON.stringify({
          organizationId: currentOrg.id,
          connectors: selectedConnectors,
          forceFullScan: true,
        }),
      });

      setResponseStatus(res.status);
      const data = await res.json();
      setResponsePayload(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setResponseStatus(500);
      setResponsePayload(JSON.stringify({ error: err.message }, null, 2));
    } finally {
      setLoading(false);
    }
  };

  const handleTestHealth = async () => {
    setLoading(true);
    setResponsePayload(null);
    try {
      const res = await fetch('/api/health');
      setResponseStatus(res.status);
      const data = await res.json();
      setResponsePayload(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setResponseStatus(500);
      setResponsePayload(JSON.stringify({ error: err.message }, null, 2));
    } finally {
      setLoading(false);
    }
  };

  const copyResponse = () => {
    if (responsePayload) {
      navigator.clipboard?.writeText(responsePayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                Express + Zod + Vite Middlewares
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Port 3000 • Live Execution Lab
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Backend API & Background Worker Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              Test and verify the live Node.js Express endpoints: the secure auditor token gateway, 
              automated S3 hierarchical evidence middleware, and AWS/GitHub continuous telemetry sync daemons.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-mono">Active Perspective & Role:</span>
            <span
              className={`px-2.5 py-1 rounded text-xs font-semibold font-mono ${
                backendRole === 'OWNER'
                  ? 'bg-amber-100 text-amber-900'
                  : backendRole === 'EDITOR'
                  ? 'bg-blue-100 text-blue-900'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {perspective} ({backendRole})
            </span>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
          {[
            { id: 'AUDITOR', label: '1. Auditor Token Endpoint (/api/v1/auditor-share/:token)', icon: Lock },
            { id: 'EVIDENCE', label: '2. Evidence S3 Middleware (/api/v1/evidence/upload)', icon: Shield },
            { id: 'TELEMETRY', label: '3. Telemetry Background Workers (/api/v1/telemetry/sync)', icon: Activity },
            { id: 'HEALTH', label: '4. Service Health (/api/health)', icon: Terminal },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeEndpoint === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveEndpoint(tab.id as any);
                  setResponsePayload(null);
                  setResponseStatus(null);
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#00205b] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Request & Response Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Request Configuration Panel */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono flex items-center gap-2">
              <Terminal className="w-4 h-4 text-blue-700" />
              Request Payload & Headers
            </h2>
            <span className="text-[10px] font-mono text-slate-400">
              x-user-role: {backendRole} ({perspective})
            </span>
          </div>

          {/* Endpoint 1: Auditor Share */}
          {activeEndpoint === 'AUDITOR' && (
            <div className="space-y-4 text-xs">
              <div className="bg-purple-50 p-3 rounded-lg border border-purple-200 text-purple-900 leading-relaxed">
                <strong>Read-Only Restriction Rule:</strong> External CPA assessors query this route with a bearer token. The endpoint stamps watermark metadata, checks token expiration/revocation, and strictly limits views to scoped frameworks.
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Target Token String:
                </label>
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-800"
                  placeholder="e.g. grsk_aud_live_9a7f3e82bc19409b"
                />
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={() => setTokenInput('grsk_aud_live_9a7f3e82bc19409b')}
                    className="text-[10px] text-blue-700 hover:underline font-mono"
                  >
                    Load Sample Active Token
                  </button>
                  <span className="text-slate-300">•</span>
                  <button
                    onClick={() => setTokenInput('grsk_invalid_test_token_999')}
                    className="text-[10px] text-red-700 hover:underline font-mono"
                  >
                    Test 404 Token
                  </button>
                </div>
              </div>

              <button
                onClick={handleTestAuditorEndpoint}
                disabled={loading}
                className="w-full py-2.5 bg-[#00205b] hover:bg-[#001740] disabled:bg-slate-300 text-white rounded-lg font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Execute GET /api/v1/auditor-share/{tokenInput.slice(0, 16)}...
              </button>
            </div>
          )}

          {/* Endpoint 2: Evidence Middleware */}
          {activeEndpoint === 'EVIDENCE' && (
            <div className="space-y-4 text-xs">
              <div className="bg-teal-50 p-3 rounded-lg border border-teal-200 text-teal-900 leading-relaxed">
                <strong>S3 Path Convention Middleware:</strong> Validates that the payload S3 key strictly matches{' '}
                <code className="font-mono font-bold">{'{org_id}/controls/{control_id}/{filename}'}</code>. Rejects any upload if role is Viewer/Auditor or if file size exceeds 50MB.
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Artifact Filename:
                </label>
                <input
                  type="text"
                  value={evidenceFilename}
                  onChange={(e) => setEvidenceFilename(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Control ID:
                </label>
                <select
                  value={evidenceControlId}
                  onChange={(e) => setEvidenceControlId(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                >
                  <option value="ctrl-acc-01">ctrl-acc-01 (MFA Enforced)</option>
                  <option value="ctrl-dat-01">ctrl-dat-01 (TLS 1.3 Encryption)</option>
                  <option value="ctrl-cld-01">ctrl-cld-01 (AWS Root MFA)</option>
                </select>
              </div>

              <div className="bg-slate-900 text-slate-200 p-3 rounded-lg font-mono text-[11px] border border-slate-800 space-y-1">
                <span className="text-teal-400 block font-semibold">Constructed S3 Target Key:</span>
                <span className="text-slate-300 break-all">
                  {currentOrg.id}/controls/{evidenceControlId}/{evidenceFilename.replace(/\s+/g, '_')}
                </span>
              </div>

              <button
                onClick={handleTestEvidenceMiddleware}
                disabled={loading}
                className="w-full py-2.5 bg-[#00205b] hover:bg-[#001740] disabled:bg-slate-300 text-white rounded-lg font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                Execute POST /api/v1/evidence/upload (via Middleware)
              </button>
            </div>
          )}

          {/* Endpoint 3: Telemetry Workers */}
          {activeEndpoint === 'TELEMETRY' && (
            <div className="space-y-4 text-xs">
              <div className="bg-indigo-50 p-3 rounded-lg border border-indigo-200 text-indigo-900 leading-relaxed">
                <strong>Simulated Cloud Connectors:</strong> Triggers background workers to query AWS IAM GetAccountSummary, S3 bucket encryption, CloudTrail multi-region trails, and GitHub organization 2FA & branch protections.
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Target Connectors to Probe:
                </label>
                <div className="flex gap-2">
                  {['AWS', 'GITHUB', 'GOOGLE_WORKSPACE'].map((conn) => {
                    const isSelected = selectedConnectors.includes(conn);
                    return (
                      <button
                        key={conn}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            setSelectedConnectors(selectedConnectors.filter((c) => c !== conn));
                          } else {
                            setSelectedConnectors([...selectedConnectors, conn]);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                          isSelected
                            ? 'bg-indigo-900 text-white border-indigo-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {conn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={handleTestTelemetryWorker}
                disabled={loading || selectedConnectors.length === 0}
                className="w-full py-2.5 bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-300 text-white rounded-lg font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Trigger POST /api/v1/telemetry/sync ({selectedConnectors.join(', ')})
              </button>
            </div>
          )}

          {/* Endpoint 4: Service Health */}
          {activeEndpoint === 'HEALTH' && (
            <div className="space-y-4 text-xs">
              <p className="text-slate-600">
                Pings Express backend health check route to verify runtime uptime, version, and server timestamp.
              </p>
              <button
                onClick={handleTestHealth}
                disabled={loading}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center justify-center gap-2"
              >
                Ping GET /api/health
              </button>
            </div>
          )}
        </div>

        {/* Live Response Panel */}
        <div className="bg-slate-900 text-slate-200 rounded-xl border border-slate-800 shadow-xl p-5 flex flex-col justify-between overflow-hidden">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-white">
                  Server Response
                </span>
                {responseStatus && (
                  <span
                    className={`font-mono text-[10px] px-2 py-0.5 rounded font-bold ${
                      responseStatus >= 200 && responseStatus < 300
                        ? 'bg-emerald-900 text-emerald-300'
                        : 'bg-red-900 text-red-300'
                    }`}
                  >
                    HTTP {responseStatus}
                  </span>
                )}
              </div>

              {responsePayload && (
                <button
                  onClick={copyResponse}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-white"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy JSON'}
                </button>
              )}
            </div>

            <div className="font-mono text-[11px] max-h-[420px] overflow-y-auto overflow-x-auto text-emerald-300 bg-slate-950 p-4 rounded-lg border border-slate-800/80">
              {loading ? (
                <div className="flex items-center gap-2 text-slate-400 py-6">
                  <RefreshCw className="w-4 h-4 animate-spin text-blue-400" />
                  <span>Contacting Grimsky Readiness Express daemon...</span>
                </div>
              ) : responsePayload ? (
                <pre>{responsePayload}</pre>
              ) : (
                <span className="text-slate-500">
                  // Ready. Execute any endpoint on the left to view live response payload.
                </span>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 text-[10px] text-slate-500 font-mono flex items-center justify-between">
            <span>Grimsky Readiness API v7.0</span>
            <span>Security Model: Row-Level Security</span>
          </div>
        </div>
      </div>
    </div>
  );
};
