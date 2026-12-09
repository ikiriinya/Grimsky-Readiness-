import React, { useState, useEffect } from 'react';
import {
  Activity,
  Play,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import { TelemetryCheck } from '../types/schema';
import { useAuthSession } from '../context/AuthSessionContext';

interface MonitoringViewProps {
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
}

export const MonitoringView: React.FC<MonitoringViewProps> = ({
  onAttemptRestrictedAction,
}) => {
  const { perspective, backendRole, currentOrg, fetchApi } = useAuthSession();
  const [telemetry, setTelemetry] = useState<TelemetryCheck[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningCheckId, setRunningCheckId] = useState<string | null>(null);
  const [selectedPayloadCheck, setSelectedPayloadCheck] = useState<TelemetryCheck | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const loadTelemetryFromApi = async () => {
    setLoading(true);
    try {
      const res = await fetchApi('/api/v1/telemetry');
      const data = await res.json();
      if (data.success && data.checks) {
        setTelemetry(data.checks);
      }
    } catch (err) {
      console.error('Failed to load telemetry from API:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTelemetryFromApi();
  }, [currentOrg.id, perspective]);

  const handleRunSync = async (provider: string) => {
    if (perspective === 'STAFF' || perspective === 'AUDITOR') {
      onAttemptRestrictedAction(
        `Trigger Live Telemetry Daemon (${provider})`,
        'EDITOR',
        'CREATE POLICY "telemetry_execute_owner_editor" ON public.automated_telemetry_checks FOR UPDATE USING (has_org_role(organization_id, ARRAY[\'OWNER\', \'EDITOR\']))'
      );
      return;
    }

    setRunningCheckId(provider);
    setSyncError(null);
    try {
      const connectorMap: Record<string, string> = {
        'GOOGLE_WORKSPACE': 'GOOGLE_WORKSPACE',
        'AWS': 'AWS',
        'GITHUB': 'GITHUB',
        'MDM_FLEET': 'AWS',
      };
      const connector = connectorMap[provider] || 'AWS';

      const res = await fetchApi('/api/v1/telemetry/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: currentOrg.id,
          connectors: [connector],
          forceFullScan: true,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        onAttemptRestrictedAction(
          `Trigger Telemetry Worker (${provider})`,
          'EDITOR',
          data.policyTriggered || 'integrations_write_owner_only'
        );
      } else {
        setSyncStatus(`Synced ${connector} telemetry: checks passing.`);
        setTimeout(() => setSyncStatus(null), 3500);
        await loadTelemetryFromApi();
      }
    } catch (err: any) {
      setSyncError(`Telemetry sync error: ${err.message}`);
    } finally {
      setRunningCheckId(null);
    }
  };

  const integrations = [
    { name: 'Google Workspace', provider: 'GOOGLE_WORKSPACE', status: 'CONNECTED', lastSync: '12m ago', activeChecks: 1 },
    { name: 'Amazon Web Services', provider: 'AWS', status: 'CONNECTED', lastSync: '8m ago', activeChecks: 2 },
    { name: 'GitHub Enterprise', provider: 'GITHUB', status: 'CONNECTED', lastSync: '4m ago', activeChecks: 1 },
    { name: 'Fleet MDM & Jamf', provider: 'MDM_FLEET', status: 'CONNECTED', lastSync: '22m ago', activeChecks: 1 },
    { name: 'Okta Identity Cloud', provider: 'OKTA', status: 'STANDBY', lastSync: '1h ago', activeChecks: 0 },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                Live Telemetry API: /api/v1/telemetry
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Continuous Monitoring Workers
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Cloud, Identity & Infrastructure Telemetry
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Grimsky Readiness continuously polls identity providers, cloud infrastructure, and Git repositories 
              via background workers to automatically satisfy continuous audit requirements.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Daemon Active
            </span>
          </div>
        </div>
      </div>

      {syncStatus && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {syncStatus}
        </div>
      )}

      {syncError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{syncError}</span>
          </div>
          <button onClick={() => setSyncError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Connected Integrations Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {integrations.map((intg) => (
          <div
            key={intg.provider}
            className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase font-bold text-[#00205b]">
                {intg.provider.replace('_', ' ')}
              </span>
              <span
                className={`w-2 h-2 rounded-full ${
                  intg.status === 'CONNECTED' ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>
            <h3 className="text-xs font-bold text-slate-900">{intg.name}</h3>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-mono">
              <span>{intg.activeChecks} active checks</span>
              <span>{intg.lastSync}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Automated Telemetry Checks Table */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-indigo-600 mx-auto" />
          <p className="text-xs font-mono">Loading telemetry state from /api/v1/telemetry...</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 px-6 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-600" />
              Active Continuous Monitoring Checks ({telemetry.length})
            </h2>
            <button
              onClick={loadTelemetryFromApi}
              className="text-xs font-mono text-slate-500 hover:text-indigo-700 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {telemetry.map((chk) => {
              const isRunning = runningCheckId === chk.integrationProvider;
              return (
                <div
                  key={chk.id}
                  className="p-4 px-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">
                      {chk.lastStatus === 'PASS' && (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      )}
                      {chk.lastStatus === 'WARN' && (
                        <AlertTriangle className="w-5 h-5 text-amber-600" />
                      )}
                      {chk.lastStatus === 'FAIL' && (
                        <XCircle className="w-5 h-5 text-red-600" />
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-bold text-slate-900">{chk.checkName}</h3>
                        <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#00205b] border border-blue-200">
                          {chk.controlCode.toUpperCase()}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          ({chk.integrationProvider})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 max-w-xl">
                        {chk.description}
                      </p>
                      {chk.failureReason && (
                        <p className="text-xs text-amber-700 bg-amber-50 px-2 py-1 rounded mt-1 font-mono">
                          Warning: {chk.failureReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 self-end md:self-center">
                    <div className="text-right">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                          chk.lastStatus === 'PASS'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {chk.lastStatus}
                      </span>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        Schedule: {chk.cronSchedule} • {chk.durationMs}ms
                      </p>
                    </div>

                    <button
                      onClick={() => setSelectedPayloadCheck(chk)}
                      className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg text-xs font-mono transition-colors"
                      title="View Telemetry JSON"
                    >
                      <Terminal className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handleRunSync(chk.integrationProvider)}
                      disabled={isRunning}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#00205b] hover:bg-[#001740] disabled:bg-slate-300 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
                      {isRunning ? 'Probing Cloud...' : 'Run Worker'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Raw Payload Inspector Modal */}
      {selectedPayloadCheck && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden">
            <div className="bg-slate-900 text-white p-4 px-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <h3 className="font-bold text-sm">
                  Telemetry Evidence Payload — {selectedPayloadCheck.checkName}
                </h3>
              </div>
              <button
                onClick={() => setSelectedPayloadCheck(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-3 text-xs">
              <div className="flex justify-between text-slate-500 font-mono">
                <span>Check ID: {selectedPayloadCheck.id}</span>
                <span>Latency: {selectedPayloadCheck.durationMs}ms</span>
              </div>

              <div className="bg-slate-900 text-emerald-300 font-mono text-[11px] p-4 rounded-lg overflow-x-auto border border-slate-800">
                <pre>{JSON.stringify(JSON.parse(selectedPayloadCheck.payloadSummary), null, 2)}</pre>
              </div>

              <p className="text-xs text-slate-500">
                This raw JSON telemetry snapshot is cryptographically signed and stored into the S3 evidence locker as persistent proof of control effectiveness.
              </p>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  onClick={() => setSelectedPayloadCheck(null)}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold"
                >
                  Close Payload Inspector
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
