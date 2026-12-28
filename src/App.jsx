import React, { useState, useEffect, useCallback } from 'react'
import { RotateCcw, ArrowLeft } from 'lucide-react'
import { useAppState } from './hooks/useAppState'
import { ToastStack } from './components/UI'
import PortalLanding from './components/PortalLanding'
import LoginView from './components/LoginView'
import OnboardingView from './components/OnboardingView'
import AdminApprovalsView from './components/AdminApprovalsView'
import DocumentsView from './components/DocumentsView'
import HabitsAbilitiesView from './components/HabitsAbilitiesView'
import JobsView from './components/JobsView'
import CompaniesConsentView from './components/CompaniesConsentView'
import CompanyDashboard from './components/CompanyDashboard'
import { initials } from './utils/helpers'

function parseHashRoute() {
  const hash = window.location.hash || '#/'
  const clean = hash.replace(/^#\/?/, '').toLowerCase()
  if (clean.startsWith('admin')) {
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
    setActiveCompanyId,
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
    resolveAdminItem,
    setLanguage,
    registerCompany,
    deleteAccount,
    resetDemoData,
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

  const pendingForUser = state.requests.filter(
    (r) => r.personId === state.profile.id && r.status === 'Pending',
  ).length

  const pendingForCompany = state.requests.filter(
    (r) => r.companyId === state.activeCompanyId && r.status === 'Pending',
  ).length

  const activeCompany =
    state.companies.find((c) => c.id === state.activeCompanyId) || state.companies[0]

  const actions = {
    setActiveCompanyId,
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
    resolveAdminItem,
    setLanguage,
    registerCompany,
    deleteAccount,
  }

  // Portal 0: Separate Entry Gateway
  if (route.portal === 'landing') {
    return (
      <>
        <PortalLanding
          state={state}
          onEnterAgniveer={() => navigate('#/agniveer/login')}
          onRegisterAgniveer={() => navigate('#/agniveer/register')}
          onEnterCompany={() => navigate('#/company/login')}
          onRegisterCompany={() => navigate('#/company/register')}
          onOpenAdmin={() => navigate('#/admin/approvals')}
          onSelectCompany={setActiveCompanyId}
          onReset={resetDemoData}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Dedicated Admin Approvals Screen
  if (route.portal === 'admin') {
    return (
      <>
        <AdminApprovalsView
          state={state}
          actions={actions}
          onBack={() => navigate('#/')}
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
          portal="agniveer"
          onBack={() => navigate('#/')}
          onSuccess={() => navigate('#/agniveer/profile')}
          onReset={resetDemoData}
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
          portal="agniveer"
          onBack={() => navigate('#/')}
          onCompleteAgniveer={(form) => {
            updateProfile({
              fullName: form.fullName.trim() || state.profile.fullName,
              phone: form.phone || state.profile.phone,
              wing: form.wing,
              tenure: form.tenure,
              trade: form.trade,
              location: form.location || state.profile.location,
              dateOfBirth: form.dateOfBirth,
              heightWeight: form.heightWeight,
              languages: form.languages,
              openToWork: form.openToWork,
              availability: form.canJoinFrom || 'Immediate joining',
              bio: form.bio || state.profile.bio,
              jobPreferences: {
                role: form.jobRole,
                preferredCity: form.preferredCity,
                secondCity: form.secondCity,
                minSalary: form.minSalary,
                expectedSalary: form.expectedSalary,
                shifts: form.shifts,
                dutyHours: form.dutyHours,
                weeklyOff: form.weeklyOff,
                facilities: form.facilities,
                jobTypes: form.jobTypes,
                armedRole: form.armedRole,
                canJoinFrom: form.canJoinFrom,
                willingToRelocate: form.willingToRelocate,
              },
            })
            if (form.habitsText?.trim()) {
              addHabit({
                title: form.habitsText.trim(),
                category: 'Discipline',
                frequency: 'Daily',
                consistency: 'Added by you',
                visible: true,
              })
            }
            if (form.skillsText?.trim()) {
              addAbility({
                title: form.skillsText.trim(),
                category: 'Security',
                level: 'Intermediate',
                visible: true,
              })
            }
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
          portal="company"
          companies={state.companies}
          activeCompanyId={state.activeCompanyId}
          onSelectCompany={setActiveCompanyId}
          onBack={() => navigate('#/')}
          onSuccess={() => navigate('#/company/roster')}
          onReset={resetDemoData}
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
          portal="company"
          onBack={() => navigate('#/')}
          onCompleteCompany={(form) => {
            registerCompany(form)
            navigate('#/company/company')
          }}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  // Portal 1: Agniveer Portal (Warm Paper & Olive)
  if (route.portal === 'agniveer') {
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
                title="Back to portal selection"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-[3px] bg-[#2d3a2e] text-[10px] font-bold tracking-tight text-[#f6f5f1]">
                  SC
                </span>
                <span className="text-sm font-semibold tracking-[0.04em] text-[#161816]">
                  SWASTIK CMD
                </span>
              </button>
              <span className="hidden rounded-[3px] border border-[#d6d3c9] bg-[#f6f5f1] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#2d3a2e] sm:inline-block">
                Agniveer Portal
              </span>
            </div>

            <nav className="hidden h-full items-center gap-6 md:flex" aria-label="Agniveer navigation">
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
                onClick={() => navigate('#/')}
                className="inline-flex items-center gap-1 text-xs text-stone-500 transition hover:text-[#161816]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Switch portal</span>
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
              SWASTIK CMD · Free for Agniveers. Never pay anyone for a job here.
            </span>
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex shrink-0 items-center gap-1.5 text-stone-500 transition hover:text-[#161816]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset demo data
            </button>
          </div>
        </footer>

        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    )
  }

  // Portal 2: Employer Console (Cool Slate & Dark Charcoal)
  const compTabs = [
    { id: 'roster', label: 'Ex-Agniveer Roster' },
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
              title="Back to portal selection"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-[3px] bg-white text-[10px] font-bold tracking-tight text-[#1f262c]">
                SC
              </span>
              <span className="text-sm font-semibold tracking-[0.04em] text-white">
                SWASTIK CMD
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
            <select
              value={activeCompany.id}
              onChange={(e) => setActiveCompanyId(e.target.value)}
              aria-label="Switch registered company"
              className="hidden max-w-[170px] truncate rounded-md border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-100 focus:border-white focus:outline-none sm:block"
            >
              {state.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => navigate('#/')}
              className="inline-flex items-center gap-1 text-xs text-slate-300 transition hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Switch portal</span>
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
            SWASTIK CMD · Employer Console ({activeCompany.name}). Documents stay masked until approved.
          </span>
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex shrink-0 items-center gap-1.5 text-slate-500 transition hover:text-slate-900"
          >
            <RotateCcw className="h-3 w-3" />
            Reset demo data
          </button>
        </div>
      </footer>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
