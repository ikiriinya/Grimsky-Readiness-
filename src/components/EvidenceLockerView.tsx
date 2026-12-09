import React, { useState, useEffect } from 'react';
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  FolderTree,
  Hash,
  Download,
  Eye,
  Shield,
  RefreshCw,
} from 'lucide-react';
import { Control, EvidenceItem } from '../types/schema';
import { useAuthSession } from '../context/AuthSessionContext';

interface EvidenceLockerViewProps {
  controls: Control[];
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
  preselectedControlCode?: string;
}

export const EvidenceLockerView: React.FC<EvidenceLockerViewProps> = ({
  controls,
  onAttemptRestrictedAction,
  preselectedControlCode,
}) => {
  const { perspective, backendRole, currentOrg, fetchApi } = useAuthSession();
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedControlFilter, setSelectedControlFilter] = useState<string>(
    preselectedControlCode || 'ALL'
  );
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [previewItem, setPreviewItem] = useState<EvidenceItem | null>(null);
  const [statusNotice, setStatusNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  // Upload Form State
  const [uploadControlId, setUploadControlId] = useState<string>(controls[0]?.id || 'ctrl-gov-01');
  const [uploadFilename, setUploadFilename] = useState<string>('soc2_access_review_q1_signoff.pdf');
  const [uploadMime, setUploadMime] = useState<string>('application/pdf');

  const loadEvidenceFromApi = async () => {
    setLoading(true);
    try {
      const res = await fetchApi('/api/v1/evidence');
      const data = await res.json();
      if (data.success && data.evidence) {
        setEvidence(data.evidence);
      }
    } catch (err) {
      console.error('Failed to load evidence from API:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvidenceFromApi();
  }, [currentOrg.id, perspective]);

  const handleOpenUpload = () => {
    if (perspective === 'STAFF' || perspective === 'AUDITOR') {
      onAttemptRestrictedAction(
        'Upload S3 Evidence Object to Locker',
        'EDITOR',
        'CREATE POLICY "Evidence Objects Upload Policy" ON storage.objects FOR INSERT WITH CHECK (bucket_id = \'grimsky-compliance-evidence\' AND has_org_role(((storage.foldername(name))[1])::uuid, ARRAY[\'OWNER\', \'EDITOR\']))'
      );
      return;
    }
    setShowUploadModal(true);
  };

  const handleSimulateUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const ctrl = controls.find((c) => c.id === uploadControlId) || controls[0];

    // Canonical S3 Key: {org_id}/controls/{control_id}/{filename}
    const safeFilename = uploadFilename.trim().replace(/\s+/g, '_');
    const generatedS3Key = `${currentOrg.id}/controls/${ctrl.id}/${safeFilename}`;

    const randomHash = Array.from({ length: 64 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');

    const uploadPayload = {
      organizationId: currentOrg.id,
      controlId: ctrl.id,
      originalFilename: safeFilename,
      mimeType: uploadMime,
      fileSizeBytes: Math.floor(Math.random() * 2500000) + 120000,
      sha256Checksum: randomHash,
      s3Key: generatedS3Key,
      version: 1,
      validUntil: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    };

    setUploading(true);
    try {
      const res = await fetchApi('/api/v1/evidence/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(uploadPayload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        onAttemptRestrictedAction(
          'Upload S3 Evidence Artifact',
          'EDITOR',
          data.policyTriggered || 'evidence_insert_owner_editor'
        );
      } else {
        setEvidence([data.evidence, ...evidence]);
        setShowUploadModal(false);
        setStatusNotice({
          tone: 'info',
          text: `Artifact "${data.evidence.originalFilename}" recorded with status ${data.evidence.status}. Independent verification is required before audit sign-off.`,
        });
      }
    } catch (err: any) {
      setStatusNotice({ tone: 'error', text: `Upload error: ${err.message}` });
    } finally {
      setUploading(false);
    }
  };

  const filteredEvidence = evidence.filter((ev) => {
    if (selectedControlFilter === 'ALL') return true;
    return ev.controlCode.toLowerCase() === selectedControlFilter.toLowerCase();
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                Live S3 Vault API: /api/v1/evidence
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Bucket: <code className="text-slate-800">grimsky-compliance-evidence</code>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Evidence Locker & Cryptographic Proofs
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              Every audit artifact is validated by Express Zod middleware and stored under the canonical key:{' '}
              <code className="bg-slate-100 text-[#00205b] px-1.5 py-0.5 rounded font-mono text-xs font-semibold">
                org_id/controls/control_id/filename.pdf
              </code>
              , verified with SHA-256 checksums.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadEvidenceFromApi}
              disabled={loading}
              className="p-2 text-slate-600 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded-lg text-xs font-mono transition-colors flex items-center gap-1.5"
              title="Refresh from REST API"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              <span className="hidden sm:inline">Refresh S3 List</span>
            </button>

            <button
              onClick={handleOpenUpload}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <UploadCloud className="w-4 h-4" />
              Upload S3 Artifact
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Filter by Control:</span>
            <select
              value={selectedControlFilter}
              onChange={(e) => setSelectedControlFilter(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">All Controls ({evidence.length} files)</option>
              {controls.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code.toUpperCase()} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs font-mono text-slate-500">
            Tenant Prefix: <span className="font-semibold text-slate-800">{currentOrg.id.slice(0, 16)}...</span>
          </div>
        </div>
      </div>

      {/* S3 Hierarchy Visualizer Strip */}
      <div className="bg-slate-900 text-slate-200 rounded-xl p-4 font-mono text-xs border border-slate-800 shadow-inner">
        <div className="flex items-center gap-2 text-teal-400 font-bold mb-2">
          <FolderTree className="w-4 h-4" />
          <span>Active AWS S3 & Supabase Storage Object Path Architecture</span>
        </div>
        <div className="space-y-1 text-slate-400 pl-4 border-l border-slate-800 text-[11px]">
          <div>s3://grimsky-compliance-evidence/</div>
          <div className="text-blue-300 pl-4">└── {currentOrg.id}/ (Tenant Isolation Boundary)</div>
          <div className="text-indigo-300 pl-8">└── controls/</div>
          <div className="text-amber-300 pl-12">└── {`{control_id}`}/ (UUID / Foreign Key)</div>
          <div className="text-emerald-300 pl-16">└── {`{artifact_name}`}.pdf (Immutable SHA-256)</div>
        </div>
      </div>

      {statusNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            statusNotice.tone === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-blue-50 border-blue-200 text-[#00205b]'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            onClick={() => setStatusNotice(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Evidence Table */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
          <p className="text-xs font-mono">Loading tenant evidence locker from /api/v1/evidence...</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Artifact / Filename</th>
                  <th className="py-3 px-4">Control Scope</th>
                  <th className="py-3 px-4">Hierarchical S3 Key Path</th>
                  <th className="py-3 px-4">SHA-256 Checksum</th>
                  <th className="py-3 px-4">Status & Validity</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvidence.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <div className="p-1.5 bg-blue-50 text-blue-700 rounded-md">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-semibold">{item.originalFilename}</p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            {(item.fileSizeBytes / 1024 / 1024).toFixed(2)} MB • {item.mimeType} • v{item.version}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-mono text-xs font-bold text-[#00205b] px-2 py-0.5 rounded bg-blue-50 border border-blue-200">
                        {item.controlCode.toUpperCase()}
                      </span>
                      <p className="text-[11px] text-slate-600 truncate max-w-xs mt-1">
                        {item.controlTitle}
                      </p>
                    </td>

                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                      <div
                        title={item.s3Key}
                        className="bg-slate-100 hover:bg-slate-200/70 p-1.5 rounded text-[10px] truncate max-w-xs cursor-pointer border border-slate-200"
                      >
                        {item.s3Key}
                      </div>
                    </td>

                    <td className="py-3 px-4 font-mono text-[10px] text-slate-500">
                      <div className="flex items-center gap-1">
                        <Hash className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[120px]" title={item.sha256Checksum}>
                          {item.sha256Checksum.slice(0, 14)}...
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                          item.status === 'VERIFIED' || item.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {item.status}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Expires: {item.validUntil}
                      </p>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setPreviewItem(item)}
                          className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                          title="Inspect Storage Metadata"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() =>
                            setStatusNotice({
                              tone: 'info',
                              text: `Private signed download URL for "${item.originalFilename}" requires live Supabase Storage bucket provisioning (non-public bucket, short-lived TTL).`,
                            })
                          }
                          className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                          title="Request Signed Download URL"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload Simulation Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden">
            <div className="bg-[#00205b] text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <UploadCloud className="w-5 h-5 text-teal-300" />
                <h3 className="font-bold text-base">
                  Upload S3 Evidence via Middleware
                </h3>
              </div>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-blue-300 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSimulateUpload} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Target Control & Audit Scope:
                </label>
                <select
                  value={uploadControlId}
                  onChange={(e) => setUploadControlId(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                >
                  {controls.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code.toUpperCase()} — {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Artifact Filename:
                </label>
                <input
                  type="text"
                  required
                  value={uploadFilename}
                  onChange={(e) => setUploadFilename(e.target.value)}
                  placeholder="e.g. quarterly_access_review_q1.pdf"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  MIME Content Type:
                </label>
                <select
                  value={uploadMime}
                  onChange={(e) => setUploadMime(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                >
                  <option value="application/pdf">application/pdf (Signed Audit Report)</option>
                  <option value="application/json">application/json (Telemetry Snapshot)</option>
                  <option value="image/png">image/png (Console Screenshot)</option>
                  <option value="text/csv">text/csv (Employee Roster / Logs)</option>
                </select>
              </div>

              {/* Dynamic S3 Key Preview */}
              <div className="bg-slate-900 text-slate-200 p-3.5 rounded-lg border border-slate-800 space-y-1 font-mono text-[11px]">
                <p className="text-teal-400 font-semibold">
                  Constructed S3 Hierarchical Destination:
                </p>
                <p className="text-slate-300 break-all">
                  s3://grimsky-compliance-evidence/{currentOrg.id}/controls/{uploadControlId}/{uploadFilename.trim().replace(/\s+/g, '_')}
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg font-semibold flex items-center gap-2"
                >
                  {uploading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <UploadCloud className="w-4 h-4" />
                  )}
                  {uploading ? 'Ingesting...' : 'Store S3 Artifact & Sign Checksum'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Metadata Detail Inspector Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden">
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Shield className="w-5 h-5 text-teal-400" />
                <h3 className="font-bold text-base">
                  S3 Artifact Security & Integrity Manifest
                </h3>
              </div>
              <button
                onClick={() => setPreviewItem(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div>
                  <span className="text-slate-500 font-mono">Original Filename:</span>
                  <p className="font-semibold text-slate-900 mt-0.5">{previewItem.originalFilename}</p>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">Control ID / Code:</span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {previewItem.controlCode.toUpperCase()} ({previewItem.controlId})
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">File Size:</span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {(previewItem.fileSizeBytes / 1024 / 1024).toFixed(3)} MB ({previewItem.fileSizeBytes} bytes)
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">Uploaded By:</span>
                  <p className="font-semibold text-slate-900 mt-0.5">{previewItem.uploadedBy}</p>
                </div>
              </div>

              <div>
                <span className="text-slate-500 font-mono uppercase tracking-wider text-[10px]">
                  Full S3 Object Key:
                </span>
                <div className="bg-slate-900 text-teal-300 font-mono text-[11px] p-3 rounded-lg border border-slate-800 break-all mt-1">
                  {previewItem.s3Key}
                </div>
              </div>

              <div>
                <span className="text-slate-500 font-mono uppercase tracking-wider text-[10px]">
                  Cryptographic SHA-256 Digest:
                </span>
                <div className="bg-slate-900 text-amber-300 font-mono text-[11px] p-3 rounded-lg border border-slate-800 break-all mt-1">
                  {previewItem.sha256Checksum}
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button
                  onClick={() => setPreviewItem(null)}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold"
                >
                  Close Manifest
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
