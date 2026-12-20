import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PlusCircle, FileText, Clock, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { STATUS_LABELS, type ComplaintSummary, type PaginatedResult } from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Badge, Button, Card, EmptyState, Skeleton, StatCard } from '../components/ui/primitives';
import { formatDate, severityBadgeClass, statusBadgeClass } from '../lib/utils';

export function CitizenDashboard() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['complaints', 'citizen-overview'],
    queryFn: () => apiRequest<PaginatedResult<ComplaintSummary>>('/api/complaints?pageSize=50'),
  });

  const items = data?.items ?? [];
  const total = data?.pagination.total ?? 0;
  const pending = items.filter((c) => ['SUBMITTED', 'AI_ANALYZED', 'ASSIGNED', 'NEEDS_INFO'].includes(c.status)).length;
  const inProgress = items.filter((c) => ['ACKNOWLEDGED', 'IN_PROGRESS'].includes(c.status)).length;
  const resolved = items.filter((c) => c.status === 'RESOLVED').length;

  return (
    <DashboardLayout
      title={`Welcome, ${user?.fullName.split(' ')[0] ?? 'Citizen'}`}
      subtitle="Track your submitted civic reports, AI triage insights, and resolution progress."
      actions={
        <Link to="/report">
          <Button variant="ai">
            <PlusCircle className="h-4 w-4" />
            Report an Issue
          </Button>
        </Link>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Total Submitted" value={isLoading ? '—' : total} icon={<FileText className="h-5 w-5" />} />
        <StatCard
          label="Pending Review"
          value={isLoading ? '—' : pending}
          icon={<AlertTriangle className="h-5 w-5" />}
          accentClass="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Under Progress"
          value={isLoading ? '—' : inProgress}
          icon={<Clock className="h-5 w-5" />}
          accentClass="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Resolved"
          value={isLoading ? '—' : resolved}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accentClass="bg-emerald-50 text-emerald-600"
        />
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#14263D]">Recent Complaints</h2>
            <p className="text-xs text-[#64748B]">Click any report to view AI analysis, timeline, and evidence.</p>
          </div>
          <Link to="/complaints" className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1">
            View all <ArrowRight className="h-3.5 w-3.5" />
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
            icon={<FileText className="h-6 w-6" />}
            title="No complaints reported yet"
            description="Spotted a pothole, broken streetlight, or water leak? Report it in under 2 minutes."
            action={
              <Link to="/report">
                <Button variant="navy">Report Your First Issue</Button>
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">ID</th>
                  <th className="text-left px-5 py-3 font-medium">Issue</th>
                  <th className="text-left px-5 py-3 font-medium">Location</th>
                  <th className="text-left px-5 py-3 font-medium">Priority</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Date</th>
                  <th className="text-right px-5 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.slice(0, 8).map((c) => (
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
                      <Link to={`/complaints/${c.id}`} className="text-xs font-semibold text-[#2563EB] hover:underline">
                        View details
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
