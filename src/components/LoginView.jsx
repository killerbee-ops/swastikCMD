import React, { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, ShieldCheck, Lock, FileCheck2 } from 'lucide-react'
import { isValidIdentifier } from '../utils/helpers'

export default function LoginView({
  portal, // 'agniveer' | 'company' | 'admin'
  otpEnabled = false,
  onBack,
  onLogin,
  onRequestOtp,
  onVerifyOtp,
  onSuccess,
}) {
  const isEmployer = portal === 'company'
  const isAdmin = portal === 'admin'

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [mode, setMode] = useState('password') // 'password' | 'otp'
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [otpNotice, setOtpNotice] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    const cleanId = identifier.trim()
    if (!isValidIdentifier(cleanId)) {
      setError('Enter a valid 10-digit Indian mobile number or email address')
      return
    }
    if (!password || password.length < 8) {
      setError('Enter a valid password (at least 8 characters)')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      await onLogin({ identifier: cleanId, password, portal })
      onSuccess()
    } catch (err) {
      setError(err.message || 'Sign-in failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleOtpSubmit = async (e) => {
    e.preventDefault()
    const cleanId = identifier.trim()
    if (!isValidIdentifier(cleanId)) {
      setError('Enter a valid 10-digit Indian mobile number or email address')
      return
    }
    if (otpSent && !/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit OTP sent to your registered mobile or email')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      if (!otpSent) {
        await onRequestOtp({ identifier: cleanId, portal })
        setOtpSent(true)
        setOtpNotice('A 6-digit OTP has been sent to your registered mobile/email.')
      } else {
        await onVerifyOtp({ identifier: cleanId, otp: otp.trim(), portal })
        onSuccess()
      }
    } catch (err) {
      setError(err.message || 'OTP verification failed')
    } finally {
      setSubmitting(false)
    }
  }

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setOtpSent(false)
    setOtp('')
    setOtpNotice('')
    setError('')
  }

  const theme = isEmployer
    ? {
        pageBg: 'bg-[#f3f5f7] text-slate-900',
        headerBg: 'bg-[#1f262c] text-white',
        brandText: 'text-white',
        portalBadge: 'border-slate-600 bg-slate-800 text-slate-300',
        backText: 'text-slate-600 hover:text-slate-950',
        cardBorder: 'border-slate-200 bg-white',
        panelBg: 'bg-[#1f262c] text-slate-100',
        panelSub: 'text-slate-400',
        panelRule: 'border-slate-700/80',
        heading: 'text-slate-950',
        label: 'text-slate-700',
        input:
          'w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1f262c] focus:outline-none',
        primaryBtn:
          'w-full rounded-md bg-[#1f262c] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#14191e] disabled:opacity-50',
        secondaryBtn:
          'w-full rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50',
        footer: 'border-slate-200 bg-white text-slate-500',
        portalLabel: 'Employer Console',
        idLabel: 'Work email or mobile number',
        panelTag: 'EMPLOYER ACCESS',
        panelTitle: 'Verified ex-Agniveer hiring console',
        panelDesc:
          'Access candidate service profiles, filter by wing and 4 or 6 year tenure, and request consent-gated verification.',
        points: [
          { icon: ShieldCheck, text: 'PSARA, GSTIN & CIN verified employer registry' },
          { icon: Lock, text: 'Masked IDs — opened only on candidate approval' },
          { icon: FileCheck2, text: 'Structured hiring pipeline & confirmed joining' },
        ],
      }
    : {
        pageBg: 'bg-[#f6f5f1] text-[#161816]',
        headerBg: 'border-b border-[#e2e0d8] bg-white text-[#161816]',
        brandText: 'text-[#161816]',
        portalBadge: 'border-[#d6d3c9] bg-[#f6f5f1] text-[#2d3a2e]',
        backText: 'text-stone-600 hover:text-[#161816]',
        cardBorder: 'border-[#e2e0d8] bg-white',
        panelBg: 'bg-[#2d3a2e] text-[#f6f5f1]',
        panelSub: 'text-stone-300',
        panelRule: 'border-white/15',
        heading: 'text-[#161816]',
        label: 'text-stone-700',
        input:
          'w-full rounded-md border border-[#d8d5cc] bg-white px-3.5 py-2.5 text-sm text-[#161816] placeholder:text-stone-400 focus:border-[#2d3a2e] focus:outline-none',
        primaryBtn:
          'w-full rounded-md bg-[#2d3a2e] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#222c23] disabled:opacity-50',
        secondaryBtn:
          'w-full rounded-md border border-[#d8d5cc] bg-white px-4 py-2.5 text-sm font-medium text-stone-700 transition hover:border-stone-400 hover:bg-stone-50',
        footer: 'border-[#e2e0d8] bg-white text-stone-500',
        portalLabel: isAdmin ? 'Verification Desk' : 'Agniveer Portal',
        idLabel: isAdmin ? 'Admin email or mobile' : 'Mobile number or email',
        panelTag: isAdmin ? 'VERIFICATION OFFICER' : 'EX-AGNIVEER ACCESS',
        panelTitle: isAdmin
          ? 'Document & employer verification desk'
          : 'Your service record, skills & transition hub',
        panelDesc: isAdmin
          ? 'Confirm Agniveer discharge and skill records, verify employer PSARA/GSTIN filings, and moderate reported job posts.'
          : 'Keep your 4 or 6 year discharge documents, personal habits, and abilities verified and ready for trusted employers.',
        points: isAdmin
          ? [
              { icon: ShieldCheck, text: 'Confirm authenticity of service & exit records' },
              { icon: Lock, text: 'Verify employer CIN, GSTIN & PSARA compliance' },
              { icon: FileCheck2, text: 'Review and resolve flagged job listings' },
            ]
          : [
              { icon: ShieldCheck, text: '100% free for ex-Agniveers across all wings' },
              { icon: Lock, text: 'Aadhaar, PAN & DOB stay masked until you approve' },
              { icon: FileCheck2, text: 'Time-bound employer access — revoke anytime' },
            ],
      }

  return (
    <div className={`flex min-h-screen flex-col ${theme.pageBg}`}>
      <header className={`sticky top-0 z-30 ${theme.headerBg}`}>
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-2.5 text-left"
              title="Back to portal selection"
            >
              <img
                src="/logo.png?v=3"
                alt="EX-SERVICEMEN RESETTLEMENT HUB"
                className="h-9 w-auto shrink-0 rounded-[4px] bg-white px-1 py-0.5 object-contain"
              />
              <span className={`text-sm font-semibold tracking-[0.03em] ${theme.brandText}`}>
                EX-SERVICEMEN RESETTLEMENT HUB
              </span>
            </button>
            <span
              className={`hidden rounded-[3px] border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider sm:inline-block ${theme.portalBadge}`}
            >
              {theme.portalLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onBack}
            className={`inline-flex items-center gap-1.5 text-xs transition ${
              isEmployer
                ? 'text-slate-300 hover:text-white'
                : 'text-stone-500 hover:text-[#161816]'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-5 py-10 sm:py-14">
        <div className={`w-full overflow-hidden rounded-md border ${theme.cardBorder}`}>
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Architectural Theme Panel */}
            <div className="flex flex-col justify-between p-6 pb-0 sm:p-8 md:col-span-6 md:border-r md:border-inherit md:pb-8">
              <div
                className={`flex h-full flex-col justify-between rounded-xl rounded-br-[44px] p-6 sm:p-8 ${theme.panelBg}`}
              >
                <div>
                  <p className={`font-mono text-[10px] uppercase tracking-widest ${theme.panelSub}`}>
                    {theme.panelTag}
                  </p>
                  <h2 className="mt-2.5 text-lg font-semibold leading-snug sm:text-xl">
                    {theme.panelTitle}
                  </h2>
                  <p className={`mt-2 text-xs leading-relaxed ${theme.panelSub}`}>
                    {theme.panelDesc}
                  </p>
                </div>

                <ul className={`mt-8 space-y-3 border-t pt-5 text-xs ${theme.panelRule}`}>
                  {theme.points.map(({ icon: Icon, text }) => (
                    <li key={text} className="flex items-start gap-2.5">
                      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-80" />
                      <span className="leading-relaxed opacity-95">{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Clean Login Form */}
            <div className="flex flex-col justify-center p-6 sm:p-8 md:col-span-6 md:p-10">
              <button
                type="button"
                onClick={() => (mode === 'otp' ? switchMode('password') : onBack())}
                className={`mb-5 inline-flex w-fit items-center gap-1.5 text-xs font-medium transition ${theme.backText}`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {mode === 'otp' ? 'Back to password' : 'Back'}
              </button>

              <h1 className={`font-mono text-2xl font-medium tracking-tight ${theme.heading}`}>
                {mode === 'otp' && otpEnabled ? 'Get an OTP' : 'Log in'}
              </h1>

              {error && (
                <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {error}
                </div>
              )}

              {otpNotice && (
                <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  {otpNotice}
                </div>
              )}

              {mode === 'password' || !otpEnabled ? (
                <form noValidate onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="login-identifier"
                      className={`mb-1.5 block text-xs font-medium ${theme.label}`}
                    >
                      {theme.idLabel}
                    </label>
                    <input
                      required
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter registered mobile or email"
                      className={theme.input}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className={`mb-1.5 block text-xs font-medium ${theme.label}`}
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        required
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className={`${theme.input} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 transition hover:text-stone-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2">
                    <button type="submit" disabled={submitting} className={theme.primaryBtn}>
                      {submitting ? 'Signing in...' : 'Log in'}
                    </button>
                    {otpEnabled && (
                      <button
                        type="button"
                        onClick={() => switchMode('otp')}
                        className={theme.secondaryBtn}
                      >
                        Forgot password? Get an OTP
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <form noValidate onSubmit={handleOtpSubmit} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="otp-identifier"
                      className={`mb-1.5 block text-xs font-medium ${theme.label}`}
                    >
                      {theme.idLabel}
                    </label>
                    <input
                      required
                      id="otp-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter registered mobile or email"
                      className={theme.input}
                    />
                  </div>

                  {otpSent && (
                    <div>
                      <label
                        htmlFor="otp-code"
                        className={`mb-1.5 block text-xs font-medium ${theme.label}`}
                      >
                        6-digit OTP
                      </label>
                      <input
                        required
                        id="otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        autoFocus
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit OTP"
                        className={`${theme.input} font-mono tracking-widest`}
                      />
                    </div>
                  )}

                  <div className="space-y-2.5 pt-2">
                    <button type="submit" disabled={submitting} className={theme.primaryBtn}>
                      {submitting ? 'Verifying...' : otpSent ? 'Verify & Log in' : 'Send OTP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('password')}
                      className={theme.secondaryBtn}
                    >
                      Back to password login
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className={`border-t ${theme.footer}`}>
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 px-5 py-4 text-xs sm:flex-row sm:items-center">
          <span>EX-SERVICEMEN RESETTLEMENT HUB · {theme.portalLabel}</span>
          <span className="text-[11px] opacity-80">
            Consent-gated identity & credential verification
          </span>
        </div>
      </footer>
    </div>
  )
}
