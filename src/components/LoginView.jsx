import React, { useState } from 'react'
import { ArrowLeft, Image as ImageIcon, Eye, EyeOff, RotateCcw } from 'lucide-react'

export default function LoginView({
  portal, // 'agniveer' | 'company'
  companies = [],
  activeCompanyId,
  onSelectCompany,
  onBack,
  onSuccess,
  onReset,
}) {
  const isEmployer = portal === 'company'
  const demoCreds = isEmployer
    ? {
        identifier: companies.find((c) => c.id === activeCompanyId)?.contactEmail || 'hiring@bharatfreight.in',
        password: 'demo-employer-2026',
        otp: '123456',
      }
    : {
        identifier: '9829000412',
        password: 'demo-agniveer-2026',
        otp: '123456',
      }

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [mode, setMode] = useState('password') // 'password' | 'otp'
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')

  const fillDemo = () => {
    setIdentifier(demoCreds.identifier)
    if (mode === 'otp') {
      setOtpSent(true)
      setOtp(demoCreds.otp)
    } else {
      setPassword(demoCreds.password)
    }
  }

  const handlePasswordSubmit = (e) => {
    e.preventDefault()
    onSuccess(identifier.trim())
  }

  const handleOtpSubmit = (e) => {
    e.preventDefault()
    if (!otpSent) {
      setOtpSent(true)
      return
    }
    onSuccess(identifier.trim())
  }

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setOtpSent(false)
    setOtp('')
  }

  // Theme tokens strictly matching the existing website themes
  const theme = isEmployer
    ? {
        pageBg: 'bg-[#f3f5f7] text-slate-900',
        headerBg: 'bg-[#1f262c] text-white',
        logoBox: 'bg-white text-[#1f262c]',
        brandText: 'text-white',
        portalBadge: 'border-slate-600 bg-slate-800 text-slate-300',
        backText: 'text-slate-600 hover:text-slate-950',
        cardBorder: 'border-slate-200 bg-white',
        photoBg: 'bg-[#eaedf0] border-slate-200 text-slate-500',
        photoSubtle: 'text-slate-400',
        heading: 'text-slate-950',
        label: 'text-slate-700',
        input:
          'w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1f262c] focus:outline-none',
        primaryBtn:
          'w-full rounded-md bg-[#1f262c] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#14191e]',
        secondaryBtn:
          'w-full rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50',
        footer: 'border-slate-200 bg-white text-slate-500',
        footerBtn: 'text-slate-500 hover:text-slate-900',
        portalLabel: 'Employer Console',
        photoLabel: 'Add photo: Operations & hiring facility',
        photoCaption: 'Verified employers · 4 & 6 year ex-Agniveer intake',
      }
    : {
        pageBg: 'bg-[#f6f5f1] text-[#161816]',
        headerBg: 'border-b border-[#e2e0d8] bg-white text-[#161816]',
        logoBox: 'bg-[#2d3a2e] text-[#f6f5f1]',
        brandText: 'text-[#161816]',
        portalBadge: 'border-[#d6d3c9] bg-[#f6f5f1] text-[#2d3a2e]',
        backText: 'text-stone-600 hover:text-[#161816]',
        cardBorder: 'border-[#e2e0d8] bg-white',
        photoBg: 'bg-[#eceae2] border-[#dcd9cf] text-stone-500',
        photoSubtle: 'text-stone-400',
        heading: 'text-[#161816]',
        label: 'text-stone-700',
        input:
          'w-full rounded-md border border-[#d8d5cc] bg-white px-3.5 py-2.5 text-sm text-[#161816] placeholder:text-stone-400 focus:border-[#2d3a2e] focus:outline-none',
        primaryBtn:
          'w-full rounded-md bg-[#2d3a2e] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#222c23]',
        secondaryBtn:
          'w-full rounded-md border border-[#d8d5cc] bg-white px-4 py-2.5 text-sm font-medium text-stone-700 transition hover:border-stone-400 hover:bg-stone-50',
        footer: 'border-[#e2e0d8] bg-white text-stone-500',
        footerBtn: 'text-stone-500 hover:text-[#161816]',
        portalLabel: 'Agniveer Portal',
        photoLabel: 'Add photo: Army training ground',
        photoCaption: 'Ex-Agniveer registry · 4 & 6 year service tenure',
      }

  return (
    <div className={`flex min-h-screen flex-col ${theme.pageBg}`}>
      {/* Slim Header Matching Portal Theme */}
      <header className={`sticky top-0 z-30 ${theme.headerBg}`}>
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-2.5 text-left"
              title="Back to portal selection"
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-[3px] text-[10px] font-bold tracking-tight ${theme.logoBox}`}
              >
                SC
              </span>
              <span className={`text-sm font-semibold tracking-[0.04em] ${theme.brandText}`}>
                SWASTIK CMD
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

      {/* Main Website-Proportioned Login Layout */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-5 py-10 sm:py-14">
        <div className={`w-full overflow-hidden rounded-md border ${theme.cardBorder}`}>
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Photo / Visual Slot (mirrors reference screen's clean curved placeholder) */}
            <div className="flex flex-col justify-between p-6 pb-0 sm:p-8 md:col-span-6 md:border-r md:border-inherit md:pb-8">
              <button
                type="button"
                onClick={onBack}
                className={`mb-5 inline-flex w-fit items-center gap-1.5 text-xs font-medium transition md:hidden ${theme.backText}`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>

              <div
                className={`flex aspect-[16/10] w-full flex-col items-center justify-center gap-2.5 rounded-xl rounded-br-[44px] border px-6 text-center md:aspect-[4/3] ${theme.photoBg}`}
              >
                <ImageIcon className={`h-6 w-6 ${theme.photoSubtle}`} />
                <p className="text-xs font-medium">{theme.photoLabel}</p>
              </div>

              <p className={`mt-4 hidden font-mono text-[11px] md:block ${theme.photoSubtle}`}>
                {theme.photoCaption}
              </p>
            </div>

            {/* Clean Login Form */}
            <div className="flex flex-col justify-center p-6 sm:p-8 md:col-span-6 md:p-10">
              <button
                type="button"
                onClick={() => (mode === 'otp' ? switchMode('password') : onBack())}
                className={`mb-5 hidden w-fit items-center gap-1.5 text-xs font-medium transition md:inline-flex ${theme.backText}`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {mode === 'otp' ? 'Back to password' : 'Back'}
              </button>

              <h1 className={`font-mono text-2xl font-medium tracking-tight ${theme.heading}`}>
                {mode === 'password' ? 'Log in' : 'Get an OTP'}
              </h1>

              {mode === 'password' ? (
                <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
                  {isEmployer && companies.length > 0 && (
                    <div>
                      <label
                        htmlFor="login-company"
                        className={`mb-1.5 block text-xs font-medium ${theme.label}`}
                      >
                        Registered company
                      </label>
                      <select
                        id="login-company"
                        value={activeCompanyId}
                        onChange={(e) => onSelectCompany?.(e.target.value)}
                        className={theme.input}
                      >
                        {companies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="login-identifier"
                      className={`mb-1.5 block text-xs font-medium ${theme.label}`}
                    >
                      Mobile number or email
                    </label>
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Your registered one"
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
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Your password"
                        className={`${theme.input} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 transition ${theme.photoSubtle} hover:opacity-80`}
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
                    <button type="submit" className={theme.primaryBtn}>
                      Log in
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('otp')}
                      className={theme.secondaryBtn}
                    >
                      Forgot password? Get an OTP
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-inherit pt-3 text-[11px] opacity-75">
                    <span className="font-mono">
                      Demo: {demoCreds.identifier} / {demoCreds.password}
                    </span>
                    <button
                      type="button"
                      onClick={fillDemo}
                      className="font-medium underline underline-offset-4 hover:opacity-100"
                    >
                      Fill demo
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleOtpSubmit} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="otp-identifier"
                      className={`mb-1.5 block text-xs font-medium ${theme.label}`}
                    >
                      Mobile number or email
                    </label>
                    <input
                      id="otp-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Your registered one"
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
                        id="otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        autoFocus
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter OTP"
                        className={`${theme.input} font-mono tracking-widest`}
                      />
                    </div>
                  )}

                  <div className="space-y-2.5 pt-2">
                    <button type="submit" className={theme.primaryBtn}>
                      {otpSent ? 'Verify & Log in' : 'Send OTP'}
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

      {/* Quiet Footer */}
      <footer className={`border-t ${theme.footer}`}>
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 px-5 py-4 text-xs sm:flex-row sm:items-center">
          <span>
            SWASTIK CMD · {theme.portalLabel} login interface.
          </span>
          <button
            type="button"
            onClick={onReset}
            className={`inline-flex shrink-0 items-center gap-1.5 transition ${theme.footerBtn}`}
          >
            <RotateCcw className="h-3 w-3" />
            Reset demo data
          </button>
        </div>
      </footer>
    </div>
  )
}
