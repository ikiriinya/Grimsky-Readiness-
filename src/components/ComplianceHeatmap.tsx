// ==============================================================================
// GRIMSKY READINESS — Departmental Compliance Heatmap & Status Distribution
// Component: ComplianceHeatmap.tsx
// Visualizations: Recharts Composed Chart (Stacked Distribution & Readiness Score),
//                 Interactive Heatmap Matrix Grid, and Departmental Drill-Down
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  Layers,
  Grid3X3,
  BarChart3,
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ChevronRight,
  Info,
  Building,
  Filter,
  Download,
} from 'lucide-react';
import { Control, ControlStatus, ControlCategory } from '../types/schema';

export interface ComplianceHeatmapProps {
  controls: Control[];
  onNavigateToControls?: (category?: string) => void;
  onExportPdf?: () => void;
}

interface DepartmentDefinition {
  id: string;
  name: string;
  shortName: string;
  code: string;
  lead: string;
  description: string;
  categories: ControlCategory[];
}

const DEPARTMENTS: DepartmentDefinition[] = [
  {
    id: 'gov-legal',
    name: 'Governance, Legal & Risk',
    shortName: 'Governance',
    code: 'GOV',
    lead: 'Executive Compliance & Legal',
    description: 'Board charters, compliance policies, annual risk assessment & regulatory interface',
    categories: ['GOVERNANCE', 'RISK_ASSESSMENT'],
  },
  {
    id: 'eng-infra',
    name: 'Engineering & Cloud',
    shortName: 'Engineering',
    code: 'ENG',
    lead: 'Cloud Infrastructure & DevOps',
    description: 'AWS root MFA, least-privilege IAM, S3 bucket encryption & CI/CD pipeline integrity',
    categories: ['CLOUD_SECURITY', 'OPERATIONS_INFRA'],
  },
  {
    id: 'secops-iam',
    name: 'SecOps & Identity Access',
    shortName: 'SecOps',
    code: 'SEC',
    lead: 'Information Security & Identity',
    description: '2SV/MFA enforcement, perimeter security, CIRP tabletop simulations & audit trails',
    categories: ['ACCESS_CONTROL', 'INCIDENT_RESPONSE', 'CIS_CRITICAL'],
  },
  {
    id: 'data-privacy',
    name: 'Data Privacy & Cryptography',
    shortName: 'Data Privacy',
    code: 'DAT',
    lead: 'Data Protection Officer (DPO)',
    description: 'TLS 1.3 transit encryption, AES-256 rest encryption & GDPR/KDPA cross-border records',
    categories: ['DATA_PROTECTION'],
  },
  {
    id: 'ai-product',
    name: 'Product & AI Engineering',
    shortName: 'AI Safety',
    code: 'AI',
    lead: 'AI Safety & Product Ops',
    description: 'LLM training data provenance, prompt injection mitigation, red-teaming logs & model cards',
    categories: ['AI_SAFETY'],
  },
  {
    id: 'people-hr',
    name: 'People Operations & HR',
    shortName: 'People Ops',
    code: 'PPL',
    lead: 'People Operations & People Team',
    description: 'Pre-hire background checks, confidentiality agreements & security awareness training',
    categories: ['PEOPLE_HR'],
  },
  {
    id: 'vendor-procure',
    name: 'Procurement & Vendor Risk',
    shortName: 'Vendor Risk',
    code: 'VEN',
    lead: 'Procurement & Vendor Management',
    description: 'Third-party SOC 2/ISO certifications, DPA execution & supplier security tiering',
    categories: ['VENDOR_RISK'],
  },
];

