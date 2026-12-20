import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
  Legend,
} from 'recharts';
import { CheckCircle2, Clock, FileText, AlertTriangle } from 'lucide-react';
import type {
  AnalyticsOverview,
  CategoryStat,
  DepartmentStat,
  LocalityHotspot,
  PriorityStat,
  TrendPoint,
} from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Card, Skeleton, StatCard } from '../components/ui/primitives';

const PRIORITY_COLORS: Record<string, string> = {
  Critical: '#991b1b',
  High: '#F58220',
  Medium: '#D97706',
  Low: '#16A34A',
};

export function AnalyticsPage() {
  const { data: overview, isLoading } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => apiRequest<AnalyticsOverview>('/api/analytics/overview'),
  });
  const { data: categories } = useQuery({
    queryKey: ['analytics', 'categories'],
    queryFn: () => apiRequest<{ items: CategoryStat[] }>('/api/analytics/categories'),
  });
  const { data: priorities } = useQuery({
    queryKey: ['analytics', 'priorities'],
    queryFn: () => apiRequest<{ items: PriorityStat[] }>('/api/analytics/priorities'),
  });
  const { data: departments } = useQuery({
    queryKey: ['analytics', 'departments'],
    queryFn: () => apiRequest<{ items: DepartmentStat[] }>('/api/analytics/departments'),
  });
  const { data: trendData } = useQuery({
    queryKey: ['analytics', 'trends'],
    queryFn: () => apiRequest<{ trends: TrendPoint[]; hotspots: LocalityHotspot[] }>('/api/analytics/trends'),
  });

  const resolutionRate =
    overview && overview.totalComplaints > 0
      ? Math.round((overview.resolvedComplaints / overview.totalComplaints) * 100)
      : 0;

  return (
    <DashboardLayout
      title="Analytics Dashboard"
      subtitle="All metrics are calculated directly from live Cloudflare D1 complaint records."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Total Reports" value={isLoading ? '—' : (overview?.totalComplaints ?? 0)} icon={<FileText className="h-5 w-5" />} />
        <StatCard label="Open Backlog" value={isLoading ? '—' : (overview?.openComplaints ?? 0)} icon={<AlertTriangle className="h-5 w-5" />} accentClass="bg-amber-50 text-amber-600" />
        <StatCard label="Resolution Rate" value={`${resolutionRate}%`} sublabel={`${overview?.resolvedComplaints ?? 0} resolved`} icon={<CheckCircle2 className="h-5 w-5" />} accentClass="bg-emerald-50 text-emerald-600" />
        <StatCard label="Avg Resolution Time" value={`${overview?.avgResolutionHours ?? 0}h`} icon={<Clock className="h-5 w-5" />} accentClass="bg-blue-50 text-[#2563EB]" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <Card className="p-5">
          <h3 className="text-base font-semibold text-[#14263D] mb-4">Complaint Volume Over Time</h3>
          {!trendData ? (
            <Skeleton className="h-[260px] w-full" />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData.trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="submitted" stroke="#2563EB" strokeWidth={2.2} name="Submitted" />
                  <Line type="monotone" dataKey="resolved" stroke="#16A34A" strokeWidth={2.2} name="Resolved" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="text-base font-semibold text-[#14263D] mb-4">Complaints by Priority</h3>
          {!priorities ? (
            <Skeleton className="h-[260px] w-full" />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={priorities.items}
                    dataKey="count"
                    nameKey="severity"
                    cx="50%"
                    cy="50%"
                    outerRadius={88}
                    innerRadius={48}
                    paddingAngle={2}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {priorities.items.map((entry) => (
                      <Cell key={entry.severity} fill={PRIORITY_COLORS[entry.severity] ?? '#64748B'} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <Card className="p-5">
          <h3 className="text-base font-semibold text-[#14263D] mb-4">Complaints by Category</h3>
          {!categories ? (
            <Skeleton className="h-[280px] w-full" />
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categories.items} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis type="category" dataKey="category" width={135} tick={{ fontSize: 11, fill: '#172033' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="open" stackId="a" fill="#F58220" name="Open" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="resolved" stackId="a" fill="#16A34A" name="Resolved" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="text-base font-semibold text-[#14263D] mb-4">Department Performance</h3>
          {!departments ? (
            <Skeleton className="h-[280px] w-full" />
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departments.items}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="departmentName" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="open" fill="#2563EB" name="Open" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolved" fill="#16A34A" name="Resolved" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Frequently Reported Localities */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-[#14263D]">Frequently Reported Localities</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-[#64748B]">
              <tr>
                <th className="text-left px-5 py-3 font-medium">Locality</th>
                <th className="text-left px-5 py-3 font-medium">Total Reports</th>
                <th className="text-left px-5 py-3 font-medium">Open Reports</th>
                <th className="text-left px-5 py-3 font-medium">Avg Priority Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(trendData?.hotspots ?? []).map((h) => (
                <tr key={h.locality}>
                  <td className="px-5 py-3 font-medium text-[#172033]">{h.locality}</td>
                  <td className="px-5 py-3 tabular-nums">{h.count}</td>
                  <td className="px-5 py-3 tabular-nums text-amber-700 font-medium">{h.open}</td>
                  <td className="px-5 py-3 tabular-nums">{h.avgPriority}/100</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </DashboardLayout>
  );
}
