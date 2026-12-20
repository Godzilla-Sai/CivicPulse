import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, FileText, ArrowRight, BarChart3 } from 'lucide-react';
import { STATUS_LABELS, type AnalyticsOverview, type ComplaintSummary, type PaginatedResult } from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Badge, Button, Card, EmptyState, Skeleton, StatCard } from '../components/ui/primitives';
import { formatDate, severityBadgeClass, statusBadgeClass } from '../lib/utils';

export function AuthorityDashboard() {
  const { user } = useAuth();
  const { data: overview } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => apiRequest<AnalyticsOverview>('/api/analytics/overview'),
  });
  const { data: listData, isLoading } = useQuery({
    queryKey: ['complaints', 'authority-queue'],
    queryFn: () =>
      apiRequest<PaginatedResult<ComplaintSummary>>('/api/complaints?sortBy=priority_score&sortOrder=desc&pageSize=12'),
  });

  const items = listData?.items ?? [];
  const newAssigned = items.filter((c) => c.status === 'ASSIGNED').length;

  return (
    <DashboardLayout
      title={user?.departmentName ? `${user.departmentName} Operations` : 'Authority Dashboard'}
      subtitle="Prioritized complaints assigned to your department for inspection and resolution."
      actions={
        <Link to="/analytics">
          <Button variant="outline">
            <BarChart3 className="h-4 w-4" />
            Department Analytics
          </Button>
        </Link>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <StatCard label="Assigned Total" value={overview?.totalComplaints ?? '—'} icon={<FileText className="h-5 w-5" />} />
        <StatCard label="New Assigned" value={newAssigned} icon={<Clock className="h-5 w-5" />} accentClass="bg-sky-50 text-sky-600" />
        <StatCard label="High Priority" value={overview?.highPriorityComplaints ?? '—'} icon={<AlertTriangle className="h-5 w-5" />} accentClass="bg-orange-50 text-[#F58220]" />
        <StatCard label="In Progress" value={overview?.inProgressComplaints ?? '—'} icon={<Clock className="h-5 w-5" />} accentClass="bg-indigo-50 text-indigo-600" />
        <StatCard label="Resolved" value={overview?.resolvedComplaints ?? '—'} icon={<CheckCircle2 className="h-5 w-5" />} accentClass="bg-emerald-50 text-emerald-600" />
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#14263D]">Priority Action Queue</h2>
            <p className="text-xs text-[#64748B]">Sorted highest AI priority first. Click any record to accept, update, or resolve.</p>
          </div>
          <Link to="/complaints" className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1">
            Full queue <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {isLoading ? (
          <div className="p-5 space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-6 w-6" />}
            title="Queue is clear"
            description="No complaints are currently assigned to your department."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">ID</th>
                  <th className="text-left px-5 py-3 font-medium">Complaint</th>
                  <th className="text-left px-5 py-3 font-medium">Location</th>
                  <th className="text-left px-5 py-3 font-medium">AI Priority</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Date</th>
                  <th className="text-right px-5 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5 civic-mono text-xs font-semibold text-[#14263D] whitespace-nowrap">{c.id}</td>
                    <td className="px-5 py-3.5 max-w-[260px]">
                      <p className="font-medium text-[#172033] truncate">{c.title}</p>
                      <p className="text-xs text-[#64748B]">{c.category}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#64748B] whitespace-nowrap">{c.locality}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge className={severityBadgeClass(c.severityLevel)}>
                        {c.severityLevel} · {c.priorityOverride ?? c.priorityScore}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge className={statusBadgeClass(c.status)}>{STATUS_LABELS[c.status]}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#64748B] whitespace-nowrap">{formatDate(c.createdAt)}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <Link to={`/complaints/${c.id}`}>
                        <Button variant="outline" size="sm">Manage</Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </DashboardLayout>
  );
}