export const ComplianceHeatmap: React.FC<ComplianceHeatmapProps> = ({
  controls,
  onNavigateToControls,
  onExportPdf,
}) => {
  const [activeView, setActiveView] = useState<'CHART' | 'HEATMAP' | 'CARDS'>('CHART');
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<ControlStatus | 'ALL'>('ALL');

  // Compute departmental statistics
  const departmentStats = useMemo(() => {
    return DEPARTMENTS.map((dept) => {
      // Find all controls belonging to this department
      const deptControls = controls.filter((c) =>
        dept.categories.includes(c.category)
      );

      const implemented = deptControls.filter((c) => c.status === 'IMPLEMENTED').length;
      const inProgress = deptControls.filter((c) => c.status === 'IN_PROGRESS').length;
      const notStarted = deptControls.filter((c) => c.status === 'NOT_STARTED').length;
      const notApplicable = deptControls.filter((c) => c.status === 'EXCLUDED').length;
      const total = deptControls.length;

      // Readiness Rate % (Implemented / active applicable controls)
      const denominator = total - notApplicable;
      const readinessRate = denominator > 0 ? Math.round((implemented / denominator) * 100) : 0;

      // Risk score: Higher if notStarted or inProgress
      const riskScore = notStarted * 3 + inProgress * 1;

      return {
        ...dept,
        implemented,
        inProgress,
        notStarted,
        notApplicable,
        total,
        readinessRate,
        riskScore,
        controls: deptControls,
      };
    });
  }, [controls]);

  // Overall statistics
  const totalControls = controls.length;
  const totalImplemented = controls.filter((c) => c.status === 'IMPLEMENTED').length;
  const totalInProgress = controls.filter((c) => c.status === 'IN_PROGRESS').length;
  const totalGaps = controls.filter((c) => c.status === 'NOT_STARTED').length;

  // Selected department details (if any)
  const activeDepartment = useMemo(() => {
    if (!selectedDeptId) return null;
    return departmentStats.find((d) => d.id === selectedDeptId) || null;
  }, [selectedDeptId, departmentStats]);

  // Format data specifically for Recharts Bar & Line Composed Chart
  const chartData = useMemo(() => {
    return departmentStats.map((dept) => ({
      name: dept.shortName,
      fullName: dept.name,
      code: dept.code,
      id: dept.id,
      Implemented: dept.implemented,
      'In Progress': dept.inProgress,
      'Open Gaps': dept.notStarted,
      'Readiness Score': dept.readinessRate,
      total: dept.total,
    }));
  }, [departmentStats]);

  // Color helper based on percentage
  const getReadinessColor = (rate: number) => {
    if (rate >= 85) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (rate >= 60) return 'text-blue-700 bg-blue-50 border-blue-200';
    if (rate >= 40) return 'text-amber-700 bg-amber-50 border-amber-200';
    return 'text-rose-700 bg-rose-50 border-rose-200';
  };

  // Heatmap intensity generator for 2D cell
  const getHeatmapCellBg = (count: number, type: 'implemented' | 'inProgress' | 'notStarted') => {
    if (count === 0) return 'bg-slate-50 text-slate-400';
    if (type === 'implemented') {
      if (count >= 3) return 'bg-emerald-600 text-white font-bold';
      if (count === 2) return 'bg-emerald-500 text-white font-semibold';
      return 'bg-emerald-100 text-emerald-900 font-medium';
    }
    if (type === 'inProgress') {
      if (count >= 2) return 'bg-amber-500 text-white font-bold';
      return 'bg-amber-100 text-amber-900 font-medium';
    }
    // notStarted / Gap
    if (count >= 2) return 'bg-rose-600 text-white font-bold';
    return 'bg-rose-100 text-rose-900 font-medium';
  };

  // Custom Recharts Tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white p-3.5 rounded-lg shadow-xl border border-slate-800 text-xs font-sans max-w-xs space-y-2">
          <div className="border-b border-slate-800 pb-1.5 flex items-center justify-between gap-4">
            <span className="font-bold text-slate-100">{data.fullName}</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-blue-900/60 text-blue-300">
              {data.code}
            </span>
          </div>
          <div className="space-y-1 font-mono text-[11px]">
            <div className="flex justify-between items-center text-emerald-400">
              <span>Implemented (Compliant):</span>
              <span className="font-bold">{data.Implemented}</span>
            </div>
            <div className="flex justify-between items-center text-amber-400">
              <span>In Progress (Remediating):</span>
              <span className="font-bold">{data['In Progress']}</span>
            </div>
            <div className="flex justify-between items-center text-rose-400">
              <span>Open Gaps (Action Needed):</span>
              <span className="font-bold">{data['Open Gaps']}</span>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-[11px]">
            <span className="text-slate-400">Department Readiness:</span>
            <span className="font-bold text-emerald-400 font-mono">
              {data['Readiness Score']}%
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Header Strip with View Controls */}
      <div className="p-5 sm:p-6 border-b border-slate-100">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                Departmental Audit Posture
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {DEPARTMENTS.length} Organizational Domains
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#00205b]" />
              Compliance Heatmap & Status Distribution
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Cross-departmental audit readiness tracking control distribution across functional units. 
              Identifies high-performing operational units and exposes open compliance gaps before auditor review.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-auto">
            {onExportPdf && (
              <button
                onClick={onExportPdf}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#00205b] hover:bg-[#001740] text-white shadow-xs transition-colors"
                title="Export Department Heatmap & Metrics as PDF Report"
              >
                <Download className="w-3.5 h-3.5 text-blue-200" />
                <span>Export Audit PDF</span>
              </button>
            )}

            {/* View Mode Toggle Buttons */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                onClick={() => setActiveView('CHART')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  activeView === 'CHART'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
              <BarChart3 className="w-3.5 h-3.5 text-blue-700" />
              <span>Distribution Chart</span>
            </button>
            <button
              onClick={() => setActiveView('HEATMAP')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeView === 'HEATMAP'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5 text-indigo-700" />
              <span>Heatmap Grid</span>
            </button>
            <button
              onClick={() => setActiveView('CARDS')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeView === 'CARDS'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building className="w-3.5 h-3.5 text-emerald-700" />
              <span>Department Cards</span>
            </button>
          </div>
        </div>
      </div>

        {/* Quick KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/60">
            <span className="text-[11px] font-medium text-slate-500 block">Total Controls Monitored</span>
            <span className="text-xl font-bold text-slate-900 font-mono mt-0.5 block">{totalControls}</span>
          </div>
          <div className="p-3 bg-emerald-50/60 rounded-lg border border-emerald-200/60">
            <span className="text-[11px] font-medium text-emerald-800 block flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Implemented
            </span>
            <span className="text-xl font-bold text-emerald-900 font-mono mt-0.5 block">{totalImplemented}</span>
          </div>
          <div className="p-3 bg-amber-50/60 rounded-lg border border-amber-200/60">
            <span className="text-[11px] font-medium text-amber-800 block flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600" /> In Progress
            </span>
            <span className="text-xl font-bold text-amber-900 font-mono mt-0.5 block">{totalInProgress}</span>
          </div>
          <div className="p-3 bg-rose-50/60 rounded-lg border border-rose-200/60">
            <span className="text-[11px] font-medium text-rose-800 block flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> Open Audit Gaps
            </span>
            <span className="text-xl font-bold text-rose-900 font-mono mt-0.5 block">{totalGaps}</span>
          </div>
        </div>
      </div>

      {/* Main Content Area based on selected view mode */}
      <div className="p-5 sm:p-6">
        {/* VIEW 1: RECHARTS COMPOSED CHART */}
        {activeView === 'CHART' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-xs bg-[#10b981]" />
                <span>Implemented (Passing)</span>
                <span className="text-slate-300">|</span>
                <span className="w-3 h-3 rounded-xs bg-[#f59e0b]" />
                <span>In Progress</span>
                <span className="text-slate-300">|</span>
                <span className="w-3 h-3 rounded-xs bg-[#f43f5e]" />
                <span>Open Gaps</span>
                <span className="text-slate-300">|</span>
                <span className="inline-block w-4 h-0.5 bg-[#00205b]" />
                <span>Readiness Score (%)</span>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                Click any bar or label to inspect department
              </span>
            </div>

            <div className="h-[320px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 15, right: 30, left: -10, bottom: 25 }}
                  onClick={(state: any) => {
                    if (state && state.activePayload && state.activePayload.length) {
                      const deptId = state.activePayload[0].payload.id;
                      setSelectedDeptId((prev) => (prev === deptId ? null : deptId));
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#475569', fontSize: 11, fontFamily: 'IBM Plex Sans, sans-serif' }}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={45}
                  />
                  <YAxis
                    yAxisId="left"
                    allowDecimals={false}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                    label={{
                      value: 'Control Count',
                      angle: -90,
                      position: 'insideLeft',
                      fill: '#64748B',
                      fontSize: 10,
                      dy: 40,
                    }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fill: '#00205b', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                    unit="%"
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar
                    yAxisId="left"
                    dataKey="Implemented"
                    stackId="status"
                    fill="#10b981"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={48}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="In Progress"
                    stackId="status"
                    fill="#f59e0b"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={48}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="Open Gaps"
                    stackId="status"
                    fill="#f43f5e"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="Readiness Score"
                    stroke="#00205b"
                    strokeWidth={2.5}
                    dot={{ fill: '#00205b', stroke: '#ffffff', strokeWidth: 2, r: 4 }}
                    activeDot={{ r: 6, fill: '#00205b' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* VIEW 2: 2D HEATMAP MATRIX GRID */}
        {activeView === 'HEATMAP' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Heatmap Matrix: Control status density per functional unit</span>
              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> High Implementation
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 ml-2" /> In Remediation
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 ml-2" /> Open Gap
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4 font-mono">Department / Unit</th>
                    <th className="py-3 px-3 text-center">Implemented (Pass)</th>
                    <th className="py-3 px-3 text-center">In Progress</th>
                    <th className="py-3 px-3 text-center">Open Gaps</th>
                    <th className="py-3 px-3 text-center">Readiness %</th>
                    <th className="py-3 px-3 text-center">Risk Posture</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {departmentStats.map((dept) => {
                    const isSelected = selectedDeptId === dept.id;
                    return (
                      <tr
                        key={dept.id}
                        onClick={() => setSelectedDeptId((prev) => (prev === dept.id ? null : dept.id))}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 flex items-center gap-2">
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-bold">
                              {dept.code}
                            </span>
                            <span>{dept.name}</span>
                          </div>
                          <span className="text-[11px] text-slate-500 block truncate max-w-xs mt-0.5">
                            {dept.lead}
                          </span>
                        </td>

                        {/* Implemented Heat Cell */}
                        <td className="py-3 px-3 text-center">
                          <div
                            className={`inline-flex items-center justify-center w-10 h-8 rounded-md text-xs font-mono transition-transform hover:scale-105 ${getHeatmapCellBg(
                              dept.implemented,
                              'implemented'
                            )}`}
                          >
                            {dept.implemented}
                          </div>
                        </td>

                        {/* In Progress Heat Cell */}
                        <td className="py-3 px-3 text-center">
                          <div
                            className={`inline-flex items-center justify-center w-10 h-8 rounded-md text-xs font-mono transition-transform hover:scale-105 ${getHeatmapCellBg(
                              dept.inProgress,
                              'inProgress'
                            )}`}
                          >
                            {dept.inProgress}
                          </div>
                        </td>

                        {/* Open Gap Heat Cell */}
                        <td className="py-3 px-3 text-center">
                          <div
                            className={`inline-flex items-center justify-center w-10 h-8 rounded-md text-xs font-mono transition-transform hover:scale-105 ${getHeatmapCellBg(
                              dept.notStarted,
                              'notStarted'
                            )}`}
                          >
                            {dept.notStarted}
                          </div>
                        </td>

                        {/* Readiness Rate Progress */}
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-md text-xs font-mono font-bold border ${getReadinessColor(
                              dept.readinessRate
                            )}`}
                          >
                            {dept.readinessRate}%
                          </span>
                        </td>

                        {/* Risk Posture */}
                        <td className="py-3 px-3 text-center">
                          {dept.notStarted > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 font-mono">
                              <AlertTriangle className="w-3 h-3 text-rose-500" />
                              High Attention
                            </span>
                          ) : dept.inProgress > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 font-mono">
                              <Clock className="w-3 h-3 text-amber-500" />
                              In Review
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 font-mono">
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                              Audit-Ready
                            </span>
                          )}
                        </td>

                        {/* Action Column */}
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onNavigateToControls) {
                                onNavigateToControls(dept.categories[0]);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
                          >
                            <span>Inspect</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 3: DEPARTMENT CARDS GRID */}
        {activeView === 'CARDS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {departmentStats.map((dept) => {
              const isSelected = selectedDeptId === dept.id;
              return (
                <div
                  key={dept.id}
                  onClick={() => setSelectedDeptId((prev) => (prev === dept.id ? null : dept.id))}
                  className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                    isSelected
                      ? 'border-[#00205b] bg-blue-50/40 ring-2 ring-[#00205b]/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#00205b] px-2 py-0.5 rounded bg-blue-100/70 border border-blue-200">
                        {dept.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-mono font-bold border ${getReadinessColor(
                          dept.readinessRate
                        )}`}
                      >
                        {dept.readinessRate}% Ready
                      </span>
                    </div>

                    <h3 className="font-bold text-sm text-slate-900">{dept.name}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2">{dept.description}</p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex justify-between items-center text-slate-600 font-mono text-[11px]">
                      <span>Controls:</span>
                      <span>
                        <strong className="text-emerald-700">{dept.implemented}</strong> pass /{' '}
                        <strong className="text-amber-700">{dept.inProgress}</strong> active /{' '}
                        <strong className="text-rose-700">{dept.notStarted}</strong> gaps
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden flex">
                      <div
                        className="bg-emerald-500 h-2 transition-all duration-500"
                        style={{ width: `${(dept.implemented / (dept.total || 1)) * 100}%` }}
                      />
                      <div
                        className="bg-amber-500 h-2 transition-all duration-500"
                        style={{ width: `${(dept.inProgress / (dept.total || 1)) * 100}%` }}
                      />
                      <div
                        className="bg-rose-500 h-2 transition-all duration-500"
                        style={{ width: `${(dept.notStarted / (dept.total || 1)) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate max-w-[170px]">{dept.lead}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onNavigateToControls) {
                          onNavigateToControls(dept.categories[0]);
                        }
                      }}
                      className="font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-0.5"
                    >
                      View <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Selected Department Spotlight Drawer / Detail Panel */}
        {activeDepartment && (
          <div className="mt-6 p-4 sm:p-5 bg-slate-50 border border-blue-200 rounded-xl space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-900 text-white">
                  {activeDepartment.code}
                </span>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  {activeDepartment.name} — Departmental Controls Breakdown
                </h3>
              </div>
              <button
                onClick={() => setSelectedDeptId(null)}
                className="text-xs text-slate-500 hover:text-slate-800 underline self-start sm:self-auto"
              >
                Close Details
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-white rounded-lg border border-slate-200">
                <span className="text-slate-500 block text-[11px]">Department Lead:</span>
                <span className="font-semibold text-slate-800">{activeDepartment.lead}</span>
              </div>
              <div className="p-3 bg-white rounded-lg border border-slate-200">
                <span className="text-slate-500 block text-[11px]">Audit Readiness:</span>
                <span className="font-bold text-emerald-700 font-mono text-sm">
                  {activeDepartment.readinessRate}% Ready
                </span>
              </div>
              <div className="p-3 bg-white rounded-lg border border-slate-200">
                <span className="text-slate-500 block text-[11px]">Assigned Framework Categories:</span>
                <span className="font-mono text-slate-800 text-[11px]">
                  {activeDepartment.categories.join(', ')}
                </span>
              </div>
            </div>

            {/* List of Controls in this Department */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600 font-semibold">
                <span>Associated Baseline Controls ({activeDepartment.controls.length}):</span>
                {onNavigateToControls && (
                  <button
                    onClick={() => onNavigateToControls(activeDepartment.categories[0])}
                    className="text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 font-semibold"
                  >
                    Open in Controls Matrix <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>

              {activeDepartment.controls.length === 0 ? (
                <div className="p-4 bg-white rounded-lg border border-slate-200 text-center text-xs text-slate-500">
                  No controls currently mapped to this departmental category in this tenant scope.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200 overflow-hidden">
                  {activeDepartment.controls.map((ctrl) => (
                    <div key={ctrl.id} className="p-3 flex items-center justify-between gap-4 text-xs">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold uppercase">
                            {ctrl.code}
                          </span>
                          <span className="font-semibold text-slate-900">{ctrl.title}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-1 max-w-xl">
                          {ctrl.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded font-bold ${
                            ctrl.status === 'IMPLEMENTED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ctrl.status === 'IN_PROGRESS'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {ctrl.status}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
                          {ctrl.evidenceCount} files
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Notes */}
      <div className="p-4 px-6 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            Departmental distribution automatically reconciles with continuous telemetry daemons & evidence lockers.
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          Source: OrganizationControl Table • Real-Time Recharts
        </span>
      </div>
    </div>
  );
};
