import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { loginSchema, registerSchema, passwordResetRequestSchema, passwordResetConfirmSchema } from '@civicpulse/shared';
import { useAuth, defaultRouteForRole } from '../hooks/useAuth';
import { apiRequest } from '../lib/api';
import { Button, Input, LogoMark } from '../components/ui/primitives';
import { useToast } from '../components/ui/toast';

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-center items-center p-4">
      <Link to="/" className="mb-6">
        <LogoMark />
      </Link>
      <div className="w-full max-w-md civic-card p-7">
        <h1 className="text-2xl font-bold text-[#14263D]">{title}</h1>
        <p className="text-sm text-[#64748B] mt-1">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
      <div className="mt-6 flex items-center gap-1.5 text-xs text-[#64748B]">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        <span>PBKDF2-SHA256 hashed credentials · HttpOnly session cookies · Server-side RBAC</span>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setErrorMsg(null);
    try {
      const user = await login(values.email, values.password);
      toast(`Welcome back, ${user.fullName.split(' ')[0]}!`, { kind: 'success' });
      const redirect = params.get('redirect');
      navigate(redirect && redirect.startsWith('/') ? redirect : defaultRouteForRole(user.role));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in');
    }
  };

  return (
    <AuthShell
      title="Sign in to CivicPulse AI"
      subtitle="Access your citizen, department authority, or administrator portal."
    >
      {errorMsg && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-[#172033] mb-1.5">
            Email address
          </label>
          <Input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" {...form.register('email')} />
          {form.formState.errors.email && (
            <p className="text-xs text-red-600 mt-1">{form.formState.errors.email.message}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="login-password" className="text-xs font-medium text-[#172033]">
              Password
            </label>
            <Link to="/forgot-password" className="text-xs text-[#2563EB] hover:underline">
              Forgot password?
            </Link>
          </div>
          <Input id="login-password" type="password" autoComplete="current-password" {...form.register('password')} />
          {form.formState.errors.password && (
            <p className="text-xs text-red-600 mt-1">{form.formState.errors.password.message}</p>
          )}
        </div>

        <Button type="submit" variant="navy" className="w-full" loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-[#64748B]">
        New citizen?{' '}
        <Link to="/register" className="font-semibold text-[#2563EB] hover:underline">
          Create an account
        </Link>
      </div>
      <p className="mt-3 text-[11px] text-center text-[#64748B]">
        Demo accounts for local evaluation are documented in <code className="civic-mono">README.md</code>.
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', phone: '' },
  });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setErrorMsg(null);
    try {
      await registerUser({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        phone: values.phone || undefined,
      });
      toast('Account created successfully', { kind: 'success' });
      navigate('/dashboard');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register');
    }
  };

  return (
    <AuthShell
      title="Create a citizen account"
      subtitle="Report public infrastructure issues and track progress transparently."
    >
      {errorMsg && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="block text-xs font-medium text-[#172033] mb-1.5">Full name</label>
          <Input id="reg-name" placeholder="e.g., Meera Krishnan" {...form.register('fullName')} />
          {form.formState.errors.fullName && <p className="text-xs text-red-600 mt-1">{form.formState.errors.fullName.message}</p>}
        </div>
        <div>
          <label htmlFor="reg-email" className="block text-xs font-medium text-[#172033] mb-1.5">Email address</label>
          <Input id="reg-email" type="email" autoComplete="email" placeholder="you@example.com" {...form.register('email')} />
          {form.formState.errors.email && <p className="text-xs text-red-600 mt-1">{form.formState.errors.email.message}</p>}
        </div>
        <div>
          <label htmlFor="reg-phone" className="block text-xs font-medium text-[#172033] mb-1.5">Phone (optional)</label>
          <Input id="reg-phone" placeholder="+91 98400 00000" {...form.register('phone')} />
        </div>
        <div>
          <label htmlFor="reg-password" className="block text-xs font-medium text-[#172033] mb-1.5">Password</label>
          <Input id="reg-password" type="password" autoComplete="new-password" placeholder="Min. 8 chars with letter & number" {...form.register('password')} />
          {form.formState.errors.password && <p className="text-xs text-red-600 mt-1">{form.formState.errors.password.message}</p>}
        </div>

        <Button type="submit" variant="navy" className="w-full" loading={form.formState.isSubmitting}>
          Create Account
        </Button>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-[#64748B]">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">Sign in</Link>
      </div>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [devToken, setDevToken] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mode, setMode] = useState<'request' | 'confirm'>('request');

  const reqForm = useForm<z.infer<typeof passwordResetRequestSchema>>({
    resolver: zodResolver(passwordResetRequestSchema),
  });
  const confirmForm = useForm<z.infer<typeof passwordResetConfirmSchema>>({
    resolver: zodResolver(passwordResetConfirmSchema),
  });

  const onRequest = async (values: z.infer<typeof passwordResetRequestSchema>) => {
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ requested: boolean; devResetToken?: string }>(
        '/api/auth/password-reset/request',
        { method: 'POST', json: values },
      );
      if (res.devResetToken) {
        setDevToken(res.devResetToken);
        confirmForm.setValue('token', res.devResetToken);
      }
      setMode('confirm');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed');
    }
  };

  const onConfirm = async (values: z.infer<typeof passwordResetConfirmSchema>) => {
    setErrorMsg(null);
    try {
      await apiRequest('/api/auth/password-reset/confirm', { method: 'POST', json: values });
      setDone(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset password');
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="Recover access securely with a one-time reset token.">
      {done ? (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
          <p className="text-sm text-[#172033]">Your password has been updated and previous sessions were revoked.</p>
          <Link to="/login"><Button variant="navy" className="w-full">Return to Sign in</Button></Link>
        </div>
      ) : (
        <>
          {errorMsg && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{errorMsg}</div>
          )}
          {mode === 'request' ? (
            <form onSubmit={reqForm.handleSubmit(onRequest)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1.5">Registered email</label>
                <Input type="email" {...reqForm.register('email')} />
              </div>
              <Button type="submit" variant="navy" className="w-full" loading={reqForm.formState.isSubmitting}>
                Request reset token
              </Button>
            </form>
          ) : (
            <form onSubmit={confirmForm.handleSubmit(onConfirm)} className="space-y-4">
              {devToken && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <strong>Development mode:</strong> No email provider configured. Token pre-filled below.
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1.5">Reset token</label>
                <Input className="civic-mono text-xs" {...confirmForm.register('token')} />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1.5">New password</label>
                <Input type="password" {...confirmForm.register('newPassword')} />
              </div>
              <Button type="submit" variant="navy" className="w-full" loading={confirmForm.formState.isSubmitting}>
                Update password
              </Button>
            </form>
          )}
          <div className="mt-4 text-center text-xs">
            <Link to="/login" className="text-[#2563EB] hover:underline">Back to sign in</Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
