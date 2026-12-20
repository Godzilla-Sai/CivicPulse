import React, { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Compass,
  Droplets,
  ImagePlus,
  Lightbulb,
  MapPin,
  Sparkles,
  Trash2,
  Trees,
  Truck,
  Waves,
  Wrench,
  HelpCircle,
} from 'lucide-react';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  CHENNAI_LOCALITIES,
  COMPLAINT_CATEGORIES,
  MAX_IMAGES_PER_COMPLAINT,
  MAX_IMAGE_SIZE_BYTES,
  type AiAnalysis,
  type ComplaintCategory,
  type ComplaintDetail,
} from '@civicpulse/shared';
import { apiRequest, apiUploadFiles } from '../lib/api';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { LocationPickerMap } from '../components/maps/ComplaintMap';
import { Badge, Button, Card, Input, Textarea } from '../components/ui/primitives';
import { useToast } from '../components/ui/toast';
import { cn, severityBadgeClass } from '../lib/utils';

const CATEGORY_ICONS: Record<ComplaintCategory, React.ReactNode> = {
  'Road Damage': <AlertTriangle className="h-5 w-5" />,
  'Garbage Accumulation': <Truck className="h-5 w-5" />,
  'Water Leakage': <Droplets className="h-5 w-5" />,
  'Streetlight Failure': <Lightbulb className="h-5 w-5" />,
  'Drainage Issue': <Waves className="h-5 w-5" />,
  'Public Sanitation': <Sparkles className="h-5 w-5" />,
  'Infrastructure Damage': <Wrench className="h-5 w-5" />,
  'Fallen Trees': <Trees className="h-5 w-5" />,
  Other: <HelpCircle className="h-5 w-5" />,
};

interface SelectedImage {
  file: File;
  previewUrl: string;
}

const STEPS = ['Category', 'Describe', 'Evidence', 'Location', 'Review'] as const;

