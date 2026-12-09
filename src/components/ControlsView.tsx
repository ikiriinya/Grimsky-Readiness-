import React, { useState, useEffect } from 'react';
import {
  Layers,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  X,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { Control, ControlStatus } from '../types/schema';
import { FRAMEWORKS } from '../data/complianceData';
import { useAuthSession } from '../context/AuthSessionContext';

interface ControlsViewProps {
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
  onNavigateToEvidence: (controlCode: string) => void;
}

export const ControlsView: React.FC<ControlsViewProps> = ({
  onAttemptRestrictedAction,
  onNavigateToEvidence,
}) => {
  const { perspective, backendRole, currentOrg, fetchApi } = useAuthSession();
  const [controls, setControls] = useState<Control[]>([]);
  const [loading, setLoading] = useState(true);
  const [mutatingControlId, setMutatingControlId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFramework, setSelectedFramework] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [activeModalControl, setActiveModalControl] = useState<Control | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const categories = [
    'ALL',
    'GOVERNANCE',
    'ACCESS_CONTROL',
    'DATA_PROTECTION',
    'CLOUD_SECURITY',
    'INCIDENT_RESPONSE',
    'VENDOR_RISK',
    'PEOPLE_HR',
    'AI_SAFETY',
  ];

  // Fetch controls from backend API on mount or when tenant changes
  const loadControlsFromApi = async () => {
    setLoading(true);
    try {
      const res = await fetchApi('/api/v1/controls');
      const data = await res.json();
      if (data.success && data.controls) {
        setControls(data.controls);
      }
    } catch (err) {
      console.error('Failed to load controls from backend API:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadControlsFromApi();
  }, [currentOrg.id, perspective]);

  // Mutate control status via PATCH /api/v1/controls/:id
  const handleStatusChangeClick = async (ctrl: Control, newStatus: ControlStatus) => {
    // Client-side quick RBAC check or let backend enforce
    if (perspective === 'STAFF' || perspective === 'AUDITOR') {
      onAttemptRestrictedAction(
        `Mutate Control Status (${ctrl.code.toUpperCase()} -> ${newStatus})`,
        'EDITOR',
        'CREATE POLICY "org_controls_update" ON public.organization_controls FOR UPDATE USING (has_org_role(organization_id, ARRAY[\'OWNER\', \'EDITOR\']))'
      );
      return;
    }

    setMutatingControlId(ctrl.id);
    setErrorMessage(null);
    try {
      const res = await fetchApi(`/api/v1/controls/${ctrl.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        onAttemptRestrictedAction(
          `Mutate Control Status (${ctrl.code.toUpperCase()})`,
          'EDITOR',
          data.policyTriggered || 'org_controls_update'
        );
      } else {
        // Optimistic / verified update
        setControls((prev) =>
          prev.map((c) => (c.id === ctrl.id ? { ...c, status: newStatus } : c))
        );
      }
    } catch (err: any) {
      setErrorMessage(`Network error updating control: ${err.message}`);
    } finally {
      setMutatingControlId(null);
    }
  };

  // Filtering
  const filteredControls = controls.filter((ctrl) => {
    const matchesSearch =
      ctrl.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ctrl.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ctrl.description.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory = selectedCategory === 'ALL' || ctrl.category === selectedCategory;

    const matchesFramework =
      selectedFramework === 'ALL' ||
      ctrl.mappings.some((m) => m.frameworkCode === selectedFramework);

    return matchesSearch && matchesCategory && matchesFramework;
  });

  return (
    <div className="space-y-6">
      {/* View Header */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                Live API: /api/v1/controls
              </span>
              <span className="text-xs text-slate-500 font-mono">
                {controls.length} Controls • PostgreSQL RLS Enforced
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-1">
              Dynamic Controls Matrix & Multi-Framework Mappings
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl mt-1">
              Test once, satisfy many: each control maps dynamically across 
              <span className="font-semibold text-slate-800"> SOC 2, ISO 27001, GDPR, HIPAA, PCI DSS, KDPA, and NIST CSF</span>.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadControlsFromApi}
              disabled={loading}
              className="p-2 text-slate-600 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded-lg text-xs font-mono transition-colors flex items-center gap-1.5"
              title="Refresh from REST API"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              <span className="hidden sm:inline">Refresh API</span>
            </button>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-mono">
              <span className="text-slate-500">Active:</span>
              <span className="font-bold text-[#00205b]">{perspective}</span>
              <span className="text-[10px] text-slate-400 font-mono">({backendRole})</span>
            </div>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search controls by code, title, or keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-600 focus:bg-white text-slate-900 placeholder-slate-400 font-sans"
            />
          </div>

          {/* Framework Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={selectedFramework}
              onChange={(e) => setSelectedFramework(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">All Frameworks (Global Mappings)</option>
              {FRAMEWORKS.map((fw) => (
                <option key={fw.code} value={fw.code}>
                  {fw.code} — {fw.name}
                </option>
              ))}
            </select>
          </div>

          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-blue-600"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-600 hover:text-rose-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Controls Grid */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
          <p className="text-xs font-mono">Fetching controls from /api/v1/controls with active JWT bearer token...</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredControls.map((ctrl) => {
            const isMutating = mutatingControlId === ctrl.id;
            return (
              <div
                key={ctrl.id}
                className="bg-white rounded-xl border border-slate-200/80 shadow-xs hover:border-blue-400/80 transition-all p-5 space-y-4"
              >
                {/* Top row: Code, Category, Status, Cadence */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[#00205b] text-white">
                      {ctrl.code.toUpperCase()}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 font-mono">
                      {ctrl.category.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] text-slate-400">•</span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Cadence: <span className="font-mono text-slate-700">{ctrl.suggestedCadence}</span>
                    </span>
                  </div>

                  {/* Status Mutation Buttons */}
                  <div className="flex items-center gap-2">
                    <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                      <button
                        onClick={() => handleStatusChangeClick(ctrl, 'IMPLEMENTED')}
                        disabled={isMutating}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                          ctrl.status === 'IMPLEMENTED'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Implemented
                      </button>
                      <button
                        onClick={() => handleStatusChangeClick(ctrl, 'IN_PROGRESS')}
                        disabled={isMutating}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                          ctrl.status === 'IN_PROGRESS'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        In Progress
                      </button>
                      <button
                        onClick={() => handleStatusChangeClick(ctrl, 'NOT_STARTED')}
                        disabled={isMutating}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                          ctrl.status === 'NOT_STARTED'
                            ? 'bg-slate-700 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Not Started
                      </button>
                    </div>
                  </div>
                </div>

                {/* Title & Description */}
                <div>
                  <h3 className="text-base font-bold text-slate-900">{ctrl.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{ctrl.description}</p>
                </div>

                {/* Dynamic Framework Badges */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 font-medium mr-1">
                      Cross-Framework Mappings:
                    </span>
                    {ctrl.mappings.map((m, idx) => (
                      <span
                        key={idx}
                        title={`${m.requirementTitle} (Confidence: ${m.confidence * 100}%)`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-800 border border-slate-200 transition-colors"
                      >
                        <span className="font-bold text-[#00205b]">{m.frameworkCode}</span>
                        <span className="text-slate-400">/</span>
                        <span>{m.clauseSection}</span>
                      </span>
                    ))}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => onNavigateToEvidence(ctrl.code)}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 font-mono"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      S3 Evidence ({ctrl.evidenceCount || 0})
                    </button>
                    <button
                      onClick={() => setActiveModalControl(ctrl)}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                    >
                      Full Details <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Control Detail / Cross-Mapping Modal */}
      {activeModalControl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-3xl w-full overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-[#00205b] text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-500/30 border border-blue-400/40 text-blue-200">
                  {activeModalControl.code.toUpperCase()}
                </span>
                <div>
                  <h3 className="font-bold text-base text-white">
                    {activeModalControl.title}
                  </h3>
                  <p className="text-xs text-blue-200">
                    Category: {activeModalControl.category.replace('_', ' ')} • Owner: {activeModalControl.ownerName}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveModalControl(null)}
                className="text-blue-300 hover:text-white p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
              <div>
                <h4 className="font-semibold text-slate-900 uppercase tracking-wider text-[11px] mb-1">
                  Control Description & Scope
                </h4>
                <p className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
                  {activeModalControl.description}
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 uppercase tracking-wider text-[11px] mb-1">
                  Auditor Test Procedure
                </h4>
                <div className="bg-blue-50/50 p-3 rounded-lg border border-blue-100 text-slate-800 leading-relaxed font-mono text-[11px]">
                  {activeModalControl.testProcedure}
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 uppercase tracking-wider text-[11px] mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Mapped Framework Clauses ({activeModalControl.mappings.length} Frameworks)
                </h4>
                <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100">
                  {activeModalControl.mappings.map((m, idx) => (
                    <div key={idx} className="p-3 hover:bg-slate-50 flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#00205b] font-mono text-xs">
                            {m.frameworkCode}
                          </span>
                          <span className="font-mono text-xs text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                            Clause {m.clauseSection}
                          </span>
                        </div>
                        <p className="font-medium text-slate-900 text-xs mt-1">
                          {m.requirementTitle}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        {m.confidence * 100}% Direct
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-slate-900 text-slate-200 p-3.5 rounded-lg border border-slate-800 space-y-1 font-mono text-[11px]">
                <p className="text-teal-400 font-semibold">
                  Canonical S3 Key Path for Evidence:
                </p>
                <code className="text-slate-300 block truncate">
                  {currentOrg.id}/controls/{activeModalControl.id}/{activeModalControl.code}_evidence.pdf
                </code>
              </div>
            </div>

            <div className="bg-slate-50 border-t border-slate-200 p-4 px-6 flex justify-end">
              <button
                onClick={() => setActiveModalControl(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
