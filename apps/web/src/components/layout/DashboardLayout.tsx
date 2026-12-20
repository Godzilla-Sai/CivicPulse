import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  PlusCircle,
  FileText,
  Bell,
  User,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  MapPin,
  Building2,
  Users,
  Cpu,
  ShieldCheck,
  Settings,
  GitMerge,
  Search,
} from 'lucide-react';
import type { NotificationItem } from '@civicpulse/shared';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../lib/api';
import { cn } from '../../lib/utils';
import { LogoMark } from '../ui/primitives';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

export function DashboardLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<{ items: NotificationItem[]; unreadCount: number }>('/api/notifications'),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });

  const unreadCount = notifData?.unreadCount ?? 0;

  const citizenNav: NavItem[] = [
    { to: '/dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
    { to: '/report', label: 'Report Issue', icon: <PlusCircle className="h-4 w-4" /> },
    { to: '/complaints', label: 'My Complaints', icon: <FileText className="h-4 w-4" /> },
    { to: '/map', label: 'City Map', icon: <MapPin className="h-4 w-4" /> },
    { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { to: '/profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
  ];

  const authorityNav: NavItem[] = [
    { to: '/authority', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
    { to: '/complaints', label: 'Assigned Complaints', icon: <FileText className="h-4 w-4" /> },
    { to: '/analytics', label: 'Dept. Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { to: '/map', label: 'City Map', icon: <MapPin className="h-4 w-4" /> },
    { to: '/admin/duplicates', label: 'Duplicate Review', icon: <GitMerge className="h-4 w-4" /> },
    { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { to: '/profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
  ];

  const adminNav: NavItem[] = [
    { to: '/admin', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
    { to: '/complaints', label: 'All Complaints', icon: <FileText className="h-4 w-4" /> },
    { to: '/admin/departments', label: 'Departments', icon: <Building2 className="h-4 w-4" /> },
    { to: '/admin/users', label: 'Users', icon: <Users className="h-4 w-4" /> },
    { to: '/admin/duplicates', label: 'Duplicates', icon: <GitMerge className="h-4 w-4" /> },
    { to: '/admin/ai-monitor', label: 'AI Monitoring', icon: <Cpu className="h-4 w-4" /> },
    { to: '/analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { to: '/map', label: 'City Map', icon: <MapPin className="h-4 w-4" /> },
    { to: '/admin/audit-logs', label: 'Audit Logs', icon: <ShieldCheck className="h-4 w-4" /> },
    { to: '/admin/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const navItems =
    user?.role === 'ADMIN' ? adminNav : user?.role === 'AUTHORITY' ? authorityNav : citizenNav;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (q) {
      navigate(`/complaints?search=${encodeURIComponent(q)}`);
      setQuickSearch('');
    }
  };

  const isActive = (item: NavItem) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#14263D] text-slate-200">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
        <Link to="/" className={cn('overflow-hidden', collapsed && 'lg:hidden')}>
          <LogoMark light />
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-300 hover:bg-white/10"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1">
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            onClick={() => setMobileOpen(false)}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
              isActive(item)
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-slate-300 hover:bg-white/10 hover:text-white',
              collapsed && 'lg:justify-center lg:px-0',
            )}
            title={collapsed ? item.label : undefined}
          >
            <span className="shrink-0">{item.icon}</span>
            <span className={cn('truncate', collapsed && 'lg:hidden')}>{item.label}</span>
            {item.to === '/notifications' && unreadCount > 0 && (
              <span
                className={cn(
                  'ml-auto rounded-full bg-[#F58220] text-white text-[10px] font-bold px-1.5 py-0.5 leading-none',
                  collapsed && 'lg:hidden',
                )}
              >
                {unreadCount}
              </span>
            )}
          </Link>
        ))}
      </nav>

      <div className="p-3 border-t border-white/10">
        {user && (
          <div className={cn('px-2 py-2 rounded-lg bg-white/5 mb-2', collapsed && 'lg:hidden')}>
            <p className="text-xs font-semibold text-white truncate">{user.fullName}</p>
            <p className="text-[11px] text-slate-300 truncate">{user.role}{user.departmentName ? ` · ${user.departmentName}` : ''}</p>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className={cn(
            'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-red-500/20 hover:text-red-200 transition-colors cursor-pointer',
            collapsed && 'lg:justify-center lg:px-0',
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className={cn(collapsed && 'lg:hidden')}>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F9FC]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block sticky top-0 h-screen shrink-0 transition-[width] duration-200',
          collapsed ? 'w-[72px]' : 'w-[248px]',
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs text-[#64748B] hidden sm:flex items-center gap-1.5 truncate">
              <Link to="/" className="hover:text-[#172033]">CivicPulse AI</Link>
              <span>/</span>
              <span className="text-[#172033] font-medium truncate">{title}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search ID, title, locality..."
                className="h-9 w-56 lg:w-64 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-[#172033] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
              />
            </form>

            <Link
              to="/notifications"
              className="relative h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] rounded-full bg-[#F58220] text-white text-[10px] font-bold flex items-center justify-center px-1">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <Link
              to="/profile"
              className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            >
              <div className="h-6 w-6 rounded-full bg-[#14263D] text-white text-xs font-semibold flex items-center justify-center">
                {user?.fullName.slice(0, 1).toUpperCase() ?? 'U'}
              </div>
              <span className="hidden sm:inline text-xs font-medium text-[#172033] max-w-[120px] truncate">
                {user?.fullName.split(' ')[0]}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#14263D]">{title}</h1>
              {subtitle && <p className="text-sm text-[#64748B] mt-1">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
