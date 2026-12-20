import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, User, ShieldCheck } from 'lucide-react';
import type { NotificationItem } from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Badge, Button, Card, EmptyState, Skeleton } from '../components/ui/primitives';
import { useToast } from '../components/ui/toast';
import { cn, formatDateTime } from '../lib/utils';

export function NotificationsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<{ items: NotificationItem[]; unreadCount: number }>('/api/notifications'),
  });

  const markRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
    toast('All notifications marked as read', { kind: 'success' });
    await qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  const items = data?.items ?? [];

  return (
    <DashboardLayout
      title="Notifications"
      subtitle="In-app updates on AI analysis, assignments, status changes, and resolutions."
      actions={
        (data?.unreadCount ?? 0) > 0 ? (
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" /> Mark all as read
          </Button>
        ) : undefined
      }
    >
      <Card className="divide-y divide-slate-100">
        {isLoading ? (
          <div className="p-5 space-y-3"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="You're all caught up"
            description="Notifications will appear here when complaint statuses change or assignments arrive."
          />
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={cn(
                'p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors',
                !n.isRead && 'bg-blue-50/40',
              )}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#F58220]" />}
                  <p className="text-sm font-semibold text-[#14263D]">{n.title}</p>
                  <Badge className="bg-slate-100 text-slate-600 border-slate-200 text-[10px]">{n.type}</Badge>
                </div>
                <p className="text-xs text-[#64748B]">{n.message}</p>
                <p className="text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.complaintId && (
                  <Link to={`/complaints/${n.complaintId}`}>
                    <Button variant="outline" size="sm">View {n.complaintId}</Button>
                  </Link>
                )}
                {!n.isRead && (
                  <Button variant="ghost" size="sm" onClick={() => markRead(n.id)}>Mark read</Button>
                )}
              </div>
            </div>
          ))
        )}
      </Card>
    </DashboardLayout>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <DashboardLayout title="Profile" subtitle="Your authenticated account details and assigned role.">
      <Card className="p-6 max-w-2xl space-y-5">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-[#14263D] text-white text-xl font-bold flex items-center justify-center">
            {user.fullName.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#14263D]">{user.fullName}</h2>
            <p className="text-sm text-[#64748B]">{user.email}</p>
            <div className="flex items-center gap-2 mt-1.5">
              <Badge className="bg-blue-50 text-[#2563EB] border-blue-200">
                <ShieldCheck className="h-3 w-3" /> {user.role}
              </Badge>
              {user.departmentName && (
                <Badge className="bg-slate-100 text-slate-700 border-slate-200">{user.departmentName}</Badge>
              )}
              {user.isDemo && (
                <Badge className="bg-amber-50 text-amber-800 border-amber-200">Demo Account</Badge>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
          <div>
            <p className="text-xs text-[#64748B]">Account ID</p>
            <p className="civic-mono text-xs font-medium mt-0.5">{user.id}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Phone</p>
            <p className="text-xs font-medium mt-0.5">{user.phone ?? 'Not provided'}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Member Since</p>
            <p className="text-xs font-medium mt-0.5">{formatDateTime(user.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Account Status</p>
            <p className="text-xs font-medium text-emerald-700 mt-0.5 inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5" /> Active
            </p>
          </div>
        </div>
      </Card>
    </DashboardLayout>
  );
}
