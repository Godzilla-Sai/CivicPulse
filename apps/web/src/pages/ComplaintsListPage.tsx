import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileText, PlusCircle, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  SEVERITY_LEVELS,
  STATUS_LABELS,
  type ComplaintSummary,
  type PaginatedResult,
} from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '../components/ui/primitives';
import { formatDate, severityBadgeClass, statusBadgeClass } from '../lib/utils';

export function ComplaintsListPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();

  const [search, setSearch] = useState(params.get('search') ?? '');
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [sortBy, setSortBy] = useState<'created_at' | 'priority_score' | 'status'>('created_at');
  const [page, setPage] = useState(1);

  const queryString = new URLSearchParams({
    page: String(page),
    pageSize: '12',
    sortBy,
    sortOrder: 'desc',
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(category ? { category } : {}),
    ...(severity ? { severity } : {}),
    ...(status ? { status } : {}),
  }).toString();

  const { data, isLoading } = useQuery({
    queryKey: ['complaints', 'list', queryString],
    queryFn: () => apiRequest<PaginatedResult<ComplaintSummary>>(`/api/complaints?${queryString}`),
  });

  const title =
    user?.role === 'ADMIN'
      ? 'All Complaints'
      : user?.role === 'AUTHORITY'
        ? 'Assigned Complaints'
        : 'My Complaints';

  const items = data?.items ?? [];
  const pagination = data?.pagination;

  return (
    <DashboardLayout
      title={title}
      subtitle="Search, filter, sort, and inspect civic reports with live priority scores."
      actions={
        user?.role === 'CITIZEN' ? (
          <Link to="/report">
            <Button variant="ai">
              <PlusCircle className="h-4 w-4" />
              Report Issue
            </Button>
          </Link>
        ) : undefined
      }
    >
      <Card className="p-4 mb-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
            <Input
              className="pl-9"
              placeholder="Search ID, title, locality..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All Categories</option>
            {COMPLAINT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Select value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1); }}>
            <option value="">All Priorities</option>
            {SEVERITY_LEVELS.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All Statuses</option>
            {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
            <option value="created_at">Sort: Newest</option>
            <option value="priority_score">Sort: Priority</option>
            <option value="status">Sort: Status</option>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No complaints match your filters"
            description="Try clearing search criteria or selecting another status filter."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-[#64748B]">
                  <tr>
                    <th className="text-left px-5 py-3 font-medium">Complaint ID</th>
                    <th className="text-left px-5 py-3 font-medium">Title &amp; Category</th>
                    <th className="text-left px-5 py-3 font-medium">Location</th>
                    <th className="text-left px-5 py-3 font-medium">AI Priority</th>
                    <th className="text-left px-5 py-3 font-medium">Department</th>
                    <th className="text-left px-5 py-3 font-medium">Status</th>
                    <th className="text-left px-5 py-3 font-medium">Submitted</th>
                    <th className="text-right px-5 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5 civic-mono text-xs font-semibold text-[#14263D] whitespace-nowrap">
                        {c.id}
                        {c.duplicateCount > 0 && (
                          <span className="ml-1.5 text-[10px] font-sans bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                            Dup?
                          </span>
                        )}
                      </td>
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
                      <td className="px-5 py-3.5 text-xs text-[#172033] whitespace-nowrap">
                        {c.departmentName ?? <span className="text-slate-400">Unassigned</span>}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <Badge className={statusBadgeClass(c.status)}>{STATUS_LABELS[c.status]}</Badge>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#64748B] whitespace-nowrap">{formatDate(c.createdAt)}</td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <Link to={`/complaints/${c.id}`} className="text-xs font-semibold text-[#2563EB] hover:underline">
                          Open →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination && pagination.totalPages > 1 && (
              <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
                <span>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" /> Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </DashboardLayout>
  );
}
