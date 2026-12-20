import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Clock,
  CopyCheck,
  Eye,
  FileWarning,
  GitMerge,
  Layers,
  MapPin,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { PublicStats } from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { PublicFooter, PublicNavbar } from '../components/layout/PublicLayout';
import { Button } from '../components/ui/primitives';

export function LandingPage() {
  const { data: stats } = useQuery({
    queryKey: ['public-stats'],
    queryFn: () => apiRequest<PublicStats>('/api/analytics/public'),
  });

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F7F9FC]">
      <PublicNavbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#14263D] text-white">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #2563EB 0%, transparent 45%), radial-gradient(circle at 80% 70%, #F58220 0%, transparent 40%)',
          }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-medium text-blue-100 mb-6">
              <Sparkles className="h-3.5 w-3.5 text-[#F58220]" />
              <span>AI-Powered Civic Intelligence · Built on Cloudflare Edge</span>
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.1]">
              Your City. Your Voice.{' '}
              <span className="text-[#F58220]">Smarter Action.</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              CivicPulse AI transforms citizen infrastructure reports into structured intelligence—automatically classifying issues, scoring priority, detecting duplicate reports, recommending departments, and tracking transparent resolution end to end.
            </p>
            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link to="/report">
                <Button variant="ai" size="lg">
                  Report an Issue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#how-it-works">
                <Button
                  variant="outline"
                  size="lg"
                  className="bg-white/10 border-white/25 text-white hover:bg-white/20"
                >
                  Explore How It Works
                </Button>
              </a>
            </div>
            <p className="mt-5 text-xs text-slate-400">
              AI triage recommendations are advisory only and always reviewed by authorized municipal officers.
            </p>
          </div>

          {/* Interactive-style Operations Preview Panel */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white text-[#172033] shadow-2xl border border-white/20 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-semibold text-[#14263D] uppercase tracking-wider">Civic Operations Pipeline</p>
                  <p className="text-[11px] text-[#64748B]">Live triage architecture</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Operational
                </span>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="civic-mono text-[11px] font-semibold text-[#2563EB]">1. CITIZEN REPORT</span>
                    <span className="text-[11px] text-[#64748B]">D1 + R2 Evidence</span>
                  </div>
                  <p className="text-sm font-medium text-[#172033] mt-1">
                    “Large pothole beside bus stand affecting evening two-wheeler traffic.”
                  </p>
                </div>

                <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="civic-mono text-[11px] font-semibold text-[#F58220] flex items-center gap-1">
                      <BrainCircuit className="h-3.5 w-3.5" /> 2. WORKERS AI TRIAGE
                    </span>
                    <span className="rounded-full bg-orange-500/15 text-orange-800 px-2 py-0.5 text-[11px] font-semibold">
                      High · 84/100
                    </span>
                  </div>
                  <p className="text-xs text-[#172033] mt-1.5">
                    Category: <strong>Road Damage</strong> · Dept: <strong>Road Maintenance</strong>
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Explainable score: Severity (40%) + Safety (30%) + Impact (20%) + Evidence (10%)
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3">
                    <p className="civic-mono text-[10px] font-semibold text-[#2563EB]">3. DUPLICATE CHECK</p>
                    <p className="text-xs font-medium text-[#172033] mt-1">Geo + Keyword + Vectorize</p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">Flagged for human review</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                    <p className="civic-mono text-[10px] font-semibold text-emerald-700">4. RESOLUTION</p>
                    <p className="text-xs font-medium text-[#172033] mt-1">Audited Status Trail</p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">Citizen feedback loop</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Impact Strip (Real D1 counts only) */}
      <section id="impact" className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#64748B]">
              Live Platform Database Metrics
            </h2>
            {stats?.isDemoSeeded && (
              <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-full">
                Includes fictional demonstration seed records
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-3xl font-bold text-[#14263D] tabular-nums">
                {stats ? stats.totalComplaints : '—'}
              </p>
              <p className="text-sm text-[#64748B] mt-1">Total Reports Recorded</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-emerald-600 tabular-nums">
                {stats ? stats.resolvedComplaints : '—'}
              </p>
              <p className="text-sm text-[#64748B] mt-1">Issues Resolved</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-[#2563EB] tabular-nums">
                {stats ? stats.activeDepartments : '—'}
              </p>
              <p className="text-sm text-[#64748B] mt-1">Active Departments</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-[#F58220] tabular-nums">
                {stats ? `${stats.avgResolutionHours}h` : '—'}
              </p>
              <p className="text-sm text-[#64748B] mt-1">Average Resolution Time</p>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F58220]">The Challenge</p>
          <h2 className="text-3xl font-bold text-[#14263D] mt-2 tracking-tight">
            Why traditional complaint portals fall short
          </h2>
          <p className="text-[#64748B] mt-3">
            Municipal teams are overwhelmed by unstructured reports across silos, making urgent hazards harder to isolate and slow to resolve.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-10">
          {[
            { icon: <Layers className="h-5 w-5" />, title: 'Fragmented systems', desc: 'Disconnected hotlines and paper logs prevent unified tracking across departments.' },
            { icon: <Clock className="h-5 w-5" />, title: 'Delayed prioritization', desc: 'Critical safety hazards wait in the same queue as minor maintenance requests.' },
            { icon: <CopyCheck className="h-5 w-5" />, title: 'Duplicate reporting', desc: 'Multiple citizens report the same hazard, inflating backlogs and wasting dispatches.' },
            { icon: <Eye className="h-5 w-5" />, title: 'Lack of transparency', desc: 'Residents receive little visibility into assignment, progress, or actual resolution.' },
          ].map((item) => (
            <div key={item.title} className="civic-card p-5">
              <div className="h-10 w-10 rounded-xl bg-red-50 text-[#DC2626] flex items-center justify-center mb-4">
                {item.icon}
              </div>
              <h3 className="font-semibold text-[#14263D]">{item.title}</h3>
              <p className="text-sm text-[#64748B] mt-1.5 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Solution & Features Section */}
      <section id="features" className="bg-white border-y border-slate-200 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">The Solution</p>
            <h2 className="text-3xl font-bold text-[#14263D] mt-2 tracking-tight">
              Intelligent civic operations from report to resolution
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-10">
            {[
              { icon: <BrainCircuit className="h-5 w-5" />, color: 'bg-orange-50 text-[#F58220]', title: 'AI Issue Classification', desc: 'Cloudflare Workers AI parses free-text reports into strict, Zod-validated categories, summaries, keywords, and recommended actions.' },
              { icon: <TrendingUp className="h-5 w-5" />, color: 'bg-blue-50 text-[#2563EB]', title: 'Explainable Priority Scoring', desc: 'Transparent 0–100 weighted model combining severity (40%), safety (30%), population impact (20%), and evidence (10%).' },
              { icon: <GitMerge className="h-5 w-5" />, color: 'bg-indigo-50 text-indigo-600', title: 'Two-Layer Duplicate Detection', desc: 'Combines geographic proximity, category, timing, and keywords with optional Vectorize embeddings — always reviewed by humans.' },
              { icon: <MapPin className="h-5 w-5" />, color: 'bg-emerald-50 text-emerald-600', title: 'Geospatial Visualization', desc: 'Interactive MapLibre GL dashboard displays severity-coded complaints and highlights locality hotspots.' },
              { icon: <ShieldCheck className="h-5 w-5" />, color: 'bg-slate-100 text-[#14263D]', title: 'Role-Based Access & Audits', desc: 'Server-enforced Citizen, Authority, and Administrator permissions with full status history and immutable audit logging.' },
              { icon: <FileWarning className="h-5 w-5" />, color: 'bg-amber-50 text-amber-700', title: 'Secure R2 Evidence Storage', desc: 'Validated JPEG/PNG/WebP photographs stored privately in Cloudflare R2 and served only to authorized roles.' },
            ].map((feat) => (
              <div key={feat.title} className="civic-card p-6 hover:border-blue-300 transition-colors">
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center mb-4 ${feat.color}`}>
                  {feat.icon}
                </div>
                <h3 className="font-semibold text-[#14263D]">{feat.title}</h3>
                <p className="text-sm text-[#64748B] mt-2 leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5-Step How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">Workflow</p>
          <h2 className="text-3xl font-bold text-[#14263D] mt-2 tracking-tight">How CivicPulse AI works</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-12">
          {[
            { step: '01', title: 'Citizen Reports', desc: 'Submit issue details, R2 photo evidence, and optional map location.' },
            { step: '02', title: 'AI Analysis', desc: 'Workers AI classifies, summarizes, and calculates weighted priority.' },
            { step: '03', title: 'Duplicate Check', desc: 'Geo, keyword, and semantic layers flag similar active reports.' },
            { step: '04', title: 'Dept. Action', desc: 'Officers accept assignments, log progress, and upload fix evidence.' },
            { step: '05', title: 'Feedback Loop', desc: 'Citizens track every milestone and rate resolution quality.' },
          ].map((s) => (
            <div key={s.step} className="civic-card p-5 relative">
              <span className="civic-mono text-xs font-bold text-[#F58220] bg-orange-50 px-2 py-1 rounded">
                STEP {s.step}
              </span>
              <h3 className="font-semibold text-[#14263D] mt-3">{s.title}</h3>
              <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* About / Trust CTA */}
      <section id="about" className="bg-[#14263D] text-white py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold tracking-tight">Ready to build smarter civic response?</h2>
          <p className="text-slate-300 mt-3 max-w-2xl mx-auto">
            Submit a report as a citizen, triage assigned work as a department officer, or oversee system-wide operations as an administrator.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3.5">
            <Link to="/register">
              <Button variant="ai" size="lg">
                Create Citizen Account
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="outline" size="lg" className="bg-white/10 border-white/25 text-white hover:bg-white/20">
                <CheckCircle2 className="h-4 w-4" />
                Sign In to Portal
              </Button>
            </Link>
          </div>
          <p id="faq" className="mt-6 text-xs text-slate-400">
            Note: This deployment uses fictional Chennai demonstration data for evaluation.
          </p>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
