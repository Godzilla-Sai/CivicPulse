import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  GitMerge,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Star,
  Upload,
} from 'lucide-react';
import {
  PROGRESS_STEPS,
  STATUS_LABELS,
  VALID_STATUS_TRANSITIONS,
  type ComplaintDetail,
  type ComplaintStatus,
  type Department,
} from '@civicpulse/shared';
import { apiRequest, apiUploadFiles } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { ComplaintMap } from '../components/maps/ComplaintMap';
import { Badge, Button, Card, Input, Select, Skeleton, Textarea } from '../components/ui/primitives';
import { useToast } from '../components/ui/toast';
import { cn, formatDateTime, severityBadgeClass, statusBadgeClass } from '../lib/utils';

export function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: complaint, isLoading, error } = useQuery({
    queryKey: ['complaint', id],
    queryFn: () => apiRequest<ComplaintDetail>(`/api/complaints/${id}`),
    enabled: Boolean(id),
  });

  const { data: deptData } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiRequest<{ items: Department[] }>('/api/departments'),
    enabled: user?.role === 'ADMIN',
  });

  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [nextStatus, setNextStatus] = useState<ComplaintStatus | ''>('');
  const [statusNote, setStatusNote] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [overrideScore, setOverrideScore] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [rating, setRating] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    await qc.invalidateQueries({ queryKey: ['complaint', id] });
    await qc.invalidateQueries({ queryKey: ['complaints'] });
    await qc.invalidateQueries({ queryKey: ['analytics'] });
  };

  if (isLoading) {
    return (
      <DashboardLayout title="Loading complaint...">
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !complaint) {
    return (
      <DashboardLayout title="Complaint Not Found">
        <Card className="p-8 text-center">
          <p className="text-sm text-[#64748B]">
            {error instanceof Error ? error.message : 'Unable to load this complaint.'}
          </p>
          <Link to="/complaints" className="inline-block mt-4">
            <Button variant="outline"><ArrowLeft className="h-4 w-4" /> Back to Complaints</Button>
          </Link>
        </Card>
      </DashboardLayout>
    );
  }

  const allowedTransitions = VALID_STATUS_TRANSITIONS[complaint.status] ?? [];
  const stepIndex = PROGRESS_STEPS.indexOf(complaint.status);
  const canManage = user?.role === 'ADMIN' || (user?.role === 'AUTHORITY' && user.departmentId === complaint.departmentId);

  const handleAssign = async () => {
    if (!assignDeptId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/assign`, {
        method: 'POST',
        json: { departmentId: assignDeptId, note: assignNote || undefined },
      });
      toast('Complaint assigned successfully', { kind: 'success' });
      setAssignNote('');
      await reload();
    } catch (err) {
      toast('Assignment failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleRespondAssignment = async (decision: 'ACCEPTED' | 'REJECTED') => {
    setBusy(true);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/assignment/respond`, {
        method: 'POST',
        json: { decision, note: statusNote || undefined },
      });
      toast(`Assignment ${decision.toLowerCase()}`, { kind: 'success' });
      setStatusNote('');
      await reload();
    } catch (err) {
      toast('Action failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusUpdate = async () => {
    if (!nextStatus) return;
    setBusy(true);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/status`, {
        method: 'PATCH',
        json: {
          status: nextStatus,
          note: statusNote || undefined,
          resolutionNotes: nextStatus === 'RESOLVED' ? resolutionNotes || statusNote || undefined : undefined,
        },
      });
      toast(`Status updated to ${STATUS_LABELS[nextStatus]}`, { kind: 'success' });
      setNextStatus('');
      setStatusNote('');
      setResolutionNotes('');
      await reload();
    } catch (err) {
      toast('Status update failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async () => {
    if (!internalNote.trim()) return;
    setBusy(true);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/notes`, {
        method: 'POST',
        json: { note: internalNote.trim(), isInternal: true },
      });
      toast('Internal note recorded', { kind: 'success' });
      setInternalNote('');
      await reload();
    } catch (err) {
      toast('Failed to add note', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleResolutionPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;
    setBusy(true);
    try {
      await apiUploadFiles(`/api/complaints/${complaint.id}/images`, files, 'RESOLUTION');
      toast('Resolution photo uploaded to R2', { kind: 'success' });
      await reload();
    } catch (err) {
      toast('Photo upload failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handlePriorityOverride = async () => {
    const num = Number(overrideScore);
    if (!Number.isFinite(num) || num < 0 || num > 100) return;
    setBusy(true);
    try {
      await apiRequest(`/api/complaints/${complaint.id}`, {
        method: 'PATCH',
        json: { priorityOverride: Math.round(num), priorityOverrideReason: overrideReason || 'Manual admin review' },
      });
      toast('Priority score overridden', { kind: 'success' });
      setOverrideScore('');
      setOverrideReason('');
      await reload();
    } catch (err) {
      toast('Override failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleFeedback = async () => {
    setBusy(true);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/feedback`, {
        method: 'POST',
        json: { rating, comment: fbComment.trim() || undefined },
      });
      toast('Thank you for rating this resolution!', { kind: 'success' });
      await reload();
    } catch (err) {
      toast('Feedback failed', { description: err instanceof Error ? err.message : undefined, kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const ai = complaint.aiAnalysis;

  return (
    <DashboardLayout
      title={complaint.id}
      subtitle={`${complaint.category} · Reported in ${complaint.locality} on ${formatDateTime(complaint.createdAt)}`}
      actions={
        <Link to="/complaints">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" /> Back to List
          </Button>
        </Link>
      }
    >
      {/* Progress Timeline Card */}
      <Card className="p-5 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Badge className={statusBadgeClass(complaint.status)}>{STATUS_LABELS[complaint.status]}</Badge>
            <Badge className={severityBadgeClass(complaint.severityLevel)}>
              {complaint.severityLevel} Priority · {complaint.priorityOverride ?? complaint.priorityScore}/100
            </Badge>
            {complaint.isDemo && (
              <Badge className="bg-amber-50 text-amber-800 border-amber-200">Demo Data</Badge>
            )}
          </div>
          <span className="text-xs text-[#64748B]">Updated {formatDateTime(complaint.updatedAt)}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          {PROGRESS_STEPS.map((st, idx) => {
            const done = stepIndex >= idx || complaint.status === 'RESOLVED';
            const current = complaint.status === st;
            return (
              <div
                key={st}
                className={cn(
                  'rounded-lg border px-3 py-2 text-center text-xs font-medium transition-colors',
                  current
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                    : done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-50 text-slate-400',
                )}
              >
                {STATUS_LABELS[st]}
              </div>
            );
          })}
        </div>
        {(complaint.status === 'REJECTED' || complaint.status === 'NEEDS_INFO') && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
            Current status is <strong>{STATUS_LABELS[complaint.status]}</strong>. Check the status timeline below for the officer&apos;s explanation.
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-6">
            <h2 className="text-xl font-bold text-[#14263D]">{complaint.title}</h2>
            <p className="text-sm text-[#172033] mt-3 leading-relaxed whitespace-pre-wrap">{complaint.description}</p>
            {complaint.additionalInfo && (
              <p className="text-xs text-[#64748B] mt-3 pt-3 border-t border-slate-100">
                <strong>Additional info:</strong> {complaint.additionalInfo}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5 pt-4 border-t border-slate-100 text-xs">
              <div>
                <p className="text-[#64748B]">Department</p>
                <p className="font-semibold text-[#172033] mt-0.5">{complaint.departmentName ?? 'Unassigned'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Assigned Officer</p>
                <p className="font-semibold text-[#172033] mt-0.5">{complaint.assignedToName ?? 'Pending assignment'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Address / Landmark</p>
                <p className="font-semibold text-[#172033] mt-0.5">{complaint.address ?? complaint.locality}</p>
              </div>
            </div>

            {complaint.resolutionNotes && (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" /> Resolution Summary
                </p>
                <p className="text-sm text-emerald-900 mt-1">{complaint.resolutionNotes}</p>
              </div>
            )}
          </Card>

          {/* AI Intelligence Panel */}
          {ai && (
            <Card className="p-6 border-orange-200/80">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-orange-50 text-[#F58220] flex items-center justify-center">
                    <BrainCircuit className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#14263D]">AI Intelligence Analysis</h3>
                    <p className="text-[11px] text-[#64748B]">
                      Source: {ai.source === 'WORKERS_AI' ? 'Cloudflare Workers AI' : 'Heuristic Fallback'} ({ai.modelName}) · Advisory only
                    </p>
                  </div>
                </div>
                <Badge className={severityBadgeClass(ai.severityLevel)}>
                  {ai.severityLevel} · {ai.priorityScore}/100
                </Badge>
              </div>

              <p className="text-sm text-[#172033] leading-relaxed">{ai.summary}</p>

              {/* Weighted Factor Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                {[
                  { label: 'Severity (40%)', score: ai.severityScore },
                  { label: 'Safety (30%)', score: ai.safetyImpactScore },
                  { label: 'Impact (20%)', score: ai.affectedPopulationScore },
                  { label: 'Evidence (10%)', score: ai.evidenceConfidenceScore },
                ].map((f) => (
                  <div key={f.label} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <p className="text-[11px] text-[#64748B]">{f.label}</p>
                    <p className="text-lg font-bold text-[#14263D] tabular-nums">{f.score}</p>
                    <div className="h-1.5 rounded-full bg-slate-200 mt-1.5 overflow-hidden">
                      <div className="h-full bg-[#F58220]" style={{ width: `${Math.min(100, f.score)}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-2 text-xs">
                <p><strong>Recommended Department:</strong> {ai.recommendedDepartment}</p>
                <p><strong>Recommended Action:</strong> {ai.recommendedAction}</p>
                <p className="text-[#64748B]">{ai.explanation}</p>
                {ai.inspectionSteps.length > 0 && (
                  <div className="pt-2">
                    <p className="font-semibold text-[#172033] mb-1">Suggested Inspection Steps:</p>
                    <ul className="list-disc list-inside space-y-0.5 text-[#64748B]">
                      {ai.inspectionSteps.map((st, idx) => <li key={idx}>{st}</li>)}
                    </ul>
                  </div>
                )}
                {ai.keywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {ai.keywords.map((kw) => (
                      <span key={kw} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] civic-mono">
                        #{kw}
                      </span>
                    ))}
                  </div>
                )}
                {ai.visionAnalyzed ? (
                  <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 mt-2">
                    Multimodal vision analysis ran using <span className="civic-mono">{ai.modelName}</span> (advisory only; verify with officer inspection).
                  </p>
                ) : (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 mt-2">
                    Note: Text-based analysis only. Uploaded photos are preserved privately as evidence for human review.
                  </p>
                )}
              </div>
            </Card>
          )}

          {/* Evidence Gallery */}
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#14263D] inline-flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-[#2563EB]" /> Evidence &amp; Resolution Photos
              </h3>
              {canManage && (
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] cursor-pointer hover:underline">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Resolution Photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleResolutionPhoto} />
                </label>
              )}
            </div>
            {complaint.images.length === 0 ? (
              <p className="text-xs text-[#64748B]">No photographs attached to this complaint.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {complaint.images.map((img) => (
                  <div key={img.id} className="rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                    <img src={img.url} alt={`${img.imageType} photo`} className="h-36 w-full object-cover" />
                    <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] bg-white">
                      <span className="font-semibold text-[#14263D]">{img.imageType}</span>
                      <span className="text-[#64748B]">{Math.round(img.sizeBytes / 1024)} KB</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Duplicate Relationships */}
          {complaint.duplicates.length > 0 && (
            <Card className="p-6">
              <h3 className="text-base font-semibold text-[#14263D] inline-flex items-center gap-2 mb-3">
                <GitMerge className="h-4 w-4 text-amber-600" /> Potentially Related Complaints
              </h3>
              <div className="space-y-3">
                {complaint.duplicates.map((dup) => {
                  const otherId = dup.complaintId === complaint.id ? dup.duplicateOfId : dup.complaintId;
                  return (
                    <div key={dup.id} className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <Link to={`/complaints/${otherId}`} className="civic-mono text-xs font-bold text-[#2563EB] hover:underline">
                          {otherId}
                        </Link>
                        <p className="text-xs font-medium text-[#172033] mt-0.5">{dup.duplicateTitle}</p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">{dup.reason}</p>
                      </div>
                      <Badge className="bg-white border-amber-300 text-amber-800 shrink-0">
                        {Math.round(dup.combinedScore * 100)}% match · {dup.reviewStatus}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Location Map */}
          {complaint.latitude !== null && complaint.longitude !== null && (
            <Card className="p-6">
              <h3 className="text-base font-semibold text-[#14263D] inline-flex items-center gap-2 mb-3">
                <MapPin className="h-4 w-4 text-[#2563EB]" /> Complaint Location
              </h3>
              <ComplaintMap
                height="260px"
                center={[complaint.longitude, complaint.latitude]}
                zoom={14}
                points={[
                  {
                    id: complaint.id,
                    title: complaint.title,
                    category: complaint.category,
                    severityLevel: complaint.severityLevel,
                    priorityScore: complaint.priorityOverride ?? complaint.priorityScore,
                    status: complaint.status,
                    locality: complaint.locality,
                    latitude: complaint.latitude,
                    longitude: complaint.longitude,
                    departmentName: complaint.departmentName,
                    createdAt: complaint.createdAt,
                  },
                ]}
              />
            </Card>
          )}
        </div>

        {/* Right Sidebar: Actions, Feedback, History */}
        <div className="space-y-6">
          {/* Admin Assignment */}
          {user?.role === 'ADMIN' && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#14263D]">Assign Department</h3>
              <Select value={assignDeptId} onChange={(e) => setAssignDeptId(e.target.value)}>
                <option value="">Select department...</option>
                {(deptData?.items ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
              <Input placeholder="Assignment note (optional)" value={assignNote} onChange={(e) => setAssignNote(e.target.value)} />
              <Button variant="navy" size="sm" className="w-full" disabled={!assignDeptId} loading={busy} onClick={handleAssign}>
                Assign / Reassign
              </Button>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-[#172033]">Override Priority Score</p>
                <Input type="number" min={0} max={100} placeholder="0 - 100" value={overrideScore} onChange={(e) => setOverrideScore(e.target.value)} />
                <Input placeholder="Reason for override" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} />
                <Button variant="outline" size="sm" className="w-full" disabled={!overrideScore} loading={busy} onClick={handlePriorityOverride}>
                  Save Override
                </Button>
              </div>
            </Card>
          )}

          {/* Authority / Admin Workflow Controls */}
          {canManage && (
            <Card className="p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#14263D]">Officer Actions</h3>

              {complaint.status === 'ASSIGNED' && (
                <div className="flex gap-2">
                  <Button variant="primary" size="sm" className="flex-1" loading={busy} onClick={() => handleRespondAssignment('ACCEPTED')}>
                    Accept
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1" loading={busy} onClick={() => handleRespondAssignment('REJECTED')}>
                    Decline
                  </Button>
                </div>
              )}

              {allowedTransitions.length > 0 && (
                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-[#64748B]">Transition Status</label>
                  <Select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as ComplaintStatus)}>
                    <option value="">Select next status...</option>
                    {allowedTransitions.map((st) => (
                      <option key={st} value={st}>{STATUS_LABELS[st]}</option>
                    ))}
                  </Select>
                  <Input placeholder="Update note (visible to citizen)" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} />
                  {nextStatus === 'RESOLVED' && (
                    <Textarea
                      placeholder="Resolution details recorded for citizen..."
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      rows={3}
                    />
                  )}
                  <Button variant="navy" size="sm" className="w-full" disabled={!nextStatus} loading={busy} onClick={handleStatusUpdate}>
                    Update Status
                  </Button>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <label className="block text-xs font-medium text-[#64748B]">Add Internal Note</label>
                <Textarea placeholder="Internal officer note (hidden from citizen)" value={internalNote} onChange={(e) => setInternalNote(e.target.value)} rows={2} />
                <Button variant="outline" size="sm" className="w-full" disabled={!internalNote.trim()} loading={busy} onClick={handleAddNote}>
                  Save Internal Note
                </Button>
              </div>
            </Card>
          )}

          {/* Citizen Feedback */}
          {complaint.status === 'RESOLVED' && (user?.id === complaint.citizenId || complaint.feedback) && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#14263D] inline-flex items-center gap-1.5">
                <Star className="h-4 w-4 text-amber-500" /> Citizen Feedback
              </h3>
              {complaint.feedback ? (
                <div className="space-y-1.5">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={cn('h-4 w-4', n <= complaint.feedback!.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300')}
                      />
                    ))}
                  </div>
                  {complaint.feedback.comment && <p className="text-xs text-[#172033]">{complaint.feedback.comment}</p>}
                </div>
              ) : (
                <>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setRating(n)} className="cursor-pointer">
                        <Star className={cn('h-6 w-6', n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
                      </button>
                    ))}
                  </div>
                  <Textarea placeholder="Share your experience with this resolution..." value={fbComment} onChange={(e) => setFbComment(e.target.value)} rows={2} />
                  <Button variant="ai" size="sm" className="w-full" loading={busy} onClick={handleFeedback}>
                    Submit Feedback
                  </Button>
                </>
              )}
            </Card>
          )}

          {/* Status History Timeline */}
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-[#14263D] inline-flex items-center gap-2 mb-4">
              <MessageSquare className="h-4 w-4 text-[#2563EB]" /> Status Timeline
            </h3>
            <ol className="relative border-l border-slate-200 ml-2 space-y-4">
              {complaint.history.map((h) => (
                <li key={h.id} className="pl-4">
                  <span className={cn('absolute -left-1.5 h-3 w-3 rounded-full border-2 border-white', h.isInternal ? 'bg-slate-400' : 'bg-[#2563EB]')} />
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-[#172033]">{STATUS_LABELS[h.toStatus]}</span>
                    {h.isInternal && <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">Internal</span>}
                  </div>
                  {h.note && <p className="text-xs text-[#64748B] mt-0.5">{h.note}</p>}
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {formatDateTime(h.createdAt)}{h.actorName ? ` · ${h.actorName}` : ' · System'}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
