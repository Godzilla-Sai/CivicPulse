import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Check, X, Link2, Cpu, ShieldCheck } from 'lucide-react';
import {
  USER_ROLES,
  type AiAnalysis,
  type AuditLogItem,
  type Department,
  type DuplicateMatch,
  type DuplicateReviewStatus,
  type PaginatedResult,
  type UserRole,
  type UserSummary,
} from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Badge, Button, Card, Input, Select, Skeleton, Textarea } from '../components/ui/primitives';
import { useToast } from '../components/ui/toast';
import { formatDateTime, severityBadgeClass } from '../lib/utils';

export function AdminDepartmentsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiRequest<{ items: Department[] }>('/api/departments'),
  });

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/departments', {
        method: 'POST',
        json: { name, code, description, contactEmail: contactEmail || null },
      });
      toast('Department created', { kind: 'success' });
      setName('');
      setCode('');
      setDescription('');
      setContactEmail('');
      await qc.invalidateQueries({ queryKey: ['departments'] });
    } catch (err) {
      toast('Error creating department', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout title="Departments" subtitle="Create and monitor municipal departments and their active complaint loads.">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 content-start">
          {isLoading ? (
            <Skeleton className="h-32 w-full col-span-2" />
          ) : (
            (data?.items ?? []).map((dept) => (
              <Card key={dept.id} className="p-5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="civic-mono text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-[#2563EB]">{dept.code}</span>
                    <Badge className={dept.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}>
                      {dept.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <h3 className="text-base font-semibold text-[#14263D] mt-2">{dept.name}</h3>
                  <p className="text-xs text-[#64748B] mt-1">{dept.description}</p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
                  <span>{dept.openCount ?? 0} open · {dept.resolvedCount ?? 0} resolved</span>
                  {dept.contactEmail && <span className="truncate max-w-[140px]">{dept.contactEmail}</span>}
                </div>
              </Card>
            ))
          )}
        </div>

        <Card className="p-5 h-fit">
          <h3 className="text-base font-semibold text-[#14263D] mb-4 inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-[#2563EB]" /> New Department
          </h3>
          <form onSubmit={handleCreate} className="space-y-3">
            <Input required placeholder="Department name" value={name} onChange={(e) => setName(e.target.value)} />
            <Input required placeholder="Code (e.g., PARKS)" value={code} onChange={(e) => setCode(e.target.value)} />
            <Textarea required placeholder="Responsibility summary..." value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
            <Input type="email" placeholder="Contact email (optional)" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
            <Button type="submit" variant="navy" className="w-full" loading={busy}>Create Department</Button>
          </form>
        </Card>
      </div>
    </DashboardLayout>
  );
}

export function AdminUsersPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiRequest<PaginatedResult<UserSummary>>('/api/users?pageSize=50'),
  });
  const { data: deptData } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiRequest<{ items: Department[] }>('/api/departments'),
  });

  const handleRoleChange = async (userId: string, role: UserRole, departmentId: string | null) => {
    try {
      await apiRequest(`/api/users/${userId}/role`, {
        method: 'PATCH',
        json: { role, departmentId: role === 'AUTHORITY' ? (departmentId || deptData?.items[0]?.id || null) : null },
      });
      toast('User role updated', { kind: 'success' });
      await qc.invalidateQueries({ queryKey: ['users'] });
    } catch (err) {
      toast('Role update failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    }
  };

  return (
    <DashboardLayout title="User & Role Management" subtitle="Manage citizen, department authority, and administrator access server-side.">
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-5"><Skeleton className="h-40 w-full" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">User</th>
                  <th className="text-left px-5 py-3 font-medium">Role</th>
                  <th className="text-left px-5 py-3 font-medium">Department</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.items ?? []).map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#172033]">{u.fullName}</p>
                      <p className="text-xs text-[#64748B]">{u.email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <Select
                        className="h-8 text-xs w-36"
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole, u.departmentId)}
                      >
                        {USER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </Select>
                    </td>
                    <td className="px-5 py-3.5">
                      {u.role === 'AUTHORITY' ? (
                        <Select
                          className="h-8 text-xs w-48"
                          value={u.departmentId ?? ''}
                          onChange={(e) => handleRoleChange(u.id, 'AUTHORITY', e.target.value)}
                        >
                          {(deptData?.items ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </Select>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge className={u.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}>
                        {u.isActive ? 'Active' : 'Disabled'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#64748B] whitespace-nowrap">{formatDateTime(u.createdAt)}</td>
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

export function AdminDuplicatesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'duplicates'],
    queryFn: () =>
      apiRequest<{ items: Array<DuplicateMatch & { sourceTitle: string; sourceLocality: string }> }>('/api/ai/duplicates'),
  });

  const handleReview = async (id: string, reviewStatus: DuplicateReviewStatus) => {
    try {
      await apiRequest(`/api/ai/duplicates/${id}`, {
        method: 'PATCH',
        json: { reviewStatus, reviewNote: `Reviewed as ${reviewStatus}` },
      });
      toast(`Marked as ${reviewStatus}`, { kind: 'success' });
      await qc.invalidateQueries({ queryKey: ['ai', 'duplicates'] });
      await qc.invalidateQueries({ queryKey: ['analytics'] });
    } catch (err) {
      toast('Review update failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    }
  };

  return (
    <DashboardLayout
      title="Duplicate Complaint Review"
      subtitle="Human-in-the-loop verification for suspected duplicate complaints. Original records are never automatically deleted."
    >
      <div className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : (data?.items ?? []).length === 0 ? (
          <Card className="p-8 text-center text-sm text-[#64748B]">No suspected duplicate pairs detected yet.</Card>
        ) : (
          (data?.items ?? []).map((dup) => (
            <Card key={dup.id} className="p-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge className="bg-orange-50 text-[#F58220] border-orange-200">
                      {Math.round(dup.combinedScore * 100)}% Combined Match
                    </Badge>
                    {dup.distanceMeters !== null && (
                      <Badge className="bg-slate-100 text-slate-700 border-slate-200">{dup.distanceMeters}m apart</Badge>
                    )}
                    <Badge className={dup.reviewStatus === 'PENDING' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}>
                      {dup.reviewStatus}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                      <Link to={`/complaints/${dup.complaintId}`} className="civic-mono font-bold text-[#2563EB] hover:underline">{dup.complaintId}</Link>
                      <p className="font-medium text-[#172033] mt-1">{dup.sourceTitle}</p>
                      <p className="text-[#64748B]">{dup.sourceLocality}</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                      <Link to={`/complaints/${dup.duplicateOfId}`} className="civic-mono font-bold text-[#2563EB] hover:underline">{dup.duplicateOfId}</Link>
                      <p className="font-medium text-[#172033] mt-1">{dup.duplicateTitle}</p>
                      <p className="text-[#64748B]">{dup.duplicateLocality}</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#64748B]">{dup.reason}</p>
                </div>

                {user?.role === 'ADMIN' && (
                  <div className="flex flex-row lg:flex-col gap-2 shrink-0">
                    <Button variant="primary" size="sm" onClick={() => handleReview(dup.id, 'CONFIRMED')}>
                      <Check className="h-3.5 w-3.5" /> Confirm Duplicate
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleReview(dup.id, 'LINKED')}>
                      <Link2 className="h-3.5 w-3.5" /> Link Related
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleReview(dup.id, 'REJECTED')}>
                      <X className="h-3.5 w-3.5" /> Not Duplicate
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))
        )}
      </div>
    </DashboardLayout>
  );
}

export function AdminAiMonitorPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'monitor'],
    queryFn: () =>
      apiRequest<{
        summary: {
          total: number;
          workersAiCount: number;
          heuristicFallbackCount: number;
          failedCount: number;
          visionEnabled: boolean;
          vectorizeConfigured: boolean;
          workersAiConfigured: boolean;
        };
        items: Array<AiAnalysis & { complaintTitle: string; complaintStatus: string }>;
      }>('/api/ai/monitor'),
  });

  const s = data?.summary;
  return (
    <DashboardLayout title="AI Processing Monitor" subtitle="Inspect Cloudflare Workers AI health, heuristic fallbacks, and validated triage outputs.">
      {s && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Workers AI Binding</p>
            <p className="text-lg font-bold text-[#14263D] mt-1">{s.workersAiConfigured ? 'Connected' : 'Not Bound (Fallback)'}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Vectorize Binding</p>
            <p className="text-lg font-bold text-[#14263D] mt-1">{s.vectorizeConfigured ? 'Connected' : 'Layer 1 Active'}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Live Workers AI Runs</p>
            <p className="text-lg font-bold text-emerald-600 mt-1">{s.workersAiCount}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[#64748B]">Heuristic Fallback Runs</p>
            <p className="text-lg font-bold text-[#F58220] mt-1">{s.heuristicFallbackCount}</p>
          </Card>
        </div>
      )}

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-5"><Skeleton className="h-40 w-full" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Complaint</th>
                  <th className="text-left px-4 py-3 font-medium">Source / Model</th>
                  <th className="text-left px-4 py-3 font-medium">Category</th>
                  <th className="text-left px-4 py-3 font-medium">Priority</th>
                  <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.items ?? []).map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link to={`/complaints/${item.complaintId}`} className="civic-mono text-xs font-semibold text-[#2563EB] hover:underline">{item.complaintId}</Link>
                      <p className="text-xs text-[#64748B] truncate max-w-[220px]">{item.complaintTitle}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={item.source === 'WORKERS_AI' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-orange-50 text-orange-700 border-orange-200'}>
                        <Cpu className="h-3 w-3" /> {item.source}
                      </Badge>
                      <p className="civic-mono text-[10px] text-[#64748B] mt-0.5">{item.modelName}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">{item.predictedCategory}</td>
                    <td className="px-4 py-3">
                      <Badge className={severityBadgeClass(item.severityLevel)}>{item.severityLevel} · {item.priorityScore}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">{formatDateTime(item.createdAt)}</td>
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

export function AdminAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiRequest<PaginatedResult<AuditLogItem>>('/api/audit-logs?pageSize=50'),
  });

  return (
    <DashboardLayout title="Audit Logs" subtitle="Immutable trail of administrative, officer, authentication, and AI events.">
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-5"><Skeleton className="h-40 w-full" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Action</th>
                  <th className="text-left px-4 py-3 font-medium">Entity</th>
                  <th className="text-left px-4 py-3 font-medium">Actor</th>
                  <th className="text-left px-4 py-3 font-medium">Details</th>
                  <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.items ?? []).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 civic-mono text-xs font-semibold text-[#14263D] whitespace-nowrap">{log.action}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{log.entityType} · <span className="civic-mono">{log.entityId}</span></td>
                    <td className="px-4 py-3 text-xs">{log.actorName ?? 'System'}</td>
                    <td className="px-4 py-3 text-xs text-[#64748B] max-w-[300px] truncate">{log.details ?? '—'}</td>
                    <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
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

export function AdminSettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data } = useQuery({
    queryKey: ['settings'],
    queryFn: () =>
      apiRequest<{
        settings: Array<{ key: string; value: string; updated_at: string }>;
        infrastructure: Record<string, boolean | string>;
      }>('/api/settings'),
  });

  const [editing, setEditing] = useState<Record<string, string>>({});

  const saveSetting = async (key: string) => {
    const value = editing[key];
    if (value === undefined) return;
    try {
      await apiRequest('/api/settings', { method: 'PUT', json: { key, value } });
      toast(`Saved ${key}`, { kind: 'success' });
      await qc.invalidateQueries({ queryKey: ['settings'] });
    } catch (err) {
      toast('Save failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    }
  };

  return (
    <DashboardLayout title="Application Settings" subtitle="Manage duplicate thresholds, category mappings, and inspect live Cloudflare bindings.">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 h-fit">
          <h3 className="text-base font-semibold text-[#14263D] inline-flex items-center gap-2 mb-4">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Cloudflare Bindings
          </h3>
          <div className="space-y-2.5 text-xs">
            {data?.infrastructure &&
              Object.entries(data.infrastructure).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                  <span className="civic-mono text-[#64748B]">{k}</span>
                  <Badge className={v === true ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : v === false ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-blue-50 text-blue-700 border-blue-200'}>
                    {String(v)}
                  </Badge>
                </div>
              ))}
          </div>
        </Card>

        <Card className="lg:col-span-2 p-5 space-y-4">
          <h3 className="text-base font-semibold text-[#14263D]">Configurable Rules</h3>
          {(data?.settings ?? []).map((setting) => (
            <div key={setting.key} className="space-y-1.5 pb-4 border-b border-slate-100 last:border-0">
              <label className="civic-mono text-xs font-semibold text-[#14263D]">{setting.key}</label>
              <div className="flex gap-2">
                <Input
                  value={editing[setting.key] ?? setting.value}
                  onChange={(e) => setEditing((prev) => ({ ...prev, [setting.key]: e.target.value }))}
                />
                <Button variant="navy" size="sm" onClick={() => saveSetting(setting.key)}>Save</Button>
              </div>
            </div>
          ))}
        </Card>
      </div>
    </DashboardLayout>
  );
}
