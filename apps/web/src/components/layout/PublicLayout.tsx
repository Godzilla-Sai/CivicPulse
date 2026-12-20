import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth, defaultRouteForRole } from '../../hooks/useAuth';
import { Button, LogoMark } from '../ui/primitives';

export function PublicNavbar() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="shrink-0">
          <LogoMark />
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#64748B]">
          <a href="/#top" className="hover:text-[#14263D] transition-colors">Home</a>
          <a href="/#how-it-works" className="hover:text-[#14263D] transition-colors">How It Works</a>
          <a href="/#features" className="hover:text-[#14263D] transition-colors">Features</a>
          <Link to="/map" className="hover:text-[#14263D] transition-colors">City Map</Link>
          <a href="/#about" className="hover:text-[#14263D] transition-colors">About</a>
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          {user ? (
            <Link to={defaultRouteForRole(user.role)}>
              <Button variant="outline" size="sm">Open Dashboard</Button>
            </Link>
          ) : (
            <Link to="/login">
              <Button variant="ghost" size="sm">Log in</Button>
            </Link>
          )}
          <Link to={user ? '/report' : '/login?redirect=/report'}>
            <Button variant="navy" size="sm">Report an Issue</Button>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="md:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600"
          aria-label="Toggle navigation"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
          <div className="flex flex-col space-y-2 text-sm font-medium text-[#172033]">
            <a href="/#top" onClick={() => setOpen(false)} className="py-1.5">Home</a>
            <a href="/#how-it-works" onClick={() => setOpen(false)} className="py-1.5">How It Works</a>
            <a href="/#features" onClick={() => setOpen(false)} className="py-1.5">Features</a>
            <Link to="/map" onClick={() => setOpen(false)} className="py-1.5">City Map</Link>
            <a href="/#about" onClick={() => setOpen(false)} className="py-1.5">About</a>
          </div>
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
            {user ? (
              <Link to={defaultRouteForRole(user.role)} onClick={() => setOpen(false)}>
                <Button variant="outline" className="w-full">Open Dashboard</Button>
              </Link>
            ) : (
              <Link to="/login" onClick={() => setOpen(false)}>
                <Button variant="outline" className="w-full">Log in</Button>
              </Link>
            )}
            <Link to="/report" onClick={() => setOpen(false)}>
              <Button variant="navy" className="w-full">Report an Issue</Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="bg-[#14263D] text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div>
          <LogoMark light />
          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
            Turning Citizen Reports into Intelligent City Action. Powered by Cloudflare Workers, D1, R2, Queues, and Workers AI.
          </p>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-white mb-3">Platform</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><a href="/#how-it-works" className="hover:text-white">How It Works</a></li>
            <li><a href="/#features" className="hover:text-white">Features</a></li>
            <li><Link to="/map" className="hover:text-white">Live Issue Map</Link></li>
            <li><Link to="/report" className="hover:text-white">Report an Issue</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-white mb-3">Resources</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><a href="/#about" className="hover:text-white">About CivicPulse AI</a></li>
            <li><Link to="/login" className="hover:text-white">Authority Portal</Link></li>
            <li><a href="/#impact" className="hover:text-white">Live Statistics</a></li>
            <li><a href="/#faq" className="hover:text-white">Help &amp; Guidance</a></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-white mb-3">Governance</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><span className="text-slate-400">Privacy Policy (Demo)</span></li>
            <li><span className="text-slate-400">Terms of Service (Demo)</span></li>
            <li><span className="text-slate-400">Contact: civicpulse@local.demo</span></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 px-4 text-center text-xs text-slate-400">
        CivicPulse AI · Advisory AI outputs require human authority verification · Seeded records represent fictional demonstration data.
      </div>
    </footer>
  );
}
