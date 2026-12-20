import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Cpu,
  FileText,
  GitMerge,
  Users,
  ArrowRight,
  BarChart3,
} from 'lucide-react';
import { STATUS_LABELS, type AnalyticsOverview, type ComplaintSummary, type DepartmentStat, type PaginatedResult } from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Badge, Button, Card, Skeleton, StatCard } from '../components/ui/primitives';
import { formatDate, severityBadgeClass, statusBadgeClass } from '../lib/utils';

export function AdminDashboard() {
  const { data: overview, isLoading } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => apiRequest<AnalyticsOverview>('/api/analytics/overview'),
  });
  const { data: deptStats } = useQuery({
    queryKey: ['analytics', 'departments'],
    queryFn: () => apiRequest<{ items: DepartmentStat[] }>('/api/analytics/departments'),
  });
  const { data: recentData } = useQuery({
    queryKey: ['complaints', 'admin-recent'],
    queryFn: () => apiRequest<PaginatedResult<ComplaintSummary>>('/api/complaints?sortBy=priority_score&sortOrder=desc&pageSize=8'),
  });

  return (
    <DashboardLayout
      title="Civic Control Center"
      subtitle="System-wide monitoring across complaints, departments, AI triage, and duplicate reviews."
      actions={
        <Link to="/analytics">
          <Button variant="navy">
            <BarChart3 className="h-4 w-4" /> Open Analytics
          </Button>
        </Link>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <StatCard label="Total Complaints" value={isLoading ? '—' : (overview?.totalComplaints ?? 0)} icon={<FileText className="h-5 w-5" />} />
        <StatCard label="Open" value={isLoading ? '—' : (overview?.openComplaints ?? 0)} icon={<AlertTriangle className="h-5 w-5" />} accentClass="bg-amber-50 text-amber-600" />
        <StatCard label="High Priority" value={isLoading ? '—' : (overview?.highPriorityComplaints ?? 0)} icon={<AlertTriangle className="h-5 w-5" />} accentClass="bg-red-50 text-[#DC2626]" />
        <StatCard label="Resolved" value={isLoading ? '—' : (overview?.resolvedComplaints ?? 0)} icon={<CheckCircle2 className="h-5 w-5" />} accentClass="bg-emerald-50 text-emerald-600" />
        <StatCard label="Departments" value={isLoading ? '—' : (overview?.departmentCount ?? 0)} icon={<Building2 className="h-5 w-5" />} accentClass="bg-indigo-50 text-indigo-600" />
        <StatCard label="Citizens" value={isLoading ? '—' : (overview?.citizenCount ?? 0)} icon={<Users className="h-5 w-5" />} accentClass="bg-sky-50 text-sky-600" />
      </div>

      {/* Attention Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <Link to="/admin/duplicates" className="civic-card p-4 flex items-center justify-between hover:border-amber-400 transition-colors">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <GitMerge className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#14263D]">Duplicate Review Queue</p>
              <p className="text-xs text-[#64748B]">{overview?.pendingDuplicates ?? 0} pending human verification</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>

        <Link to="/admin/ai-monitor" className="civic-card p-4 flex items-center justify-between hover:border-orange-400 transition-colors">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-orange-50 text-[#F58220] flex items-center justify-center">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#14263D]">AI Processing Monitor</p>
              <p className="text-xs text-[#64748B]">
                {overview?.aiCompletedCount ?? 0} Workers AI · {overview?.aiFallbackCount ?? 0} Fallback · {overview?.aiFailedCount ?? 0} Failed
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Priority Complaints */}
        <Card className="lg:col-span-2 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#14263D]">Highest Priority Open Queue</h2>
            <Link to="/complaints" className="text-xs font-semibold text-[#2563EB] hover:underline">View all</Link>
          </div>
          <div className="overflow-x-auto">
            {!recentData ? (
              <div className="p-5 space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-[#64748B]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-medium">ID</th>
                    <th className="text-left px-4 py-2.5 font-medium">Issue</th>
                    <th className="text-left px-4 py-2.5 font-medium">Priority</th>
                    <th className="text-left px-4 py-2.5 font-medium">Status</th>
                    <th className="text-left px-4 py-2.5 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentData.items.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 civic-mono text-xs font-semibold">
                        <Link to={`/complaints/${c.id}`} className="text-[#2563EB] hover:underline">{c.id}</Link>
                      </td>
                      <td className="px-4 py-3 max-w-[220px]">
                        <p className="font-medium text-[#172033] truncate">{c.title}</p>
                        <p className="text-[11px] text-[#64748B]">{c.departmentName ?? 'Unassigned'} · {c.locality}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge className={severityBadgeClass(c.severityLevel)}>{c.priorityOverride ?? c.priorityScore}</Badge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge className={statusBadgeClass(c.status)}>{STATUS_LABELS[c.status]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">{formatDate(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>

        {/* Department Workloads */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#14263D]">Department Workloads</h2>
            <Link to="/admin/departments" className="text-xs font-semibold text-[#2563EB] hover:underline">Manage</Link>
          </div>
          <div className="space-y-4">
            {(deptStats?.items ?? []).map((d) => {
              const pct = d.total > 0 ? Math.round((d.resolved / d.total) * 100) : 0;
              return (
                <div key={d.departmentId}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#172033]">{d.departmentName}</span>
                    <span className="text-[#64748B]">{d.open} open · {d.resolved} done</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