export function ReportIssuePage() {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [category, setCategory] = useState<ComplaintCategory>('Road Damage');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [locality, setLocality] = useState('Anna Nagar');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState<number | null>(13.085);
  const [longitude, setLongitude] = useState<number | null>(80.2101);
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const [aiPreview, setAiPreview] = useState<AiAnalysis | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [createdComplaint, setCreatedComplaint] = useState<ComplaintDetail | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleFiles = useCallback(
    (incoming: FileList | File[]) => {
      const list = Array.from(incoming);
      const accepted: SelectedImage[] = [];
      for (const file of list) {
        if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
          toast('Unsupported file type', {
            description: `${file.name} must be JPEG, PNG, or WebP.`,
            kind: 'error',
          });
          continue;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
          toast('File too large', {
            description: `${file.name} exceeds 5 MB limit.`,
            kind: 'error',
          });
          continue;
        }
        if (images.length + accepted.length >= MAX_IMAGES_PER_COMPLAINT) {
          toast(`Maximum ${MAX_IMAGES_PER_COMPLAINT} images allowed`, { kind: 'info' });
          break;
        }
        accepted.push({ file, previewUrl: URL.createObjectURL(file) });
      }
      if (accepted.length > 0) {
        setImages((prev) => [...prev, ...accepted]);
      }
    },
    [images.length, toast],
  );

  const removeImage = (idx: number) => {
    setImages((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(idx, 1);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return copy;
    });
  };

  const runAiSuggestion = async () => {
    if (title.trim().length < 4 && description.trim().length < 8) {
      toast('Enter a short title or description first', { kind: 'info' });
      return;
    }
    setAiLoading(true);
    try {
      const res = await apiRequest<AiAnalysis>('/api/ai/analyze', {
        method: 'POST',
        json: {
          title: title.trim() || description.trim().slice(0, 60),
          description: description.trim() || title.trim(),
          locality,
          hasImages: images.length > 0,
        },
      });
      setAiPreview(res);
      setCategory(res.predictedCategory);
      toast(`AI suggested: ${res.predictedCategory}`, {
        description: `${res.severityLevel} priority (${res.priorityScore}/100) — advisory only.`,
        kind: 'success',
      });
    } catch (err) {
      toast('Could not generate AI preview', {
        description: err instanceof Error ? err.message : undefined,
        kind: 'error',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      toast('Geolocation not supported by this browser', { kind: 'error' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Math.round(pos.coords.latitude * 100000) / 100000);
        setLongitude(Math.round(pos.coords.longitude * 100000) / 100000);
        toast('Location captured from device GPS', { kind: 'success' });
      },
      () => {
        toast('Location permission denied', {
          description: 'You can still choose a locality or click the map manually.',
          kind: 'info',
        });
      },
    );
  };

  const handleMapChange = useCallback((lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
  }, []);

  const canAdvance = () => {
    if (step === 1) {
      return title.trim().length >= 5 && description.trim().length >= 15;
    }
    if (step === 3) {
      return locality.trim().length >= 2;
    }
    return true;
  };

  const handleSubmit = async () => {
    setFormError(null);
    if (title.trim().length < 5 || description.trim().length < 15 || locality.trim().length < 2) {
      setFormError('Please ensure title (5+ chars), description (15+ chars), and locality are completed.');
      return;
    }
    setSubmitting(true);
    setUploadStatus('Submitting complaint & triggering AI triage...');
    try {
      const created = await apiRequest<{
        id: string;
        complaint: ComplaintDetail;
      }>('/api/complaints', {
        method: 'POST',
        json: {
          title: title.trim(),
          description: description.trim(),
          category,
          locality: locality.trim(),
          address: address.trim() || null,
          additionalInfo: additionalInfo.trim() || null,
          latitude,
          longitude,
        },
      });

      if (images.length > 0) {
        setUploadStatus(`Uploading ${images.length} evidence photo(s) to Cloudflare R2...`);
        try {
          await apiUploadFiles(`/api/complaints/${created.id}/images`, images.map((i) => i.file), 'EVIDENCE');
        } catch (uploadErr) {
          toast('Complaint saved, but photo upload failed', {
            description: uploadErr instanceof Error ? uploadErr.message : 'R2 storage may not be configured locally.',
            kind: 'info',
          });
        }
      }

      const fresh = await apiRequest<ComplaintDetail>(`/api/complaints/${created.id}`);
      setCreatedComplaint(fresh);
      toast(`Complaint ${created.id} submitted!`, { kind: 'success' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
      setUploadStatus(null);
    }
  };

  if (createdComplaint) {
    return (
      <DashboardLayout title="Complaint Submitted" subtitle="Your report has been persisted and triaged.">
        <Card className="p-8 max-w-2xl mx-auto text-center">
          <div className="h-14 w-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <p className="civic-mono text-sm font-bold text-[#2563EB] mt-4">{createdComplaint.id}</p>
          <h2 className="text-2xl font-bold text-[#14263D] mt-1">Thank you for reporting!</h2>
          <p className="text-sm text-[#64748B] mt-2">
            Your report is now recorded in Cloudflare D1 and queued for department review.
          </p>

          {createdComplaint.aiAnalysis && (
            <div className="mt-6 text-left rounded-xl border border-orange-200 bg-orange-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-[#F58220] inline-flex items-center gap-1.5">
                  <BrainCircuit className="h-4 w-4" />
                  Advisory AI Assessment ({createdComplaint.aiAnalysis.source === 'WORKERS_AI' ? 'Cloudflare Workers AI' : 'Heuristic Fallback'})
                </span>
                <Badge className={severityBadgeClass(createdComplaint.aiAnalysis.severityLevel)}>
                  {createdComplaint.aiAnalysis.severityLevel} · {createdComplaint.aiAnalysis.priorityScore}/100
                </Badge>
              </div>
              <p className="text-xs text-[#172033]">{createdComplaint.aiAnalysis.summary}</p>
              <p className="text-xs text-[#64748B]">
                Recommended Department: <strong className="text-[#172033]">{createdComplaint.aiAnalysis.recommendedDepartment}</strong>
              </p>
              <p className="text-[11px] text-amber-800 pt-1">
                AI analysis is advisory only. Final classification, priority, and action are verified by authorized municipal officers.
              </p>
            </div>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to={`/complaints/${createdComplaint.id}`}>
              <Button variant="navy">Track Complaint Details</Button>
            </Link>
            <Button variant="outline" onClick={() => navigate('/dashboard')}>
              Go to Dashboard
            </Button>
          </div>
        </Card>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Report a Civic Issue"
      subtitle="Guided submission with advisory AI triage, secure R2 photo uploads, and location pinning."
    >
      {/* Progress Steps */}
      <div className="flex items-center justify-between max-w-3xl mb-6 overflow-x-auto pb-1">
        {STEPS.map((label, idx) => (
          <div key={label} className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => idx <= step && setStep(idx)}
              className={cn(
                'flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full transition-colors',
                idx === step
                  ? 'bg-[#14263D] text-white'
                  : idx < step
                    ? 'bg-emerald-50 text-emerald-700 cursor-pointer'
                    : 'bg-slate-100 text-slate-400 cursor-default',
              )}
            >
              <span className="civic-mono">{idx + 1}</span>
              <span>{label}</span>
            </button>
            {idx < STEPS.length - 1 && <div className="w-6 sm:w-10 h-px bg-slate-200 mx-1" />}
          </div>
        ))}
      </div>

      <Card className="p-6 max-w-3xl">
        {formError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {formError}
          </div>
        )}

        {/* Step 0: Category */}
        {step === 0 && (
          <div>
            <h2 className="text-lg font-semibold text-[#14263D]">Select the issue category</h2>
            <p className="text-sm text-[#64748B] mt-1">Choose the closest category. You can let AI refine it after describing the problem.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-5">
              {COMPLAINT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer',
                    category === cat
                      ? 'border-[#2563EB] bg-blue-50/70 text-[#14263D] ring-2 ring-[#2563EB]/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 text-[#172033]',
                  )}
                >
                  <div className={cn('h-9 w-9 rounded-lg flex items-center justify-center shrink-0', category === cat ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600')}>
                    {CATEGORY_ICONS[cat]}
                  </div>
                  <span className="text-sm font-medium leading-tight">{cat}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 1: Describe */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#14263D]">Describe the problem</h2>
                <p className="text-sm text-[#64748B]">Include hazards, landmarks, and how long it has persisted.</p>
              </div>
              <Button variant="ai" size="sm" loading={aiLoading} onClick={runAiSuggestion}>
                <BrainCircuit className="h-4 w-4" />
                AI Suggest Category
              </Button>
            </div>

            <div>
              <label htmlFor="issue-title" className="block text-xs font-medium text-[#172033] mb-1.5">
                Complaint title *
              </label>
              <Input
                id="issue-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Large pothole near Anna Nagar bus stand"
              />
              <p className="text-[11px] text-[#64748B] mt-1">{title.trim().length}/160 characters (minimum 5)</p>
            </div>

            <div>
              <label htmlFor="issue-desc" className="block text-xs font-medium text-[#172033] mb-1.5">
                Detailed description *
              </label>
              <Textarea
                id="issue-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the size, severity, safety risks to pedestrians/vehicles, and exact landmark..."
                rows={4}
              />
              <p className="text-[11px] text-[#64748B] mt-1">{description.trim().length}/3000 characters (minimum 15)</p>
            </div>

            <div>
              <label htmlFor="issue-extra" className="block text-xs font-medium text-[#172033] mb-1.5">
                Additional information (optional)
              </label>
              <Input
                id="issue-extra"
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                placeholder="e.g., Peak traffic times or recurring issue note"
              />
            </div>

            {aiPreview && (
              <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-[#F58220]">
                    AI Suggestion ({aiPreview.source === 'WORKERS_AI' ? 'Workers AI' : 'Heuristic Fallback'})
                  </span>
                  <Badge className={severityBadgeClass(aiPreview.severityLevel)}>
                    {aiPreview.severityLevel} · {aiPreview.priorityScore}/100
                  </Badge>
                </div>
                <p className="text-xs text-[#172033]">
                  Suggested category set to <strong>{aiPreview.predictedCategory}</strong> · Recommended dept: <strong>{aiPreview.recommendedDepartment}</strong>
                </p>
                <p className="text-[11px] text-[#64748B]">{aiPreview.summary}</p>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Evidence Upload */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#14263D]">Upload photograph evidence</h2>
              <p className="text-sm text-[#64748B]">
                Optional. Up to {MAX_IMAGES_PER_COMPLAINT} JPEG, PNG, or WebP images (max 5 MB each). Stored securely in Cloudflare R2.
              </p>
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => { e.preventDefault(); setDragActive(false); handleFiles(e.dataTransfer.files); }}
              className={cn(
                'rounded-xl border-2 border-dashed p-8 text-center transition-colors',
                dragActive ? 'border-[#2563EB] bg-blue-50/60' : 'border-slate-300 bg-slate-50',
              )}
            >
              <ImagePlus className="h-9 w-9 text-slate-400 mx-auto mb-2.5" />
              <p className="text-sm font-medium text-[#172033]">Drag &amp; drop photos here, or browse</p>
              <p className="text-xs text-[#64748B] mt-1">Image-based AI verification is currently advisory/text-only; photos are stored for human officers.</p>
              <label className="mt-4 inline-block">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => e.target.files && handleFiles(e.target.files)}
                />
                <span className="inline-flex items-center justify-center h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#172033] hover:bg-slate-50 cursor-pointer">
                  Choose Files
                </span>
              </label>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {images.map((img, i) => (
                  <div key={img.previewUrl} className="relative rounded-lg overflow-hidden border border-slate-200 group">
                    <img src={img.previewUrl} alt={`Evidence preview ${i + 1}`} className="h-28 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(i)}
                      className="absolute top-1.5 right-1.5 h-7 w-7 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                      aria-label="Remove image"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <p className="text-[10px] text-[#64748B] px-2 py-1 truncate bg-white">
                      {Math.round(img.file.size / 1024)} KB
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 3: Location */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#14263D]">Pin or enter location</h2>
                <p className="text-sm text-[#64748B]">Precise GPS is optional—you may provide a general locality or area name.</p>
              </div>
              <Button variant="outline" size="sm" onClick={handleGeolocate}>
                <Compass className="h-4 w-4" />
                Use My GPS
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {CHENNAI_LOCALITIES.map((loc) => (
                <button
                  key={loc.name}
                  type="button"
                  onClick={() => {
                    setLocality(loc.name);
                    setLatitude(loc.latitude);
                    setLongitude(loc.longitude);
                  }}
                  className={cn(
                    'text-xs px-3 py-1.5 rounded-full border cursor-pointer transition-colors',
                    locality === loc.name
                      ? 'bg-[#14263D] text-white border-[#14263D]'
                      : 'bg-white text-[#172033] border-slate-200 hover:border-slate-400',
                  )}
                >
                  {loc.name}
                </button>
              ))}
            </div>

            <LocationPickerMap latitude={latitude} longitude={longitude} onChange={handleMapChange} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1.5">Locality / Affected area *</label>
                <Input value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g., Anna Nagar" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1.5">Street / Landmark (optional)</label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g., 2nd Avenue near Roundtana" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1.5">Latitude (optional)</label>
                <Input
                  type="number"
                  step="any"
                  value={latitude ?? ''}
                  onChange={(e) => setLatitude(e.target.value === '' ? null : Number(e.target.value))}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1.5">Longitude (optional)</label>
                <Input
                  type="number"
                  step="any"
                  value={longitude ?? ''}
                  onChange={(e) => setLongitude(e.target.value === '' ? null : Number(e.target.value))}
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Review & Submit */}
        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-[#14263D]">Review &amp; submit complaint</h2>
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/50">
              <div className="p-4 flex justify-between gap-4">
                <span className="text-xs font-medium text-[#64748B]">Category</span>
                <span className="text-sm font-semibold text-[#172033]">{category}</span>
              </div>
              <div className="p-4">
                <span className="text-xs font-medium text-[#64748B]">Title &amp; Description</span>
                <p className="text-sm font-semibold text-[#172033] mt-1">{title}</p>
                <p className="text-xs text-[#64748B] mt-1 whitespace-pre-wrap">{description}</p>
              </div>
              <div className="p-4 flex justify-between gap-4">
                <span className="text-xs font-medium text-[#64748B] inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> Location
                </span>
                <span className="text-xs font-medium text-[#172033] text-right">
                  {locality}{address ? ` — ${address}` : ''}
                  {latitude !== null && longitude !== null && (
                    <span className="block civic-mono text-[11px] text-[#64748B]">
                      {latitude.toFixed(5)}, {longitude.toFixed(5)}
                    </span>
                  )}
                </span>
              </div>
              <div className="p-4 flex justify-between gap-4">
                <span className="text-xs font-medium text-[#64748B]">Evidence Photos</span>
                <span className="text-xs font-semibold text-[#172033]">{images.length} file(s) attached</span>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <strong>Advisory notice:</strong> Upon submission, CivicPulse AI will analyze your report to estimate severity, priority, and potential duplicates. These recommendations assist municipal officers and do not replace human review.
            </div>

            {uploadStatus && (
              <p className="text-xs font-medium text-[#2563EB]">{uploadStatus}</p>
            )}
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
          <Button
            variant="outline"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || submitting}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button
              variant="navy"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              disabled={!canAdvance()}
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="ai" loading={submitting} onClick={handleSubmit}>
              Submit Complaint
              <CheckCircle2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </Card>
    </DashboardLayout>
  );
}
