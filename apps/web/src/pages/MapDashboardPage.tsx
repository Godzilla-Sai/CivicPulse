import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  SEVERITY_LEVELS,
  STATUS_LABELS,
  type MapComplaintPoint,
} from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { PublicFooter, PublicNavbar } from '../components/layout/PublicLayout';
import { ComplaintMap } from '../components/maps/ComplaintMap';
import { Card, Select } from '../components/ui/primitives';
import { severityHex } from '../lib/utils';

export function MapDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');

  const qs = new URLSearchParams({
    ...(category ? { category } : {}),
    ...(severity ? { severity } : {}),
    ...(status ? { status } : {}),
  }).toString();

  const { data } = useQuery({
    queryKey: ['complaints-map', qs],
    queryFn: () => apiRequest<{ points: MapComplaintPoint[] }>(`/api/complaints/map${qs ? `?${qs}` : ''}`),
  });

  const points = data?.points ?? [];

  const body = (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 min-w-[260px]">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            {COMPLAINT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Select value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="">All Severities</option>
            {SEVERITY_LEVELS.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
          {SEVERITY_LEVELS.map((lvl) => (
            <span key={lvl} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: severityHex(lvl) }} />
              {lvl}
            </span>
          ))}
          <span className="font-semibold text-[#14263D]">{points.length} plotted</span>
        </div>
      </Card>

      <ComplaintMap
        points={points}
        height="540px"
        onSelectComplaint={(id) => {
          if (user) navigate(`/complaints/${id}`);
          else navigate(`/login?redirect=/complaints/${id}`);
        }}
      />
    </div>
  );

  if (user) {
    return (
      <DashboardLayout
        title="Geographic Issue Map"
        subtitle="Severity-coded MapLibre GL visualization of stored civic complaint coordinates (no private citizen PII exposed)."
      >
        {body}
      </DashboardLayout>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC]">
      <PublicNavbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-[#14263D]">Live Civic Issue Map</h1>
        <p className="text-sm text-[#64748B] mt-1 mb-5">
          Public view of reported infrastructure locations (demonstration dataset). Sign in to inspect full details.
        </p>
        {body}
      </main>
      <PublicFooter />
    </div>
  );
}
