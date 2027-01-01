import React, { useState, useEffect, useCallback } from 'react'
import { ArrowLeft, LogOut } from 'lucide-react'
import { useAppState } from './hooks/useAppState'
import { ToastStack } from './components/UI'
import PortalLanding from './components/PortalLanding'
import LoginView from './components/LoginView'
import OnboardingView from './components/OnboardingView'
import AdminApprovalsView from './components/AdminApprovalsView'
import LegalComplianceView from './components/LegalComplianceView'
import DocumentsView from './components/DocumentsView'
import HabitsAbilitiesView from './components/HabitsAbilitiesView'
import JobsView from './components/JobsView'
import CompaniesConsentView from './components/CompaniesConsentView'
import CompanyDashboard from './components/CompanyDashboard'
import { initials } from './utils/helpers'

function parseHashRoute() {
  const hash = window.location.hash || '#/'
  const clean = hash.replace(/^#\/?/, '').toLowerCase()
  if (clean.startsWith('legal')) {
    const sub = clean.split('/')[1]
    const tab = ['privacy', 'terms', 'employer', 'grievance'].includes(sub) ? sub : 'privacy'
    return { portal: 'legal', tab }
  }
  if (clean.startsWith('admin')) {
    const sub = clean.split('/')[1]
    if (sub === 'login') return { portal: 'admin_login', tab: 'login' }
    return { portal: 'admin', tab: 'approvals' }
  }
  if (clean.startsWith('agniveer')) {
    const sub = clean.split('/')[1]
    if (sub === 'login') return { portal: 'agniveer_login', tab: 'login' }
    if (sub === 'register') return { portal: 'agniveer_register', tab: 'register' }
    const tab = ['profile', 'documents', 'jobs', 'companies'].includes(sub) ? sub : 'profile'
    return { portal: 'agniveer', tab }
  }
  if (clean.startsWith('company')) {
    const sub = clean.split('/')[1]
    if (sub === 'login') return { portal: 'company_login', tab: 'login' }
    if (sub === 'register') return { portal: 'company_register', tab: 'register' }
    const tab = ['roster', 'requests', 'company'].includes(sub) ? sub : 'roster'
    return { portal: 'company', tab }
  }
  return { portal: 'landing', tab: '' }
}

export default function App() {
  const {
    state,
    toasts,
    dismissToast,
    login,
    requestOtp,
    verifyOtp,
    registerAgniveer,
    registerCompany,
    logout,
    changePassword,
    updateProfile,
    addDocument,
    deleteDocument,
    addHabit,
    updateHabit,
    toggleHabitVisibility,
    deleteHabit,
    addAbility,
    updateAbility,
    toggleAbilityVisibility,
    deleteAbility,
    approveRequest,
    declineRequest,
    revokeCompanyAccess,
    shareWithCompany,
    createCompanyRequest,
    cancelRequest,
    toggleShortlist,
    updateCompanyProfile,
    addCompanyRole,
    deleteCompanyRole,
    uploadCompanyDoc,
    applyToJob,
    updateApplicationStage,
    reportJobPost,
    verifyAgniveerDoc,
    verifyCompanyDoc,
    resolveReport,
    uploadAgniveerPhoto,
    deleteAgniveerPhoto,
    uploadCompanyLogo,
    deleteCompanyLogo,
    uploadCompanyOfficeImages,
    deleteCompanyOfficeImage,
    setLanguage,
    deleteAccount,
    deleteCompanyAccount,
    withdrawConsent,
    regrantConsent,
    submitGrievance,
    resolveGrievance,
  } = useAppState()

  const [route, setRoute] = useState(parseHashRoute)

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = useCallback((path) => {
    window.location.hash = path
    setRoute(parseHashRoute())
    window.scrollTo({ top: 0 })
  }, [])

  // Guard protected portal routes once initial session check finishes
  useEffect(() => {
    if (state.loading) return
    if (route.portal === 'agniveer' && state.user?.role !== 'agniveer') {
      navigate('#/agniveer/login')
    } else if (route.portal === 'company' && state.user?.role !== 'company') {
      navigate('#/company/login')
    } else if (route.portal === 'admin' && state.user?.role !== 'admin') {
      navigate('#/admin/login')
    }
  }, [state.loading, state.user?.role, route.portal, navigate])

  const actions = {
    updateProfile,
    addDocument,
    deleteDocument,
    addHabit,
    updateHabit,
    toggleHabitVisibility,
    deleteHabit,
    addAbility,
    updateAbility,
    toggleAbilityVisibility,
    deleteAbility,
    approveRequest,
    declineRequest,
    revokeCompanyAccess,
    shareWithCompany,
    createCompanyRequest,
    cancelRequest,
    toggleShortlist,
    updateCompanyProfile,
    addCompanyRole,
    deleteCompanyRole,
    uploadCompanyDoc,
    applyToJob,
    updateApplicationStage,
    reportJobPost,
    verifyAgniveerDoc,
    verifyCompanyDoc,
    resolveReport,
    uploadAgniveerPhoto,
    deleteAgniveerPhoto,
    uploadCompanyLogo,
    deleteCompanyLogo,
    uploadCompanyOfficeImages,
    deleteCompanyOfficeImage,
    setLanguage,
    deleteAccount,
    deleteCompanyAccount,
    changePassword,
    withdrawConsent,
    regrantConsent,
    submitGrievance,
    resolveGrievance,
  }

  if (state.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f5f1] text-xs font-mono text-stone-500">
        Loading EX-SERVICEMEN RESETTLEMENT HUB...
      </div>
    )
  }

  // Portal 0: Gateway
  if (route.portal === 'landing') {
    return (
      <>
        <PortalLanding
          onEnterAgniveer={() =>
            navigate(state.user?.role === 'agniveer' ? '#/agniveer/profile' : '#/agniveer/login')
          }
          onRegisterAgniveer={() => navigate('#/agniveer/register')}
          onEnterCompany={() =>
            navigate(state.user?.role === 'company' ? '#/company/roster' : '#/company/login')
          }
          onRegisterCompany={() => navigate('#/company/register')}
          onOpenAdmin={() =>
            navigate(state.user?.role === 'admin' ? '#/admin/approvals' : '#/admin/login')
          }
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Legal, DPDP & Indian Compliance Pages
  if (route.portal === 'legal') {
    return (
      <>
        <LegalComplianceView
          tab={route.tab}
          policyVersion={state.policyVersion || '2026.1-IN'}
          user={state.user}
          onChangeTab={(tab) => navigate(`#/legal/${tab}`)}
          onSubmitGrievance={submitGrievance}
          onBack={() =>
            navigate(
              state.user?.role === 'agniveer'
                ? '#/agniveer/profile'
                : state.user?.role === 'company'
                  ? '#/company/roster'
                  : '#/',
            )
          }
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Admin Login
  if (route.portal === 'admin_login') {
    return (
      <>
        <LoginView
          key="admin-login"
          portal="admin"
          otpEnabled={Boolean(state.otpEnabled)}
          onBack={() => navigate('#/')}
          onLogin={login}
          onRequestOtp={requestOtp}
          onVerifyOtp={verifyOtp}
          onSuccess={() => navigate('#/admin/approvals')}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Dedicated Admin Approvals Screen
  if (route.portal === 'admin') {
    if (state.user?.role !== 'admin') return null
    return (
      <>
        <AdminApprovalsView
          state={state}
          actions={actions}
          onBack={() => navigate('#/')}
          onLogout={async () => {
            await logout()
            navigate('#/')
          }}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Dedicated Login — Agniveer
  if (route.portal === 'agniveer_login') {
    return (
      <>
        <LoginView
          key="agniveer-login"
          portal="agniveer"
          otpEnabled={Boolean(state.otpEnabled)}
          onBack={() => navigate('#/')}
          onLogin={login}
          onRequestOtp={requestOtp}
          onVerifyOtp={verifyOtp}
          onSuccess={() => navigate('#/agniveer/profile')}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Dedicated Registration — Agniveer (4 steps)
  if (route.portal === 'agniveer_register') {
    return (
      <>
        <OnboardingView
          key="agniveer-register"
          portal="agniveer"
          onBack={() => navigate('#/')}
          onCompleteAgniveer={async (form) => {
            await registerAgniveer(form)
            navigate('#/agniveer/profile')
          }}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Dedicated Login — Employer
  if (route.portal === 'company_login') {
    return (
      <>
        <LoginView
          key="company-login"
          portal="company"
          otpEnabled={Boolean(state.otpEnabled)}
          onBack={() => navigate('#/')}
          onLogin={login}
          onRequestOtp={requestOtp}
          onVerifyOtp={verifyOtp}
          onSuccess={() => navigate('#/company/roster')}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Dedicated Registration — Employer (3 steps)
  if (route.portal === 'company_register') {
    return (
      <>
        <OnboardingView
          key="company-register"
          portal="company"
          onBack={() => navigate('#/')}
          onCompleteCompany={async (form) => {
            await registerCompany(form)
            navigate('#/company/company')
          }}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Portal 1: Agniveer Portal (Warm Paper & Olive)
  if (route.portal === 'agniveer') {
    if (state.user?.role !== 'agniveer' || !state.profile) return null

    const pendingForUser = state.requests.filter(
      (r) => r.personId === state.profile.id && r.status === 'Pending',
    ).length

    const agnTabs = [
      { id: 'profile', label: 'Profile' },
      { id: 'documents', label: 'Documents', meta: state.documents.length },
      { id: 'jobs', label: 'Jobs' },
      {
        id: 'companies',
        label: 'Employers',
        meta: pendingForUser > 0 ? pendingForUser : null,
        alert: pendingForUser > 0,
      },
    ]

    return (
      <div className="flex min-h-screen flex-col bg-[#f6f5f1] text-[#161816]">
        <header className="sticky top-0 z-30 border-b border-[#e2e0d8] bg-white">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('#/')}
                className="flex items-center gap-2.5 text-left"
                title="Portal selection"
              >
                <img
                  src="/logo.png?v=3"
                  alt="EX-SERVICEMEN RESETTLEMENT HUB"
                  className="h-9 w-auto shrink-0 rounded-[4px] bg-white px-1 py-0.5 object-contain"
                />
                <span className="text-sm font-semibold tracking-[0.03em] text-[#161816]">
                  EX-SERVICEMEN RESETTLEMENT HUB
                </span>
              </button>
              <span className="hidden rounded-[3px] border border-[#d6d3c9] bg-[#f6f5f1] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#2d3a2e] sm:inline-block">
                Ex-Servicemen Portal
              </span>
            </div>

            <nav className="hidden h-full items-center gap-6 md:flex" aria-label="Ex-Servicemen navigation">
              {agnTabs.map((tab) => {
                const active = route.tab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => navigate(`#/agniveer/${tab.id}`)}
                    className={`relative flex h-full items-center gap-1.5 text-sm transition ${
                      active ? 'font-medium text-[#161816]' : 'text-stone-500 hover:text-[#161816]'
                    }`}
                  >
                    {tab.label}
                    {tab.meta !== null && tab.meta !== undefined && (
                      <span
                        className={`tabular-nums text-[11px] ${
                          tab.alert ? 'font-semibold text-amber-700' : 'text-stone-400'
                        }`}
                      >
                        {tab.meta}
                      </span>
                    )}
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2d3a2e]" />
                    )}
                  </button>
                )
              })}
            </nav>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  await logout()
                  navigate('#/')
                }}
                className="inline-flex items-center gap-1 text-xs text-stone-500 transition hover:text-[#161816]"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
              <div
                className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#2d3a2e] text-[10px] font-semibold text-white"
                title={state.profile.fullName}
              >
                {initials(state.profile.fullName)}
              </div>
            </div>
          </div>

          {/* Mobile Tabs */}
          <div className="flex gap-5 overflow-x-auto border-t border-[#eceae2] px-5 md:hidden">
            {agnTabs.map((tab) => {
              const active = route.tab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigate(`#/agniveer/${tab.id}`)}
                  className={`relative shrink-0 py-2.5 text-xs transition ${
                    active ? 'font-medium text-[#161816]' : 'text-stone-500'
                  }`}
                >
                  {tab.label}
                  {tab.meta !== null && tab.meta !== undefined && (
                    <span
                      className={`ml-1 ${
                        tab.alert ? 'font-semibold text-amber-700' : 'text-stone-400'
                      }`}
                    >
                      {tab.meta}
                    </span>
                  )}
                  {active && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2d3a2e]" />}
                </button>
              )
            })}
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:py-10">
          {route.tab === 'profile' && (
            <HabitsAbilitiesView
              state={state}
              actions={actions}
              onNavigate={(tab) => navigate(`#/agniveer/${tab}`)}
            />
          )}
          {route.tab === 'documents' && (
            <DocumentsView
              state={state}
              actions={actions}
              onNavigate={(tab) => navigate(`#/agniveer/${tab}`)}
            />
          )}
          {route.tab === 'jobs' && <JobsView state={state} actions={actions} />}
          {route.tab === 'companies' && <CompaniesConsentView state={state} actions={actions} />}
        </main>

        <footer className="border-t border-[#e2e0d8] bg-white">
          <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 px-5 py-4 text-xs text-stone-500 sm:flex-row sm:items-center">
            <span>
              EX-SERVICEMEN RESETTLEMENT HUB · Free for Ex-Servicemen. Never pay anyone for a job here.
            </span>
            <div className="flex flex-wrap items-center gap-4 text-stone-400">
              <a href="#/legal/privacy" className="hover:text-[#161816]">DPDP Privacy</a>
              <a href="#/legal/terms" className="hover:text-[#161816]">Terms & OpSec</a>
              <a href="#/legal/grievance" className="hover:text-[#161816]">Grievance Officer</a>
            </div>
          </div>
        </footer>

        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    )
  }

  // Portal 2: Employer Console (Cool Slate & Dark Charcoal)
  if (state.user?.role !== 'company') return null

  const activeCompany =
    state.company ||
    state.companies.find((c) => c.id === state.activeCompanyId) ||
    state.companies[0]

  const pendingForCompany = state.requests.filter(
    (r) => r.companyId === activeCompany?.id && r.status === 'Pending',
  ).length

  const compTabs = [
    { id: 'roster', label: 'Ex-Servicemen Roster' },
    {
      id: 'requests',
      label: 'Applicants & Requests',
      meta: pendingForCompany > 0 ? pendingForCompany : null,
      alert: pendingForCompany > 0,
    },
    { id: 'company', label: 'Company & Posts' },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-[#f3f5f7] text-slate-900">
      <header className="sticky top-0 z-30 bg-[#1f262c] text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('#/')}
              className="flex items-center gap-2.5 text-left"
              title="Portal selection"
            >
              <img
                src="/logo.png?v=3"
                alt="EX-SERVICEMEN RESETTLEMENT HUB"
                className="h-9 w-auto shrink-0 rounded-[4px] bg-white px-1 py-0.5 object-contain"
              />
              <span className="text-sm font-semibold tracking-[0.03em] text-white">
                EX-SERVICEMEN RESETTLEMENT HUB
              </span>
            </button>
            <span className="hidden rounded-[3px] border border-slate-600 bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-300 sm:inline-block">
              Employer Console
            </span>
          </div>

          <nav className="hidden h-full items-center gap-6 md:flex" aria-label="Employer navigation">
            {compTabs.map((tab) => {
              const active = route.tab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigate(`#/company/${tab.id}`)}
                  className={`relative flex h-full items-center gap-1.5 text-sm transition ${
                    active ? 'font-medium text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {tab.meta !== null && tab.meta !== undefined && (
                    <span
                      className={`tabular-nums text-[11px] ${
                        tab.alert ? 'font-semibold text-amber-400' : 'text-slate-400'
                      }`}
                    >
                      {tab.meta}
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-white" />
                  )}
                </button>
              )
            })}
          </nav>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-medium text-slate-300 sm:inline">
              {activeCompany?.name}
            </span>
            <button
              type="button"
              onClick={async () => {
                await logout()
                navigate('#/')
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-300 transition hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Sign out</span>
            </button>
          </div>
        </div>

        {/* Mobile Tabs */}
        <div className="flex gap-5 overflow-x-auto border-t border-slate-700 px-5 md:hidden">
          {compTabs.map((tab) => {
            const active = route.tab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(`#/company/${tab.id}`)}
                className={`relative shrink-0 py-2.5 text-xs transition ${
                  active ? 'font-medium text-white' : 'text-slate-400'
                }`}
              >
                {tab.label}
                {tab.meta !== null && tab.meta !== undefined && (
                  <span
                    className={`ml-1 ${
                      tab.alert ? 'font-semibold text-amber-400' : 'text-slate-400'
                    }`}
                  >
                    {tab.meta}
                  </span>
                )}
                {active && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-white" />}
              </button>
            )
          })}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:py-10">
        <CompanyDashboard
          state={state}
          actions={actions}
          companyTab={route.tab}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-5 py-4 text-xs text-slate-500 sm:flex-row sm:items-center">
          <span>
            EX-SERVICEMEN RESETTLEMENT HUB · Employer Console ({activeCompany?.name}). Documents stay masked until approved.
          </span>
          <div className="flex flex-wrap items-center gap-4 text-slate-400">
            <a href="#/legal/employer" className="hover:text-slate-900">DPDP & PSARA Terms</a>
            <a href="#/legal/privacy" className="hover:text-slate-900">Privacy Notice</a>
            <a href="#/legal/grievance" className="hover:text-slate-900">Grievance Officer</a>
          </div>
        </div>
      </footer>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
