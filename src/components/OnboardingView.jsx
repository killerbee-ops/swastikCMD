import React, { useState } from 'react'
import { ArrowLeft, Upload, Check } from 'lucide-react'
import {
  ARMED_ROLE_OPTIONS,
  CITY_OPTIONS,
  COMPANY_DOC_CHECKLIST,
  DUTY_HOUR_OPTIONS,
  FACILITY_OPTIONS,
  JOB_TYPE_OPTIONS,
  SERVICE_WINGS,
  SHIFT_OPTIONS,
  STANDARD_DOC_CHECKLIST,
  TENURE_OPTIONS,
  WEEKLY_OFF_OPTIONS,
  isValidDob,
  isValidEmail,
  isValidGstin,
  isValidIndianMobile,
  normalizeIndianMobile,
  validateCompanyName,
  validateContactRole,
  validatePersonName,
  validateStrongPassword,
} from '../utils/helpers'

export default function OnboardingView({ portal, onBack, onCompleteAgniveer, onCompleteCompany }) {
  const isEmployer = portal === 'company'
  const [step, setStep] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  // Agniveer 4-step state
  const [agn, setAgn] = useState({
    fullName: '',
    phone: '',
    password: '',
    agreed: false,
    opsecConfirmed: false,
    headline: 'Ex-Serviceman, security supervisor',
    bio: '',
    dateOfBirth: '',
    location: '',
    wing: 'Indian Army',
    tenure: '4 years',
    trade: 'General Duty',
    heightWeight: '',
    languages: 'Hindi, English',
    skillsText: '',
    habitsText: '',
    selectedDocs: [],
    openToWork: false,
    photoFile: null,
    jobRole: 'Security guard, supervisor, driver',
    preferredCity: 'Chandigarh',
    secondCity: 'Delhi',
    minSalary: '20000',
    expectedSalary: '28000',
    shifts: ['Day'],
    dutyHours: '8 hours',
    weeklyOff: '1 a week',
    facilities: ['Food', 'PF', 'ESIC'],
    jobTypes: ['Permanent'],
    armedRole: 'Unarmed',
    canJoinFrom: 'Within 15 days',
    willingToRelocate: true,
  })

  // Company 3-step state
  const [comp, setComp] = useState({
    name: '',
    contactRole: '',
    email: '',
    phone: '',
    password: '',
    about: '',
    address: '',
    cin: '',
    gstin: '',
    psaraNumber: '',
    psaraValidUntil: '',
    industry: 'Security Services',
    logoFile: null,
    officePhotoFiles: [],
    complianceDocFiles: {},
    docsStatus: {},
    acceptedDpdp: false,
    acceptedFairHiring: false,
  })

  const toggleArr = (arr, item) =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item]

  const goToStep = (nextStep) => {
    setSubmitError('')
    setStep(nextStep)
    window.scrollTo({ top: 0 })
  }

  const validateAgnStep = (s) => {
    if (s === 1) {
      const nameErr = validatePersonName(agn.fullName)
      if (nameErr) return nameErr
      if (!isValidIndianMobile(agn.phone)) {
        return 'Enter a valid 10-digit Indian mobile number (starting with 6–9)'
      }
      const pwErr = validateStrongPassword(agn.password, [
        agn.fullName.split(/\s+/)[0],
        normalizeIndianMobile(agn.phone),
      ])
      if (pwErr) return pwErr
      if (!agn.agreed || !agn.opsecConfirmed) {
        return 'Please accept both the DPDP Privacy Notice and OpSec terms to continue'
      }
    }
    if (s === 2) {
      if (agn.headline.trim().length < 3) {
        return 'Enter a short headline (e.g., Ex-Serviceman, security supervisor)'
      }
      if (!isValidDob(agn.dateOfBirth)) {
        return 'Enter a valid date of birth in DD/MM/YYYY format'
      }
      if (agn.bio.trim().length < 10) {
        return 'Write a brief summary (at least 10 characters) without unit names or postings'
      }
      if (agn.trade.trim().length < 2) {
        return 'Enter your service trade or role'
      }
      if (agn.location.trim().length < 3) {
        return 'Enter your district and state'
      }
      if (!agn.languages.trim()) {
        return 'Enter at least one language you speak'
      }
    }
    if (s === 3) {
      // Documents step is a checklist preview; actual files are uploaded after sign-in.
      return ''
    }
    if (s === 4) {
      if (agn.jobRole.trim().length < 2) {
        return 'Enter at least one target job role'
      }
      const minSal = Number(agn.minSalary)
      const expSal = Number(agn.expectedSalary)
      if (!minSal || minSal < 5000 || !expSal || expSal < minSal) {
        return 'Enter valid monthly salary figures (expected salary must be at least minimum salary)'
      }
      if (!agn.shifts.length) {
        return 'Select at least one preferred shift'
      }
      if (!agn.jobTypes.length) {
        return 'Select at least one job type'
      }
      if (!agn.canJoinFrom.trim()) {
        return 'Enter when you can join'
      }
    }
    return ''
  }

  const validateCompStep = (s) => {
    if (s === 1) {
      const compNameErr = validateCompanyName(comp.name)
      if (compNameErr) return compNameErr
      const contactErr = validateContactRole(comp.contactRole)
      if (contactErr) return contactErr
      if (!isValidEmail(comp.email)) {
        return 'Enter a valid work email address'
      }
      if (!isValidIndianMobile(comp.phone)) {
        return 'Enter a valid 10-digit Indian mobile number (starting with 6–9)'
      }
      const pwErr = validateStrongPassword(comp.password, [
        comp.email.split('@')[0],
        normalizeIndianMobile(comp.phone),
      ])
      if (pwErr) return pwErr
    }
    if (s === 2) {
      if (comp.about.trim().length < 10) {
        return 'Describe what your company does (at least 10 characters)'
      }
      if (comp.address.trim().length < 3) {
        return 'Enter your office city and state'
      }
      if (comp.cin.trim().length < 5) {
        return 'Enter a valid CIN or firm registration number'
      }
      if (!isValidGstin(comp.gstin)) {
        return 'Enter a valid 15-character GSTIN (e.g., 07AAECS9920M1Z8)'
      }
      if (comp.psaraNumber.trim() && !comp.psaraValidUntil) {
        return 'Enter the PSARA licence expiry date'
      }
    }
    if (s === 3) {
      if (!comp.acceptedDpdp || !comp.acceptedFairHiring) {
        return 'Please accept both the DPDP Act and PSARA/Fair-Hiring undertakings'
      }
    }
    return ''
  }

  const theme = isEmployer
    ? {
        bg: 'bg-[#f3f5f7] text-slate-900',
        header: 'bg-[#1f262c] text-white',
        logo: 'bg-white text-[#1f262c]',
        badge: 'border-slate-600 bg-slate-800 text-slate-300',
        card: 'border-slate-200 bg-white',
        input:
          'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1f262c] focus:outline-none',
        primary:
          'w-full rounded-md bg-[#1f262c] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#14191e] disabled:opacity-40',
        secondary:
          'rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50',
        accent: 'text-[#1f262c]',
        chipActive: 'border-[#1f262c] bg-[#1f262c] text-white',
        chipIdle: 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        checkbox: 'accent-[#1f262c]',
      }
    : {
        bg: 'bg-[#f6f5f1] text-[#161816]',
        header: 'border-b border-[#e2e0d8] bg-white text-[#161816]',
        logo: 'bg-[#2d3a2e] text-[#f6f5f1]',
        badge: 'border-[#d6d3c9] bg-[#f6f5f1] text-[#2d3a2e]',
        card: 'border-[#e2e0d8] bg-white',
        input:
          'w-full rounded-md border border-[#d8d5cc] bg-white px-3 py-2 text-sm text-[#161816] placeholder:text-stone-400 focus:border-[#2d3a2e] focus:outline-none',
        primary:
          'w-full rounded-md bg-[#2d3a2e] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#222c23] disabled:opacity-40',
        secondary:
          'rounded-md border border-[#d8d5cc] bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50',
        accent: 'text-[#2d3a2e]',
        chipActive: 'border-[#2d3a2e] bg-[#2d3a2e] text-white',
        chipIdle: 'border-[#d8d5cc] bg-white text-stone-700 hover:bg-stone-50',
        checkbox: 'accent-[#2d3a2e]',
      }

  const totalSteps = isEmployer ? 3 : 4

  return (
    <div className={`flex min-h-screen flex-col ${theme.bg}`}>
      <header className={`sticky top-0 z-30 ${theme.header}`}>
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBack} className="flex items-center gap-2.5">
              <img
                src="/logo.png?v=3"
                alt="EX-SERVICEMEN RESETTLEMENT HUB"
                className="h-9 w-auto shrink-0 rounded-[4px] bg-white px-1 py-0.5 object-contain"
              />
              <span className="text-sm font-semibold tracking-[0.03em]">
                EX-SERVICEMEN RESETTLEMENT HUB
              </span>
            </button>
            <span className={`hidden rounded-[3px] border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider sm:inline-block ${theme.badge}`}>
              {isEmployer ? 'Employer Registration' : 'Ex-Serviceman Registration'}
            </span>
          </div>
          <span className="font-mono text-xs opacity-70">
            Step {step} of {totalSteps}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-8 sm:py-10">
        <button
          type="button"
          onClick={() => (step === 1 ? onBack() : goToStep(step - 1))}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium opacity-70 transition hover:opacity-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>

        {/* Progress hairline */}
        <div className="mb-6 flex gap-1.5">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full ${
                i < step
                  ? isEmployer
                    ? 'bg-[#1f262c]'
                    : 'bg-[#2d3a2e]'
                  : 'bg-stone-300/60'
              }`}
            />
          ))}
        </div>

        <div className={`rounded-md border p-6 sm:p-8 ${theme.card}`}>
          {submitError && (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {submitError}
            </div>
          )}

          {/* AGNIVEER 4-STEP FLOW */}
          {!isEmployer && step === 1 && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                const err = validateAgnStep(1)
                if (err) {
                  setSubmitError(err)
                  return
                }
                goToStep(2)
              }}
              className="space-y-4"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
                  Step 1 of 4
                </p>
                <h1 className="mt-1 font-mono text-xl font-medium">Create your account</h1>
                <p className="mt-1 text-xs text-stone-500">
                  Free for Ex-Servicemen. Never pay anyone for a job here.
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Full name</label>
                <input
                  required
                  type="text"
                  value={agn.fullName}
                  onChange={(e) => setAgn((a) => ({ ...a, fullName: e.target.value }))}
                  placeholder="As on discharge certificate"
                  className={theme.input}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Mobile number</label>
                <input
                  required
                  type="tel"
                  value={agn.phone}
                  onChange={(e) => setAgn((a) => ({ ...a, phone: e.target.value }))}
                  placeholder="10 digits"
                  className={theme.input}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Password</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={agn.password}
                  onChange={(e) => setAgn((a) => ({ ...a, password: e.target.value }))}
                  placeholder="8+ chars, A–Z, a–z, 0–9 & symbol (@#$!)"
                  className={theme.input}
                />
                <p className="mt-1 text-[11px] text-stone-500">
                  Must include 8+ characters, uppercase, lowercase, number, and symbol (e.g., @, #, $, !).
                </p>
              </div>
              <div className="space-y-2.5 border-t border-[#eceae2] pt-3">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-stone-700">
                  <input
                    required
                    type="checkbox"
                    checked={agn.agreed}
                    onChange={(e) => setAgn((a) => ({ ...a, agreed: e.target.checked }))}
                    className={`mt-0.5 h-4 w-4 shrink-0 ${theme.checkbox}`}
                  />
                  <span>
                    I have read the{' '}
                    <a
                      href="#/legal/privacy"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline underline-offset-2"
                    >
                      DPDP Act 2023 Privacy Notice
                    </a>{' '}
                    and consent to my work summary & visible habits/skills being discoverable by verified employers when Open to work is on, with my service number, DOB, photo, bio, and documents staying hidden until I explicitly approve an employer.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-stone-700">
                  <input
                    required
                    type="checkbox"
                    checked={agn.opsecConfirmed}
                    onChange={(e) => setAgn((a) => ({ ...a, opsecConfirmed: e.target.checked }))}
                    className={`mt-0.5 h-4 w-4 shrink-0 ${theme.checkbox}`}
                  />
                  <span>
                    I confirm under the{' '}
                    <a
                      href="#/legal/terms"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline underline-offset-2"
                    >
                      Official Secrets Act & OpSec Terms
                    </a>{' '}
                    that I will not upload classified defence orders, unit locations, or unmasked 12-digit Aadhaar numbers.
                  </span>
                </label>
              </div>
              <button type="submit" className={theme.primary}>
                Register
              </button>
            </form>
          )}

          {!isEmployer && step === 2 && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                const err = validateAgnStep(2)
                if (err) {
                  setSubmitError(err)
                  return
                }
                goToStep(3)
              }}
              className="space-y-4"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
                  Step 2 of 4
                </p>
                <h1 className="mt-1 font-mono text-xl font-medium">About you</h1>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#e2e0d8] bg-[#faf9f6] px-4 py-3 text-xs">
                <div className="flex items-center gap-3">
                  {agn.photoFile ? (
                    <img
                      src={URL.createObjectURL(agn.photoFile)}
                      alt="Profile preview"
                      className="h-10 w-10 rounded object-cover border border-[#d8d5cc]"
                    />
                  ) : null}
                  <div>
                    <p className="font-medium">Profile photo (optional)</p>
                    <p className="text-[11px] text-stone-500">
                      {agn.photoFile ? agn.photoFile.name : 'Passport-size JPG/PNG/WEBP (max 4 MB total)'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {agn.photoFile && (
                    <button
                      type="button"
                      onClick={() => setAgn((a) => ({ ...a, photoFile: null }))}
                      className="text-xs text-stone-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  )}
                  <label className={`cursor-pointer ${theme.secondary}`}>
                    {agn.photoFile ? 'Change' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null
                        if (file) setAgn((a) => ({ ...a, photoFile: file }))
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Headline *</label>
                  <input
                    required
                    type="text"
                    value={agn.headline}
                    onChange={(e) => setAgn((a) => ({ ...a, headline: e.target.value }))}
                    placeholder="Ex-Serviceman, security supervisor"
                    className={theme.input}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Date of birth *</label>
                  <input
                    required
                    type="text"
                    value={agn.dateOfBirth}
                    onChange={(e) => setAgn((a) => ({ ...a, dateOfBirth: e.target.value }))}
                    placeholder="DD/MM/YYYY"
                    className={theme.input}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">About me *</label>
                <textarea
                  required
                  rows={2}
                  value={agn.bio}
                  onChange={(e) => setAgn((a) => ({ ...a, bio: e.target.value }))}
                  placeholder="A few lines in your words (do not add unit names or postings)"
                  className={theme.input}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Service wing</label>
                  <select
                    value={agn.wing}
                    onChange={(e) => setAgn((a) => ({ ...a, wing: e.target.value }))}
                    className={theme.input}
                  >
                    {SERVICE_WINGS.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Tenure</label>
                  <select
                    value={agn.tenure}
                    onChange={(e) => setAgn((a) => ({ ...a, tenure: e.target.value }))}
                    className={theme.input}
                  >
                    {TENURE_OPTIONS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Trade *</label>
                  <input
                    required
                    type="text"
                    value={agn.trade}
                    onChange={(e) => setAgn((a) => ({ ...a, trade: e.target.value }))}
                    placeholder="General Duty"
                    className={theme.input}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">District and state *</label>
                  <input
                    required
                    type="text"
                    value={agn.location}
                    onChange={(e) => setAgn((a) => ({ ...a, location: e.target.value }))}
                    placeholder="Where you live"
                    className={theme.input}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Height and weight</label>
                  <input
                    type="text"
                    value={agn.heightWeight}
                    onChange={(e) => setAgn((a) => ({ ...a, heightWeight: e.target.value }))}
                    placeholder="e.g., 175 cm, 70 kg"
                    className={theme.input}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Languages</label>
                <input
                  type="text"
                  value={agn.languages}
                  onChange={(e) => setAgn((a) => ({ ...a, languages: e.target.value }))}
                  placeholder="Hindi, English"
                  className={theme.input}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Skills (comma separated)</label>
                  <input
                    type="text"
                    value={agn.skillsText}
                    onChange={(e) => setAgn((a) => ({ ...a, skillsText: e.target.value }))}
                    placeholder="Guard duty, first aid"
                    className={theme.input}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Personal habits</label>
                  <input
                    type="text"
                    value={agn.habitsText}
                    onChange={(e) => setAgn((a) => ({ ...a, habitsText: e.target.value }))}
                    placeholder="Daily fitness training"
                    className={theme.input}
                  />
                </div>
              </div>
              <button type="submit" className={theme.primary}>
                Save and add documents
              </button>
            </form>
          )}

          {!isEmployer && step === 3 && (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
                  Step 3 of 4
                </p>
                <h1 className="mt-1 font-mono text-xl font-medium">Documents you will need later</h1>
                <p className="mt-1 text-xs text-stone-500">
                  No files are created here — after sign-in, upload actual PDF or image scans in the Documents tab for Verification Desk review. Documents remain hidden from employers until you approve a request.
                </p>
              </div>
              <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8]">
                {STANDARD_DOC_CHECKLIST.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[#161816]">{item.title}</p>
                      <p className="text-stone-400">{item.subtitle}</p>
                    </div>
                    <span className="text-[11px] text-stone-500">
                      {item.required ? 'Needed after sign-in' : 'Optional'}
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const err = validateAgnStep(3)
                  if (err) {
                    setSubmitError(err)
                    return
                  }
                  goToStep(4)
                }}
                className={theme.primary}
              >
                Continue: job preferences
              </button>
            </div>
          )}

          {!isEmployer && step === 4 && (
            <form
              noValidate
              onSubmit={async (e) => {
                e.preventDefault()
                const err = validateAgnStep(4)
                if (err) {
                  setSubmitError(err)
                  return
                }
                setSubmitError('')
                setSubmitting(true)
                try {
                  await onCompleteAgniveer({
                    ...agn,
                    phone: normalizeIndianMobile(agn.phone),
                  })
                } catch (err) {
                  setSubmitError(err.message || 'Registration failed')
                } finally {
                  setSubmitting(false)
                }
              }}
              className="space-y-4"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
                  Step 4 of 4
                </p>
                <h1 className="mt-1 font-mono text-xl font-medium">What are you looking for?</h1>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-[#d6d3c9] bg-[#faf9f6] px-4 py-3">
                <div>
                  <span className="block text-sm font-medium">Open to work (off by default)</span>
                  <span className="block text-[11px] text-stone-500">
                    Turn on to appear in verified employer rosters. Sensitive details and documents stay hidden until you approve a request.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={agn.openToWork}
                  onChange={(e) => setAgn((a) => ({ ...a, openToWork: e.target.checked }))}
                  className={`h-4 w-4 shrink-0 ${theme.checkbox}`}
                />
              </label>

              <div>
                <label className="mb-1 block text-xs font-medium">Job role</label>
                <input
                  type="text"
                  value={agn.jobRole}
                  onChange={(e) => setAgn((a) => ({ ...a, jobRole: e.target.value }))}
                  className={theme.input}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Preferred city</label>
                  <select
                    value={agn.preferredCity}
                    onChange={(e) => setAgn((a) => ({ ...a, preferredCity: e.target.value }))}
                    className={theme.input}
                  >
                    {CITY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Second choice city</label>
                  <select
                    value={agn.secondCity}
                    onChange={(e) => setAgn((a) => ({ ...a, secondCity: e.target.value }))}
                    className={theme.input}
                  >
                    {CITY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Minimum salary (₹/month)</label>
                  <input
                    type="number"
                    value={agn.minSalary}
                    onChange={(e) => setAgn((a) => ({ ...a, minSalary: e.target.value }))}
                    className={theme.input}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Expected salary (₹/month)</label>
                  <input
                    type="number"
                    value={agn.expectedSalary}
                    onChange={(e) => setAgn((a) => ({ ...a, expectedSalary: e.target.value }))}
                    className={theme.input}
                  />
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium">Shift</p>
                <div className="flex flex-wrap gap-2">
                  {SHIFT_OPTIONS.map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => setAgn((a) => ({ ...a, shifts: toggleArr(a.shifts, sh) }))}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                        agn.shifts.includes(sh) ? theme.chipActive : theme.chipIdle
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-xs font-medium">Duty hours</p>
                  <div className="flex flex-wrap gap-2">
                    {DUTY_HOUR_OPTIONS.map((dh) => (
                      <button
                        key={dh}
                        type="button"
                        onClick={() => setAgn((a) => ({ ...a, dutyHours: dh }))}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                          agn.dutyHours === dh ? theme.chipActive : theme.chipIdle
                        }`}
                      >
                        {dh}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-medium">Weekly off</p>
                  <div className="flex flex-wrap gap-2">
                    {WEEKLY_OFF_OPTIONS.map((wo) => (
                      <button
                        key={wo}
                        type="button"
                        onClick={() => setAgn((a) => ({ ...a, weeklyOff: wo }))}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                          agn.weeklyOff === wo ? theme.chipActive : theme.chipIdle
                        }`}
                      >
                        {wo}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium">Facilities I need</p>
                <div className="flex flex-wrap gap-2">
                  {FACILITY_OPTIONS.map((fac) => (
                    <button
                      key={fac}
                      type="button"
                      onClick={() => setAgn((a) => ({ ...a, facilities: toggleArr(a.facilities, fac) }))}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                        agn.facilities.includes(fac) ? theme.chipActive : theme.chipIdle
                      }`}
                    >
                      {fac}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-xs font-medium">Job type</p>
                  <div className="flex flex-wrap gap-2">
                    {JOB_TYPE_OPTIONS.map((jt) => (
                      <button
                        key={jt}
                        type="button"
                        onClick={() => setAgn((a) => ({ ...a, jobTypes: toggleArr(a.jobTypes, jt) }))}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                          agn.jobTypes.includes(jt) ? theme.chipActive : theme.chipIdle
                        }`}
                      >
                        {jt}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-medium">Armed role</p>
                  <div className="flex flex-wrap gap-2">
                    {ARMED_ROLE_OPTIONS.map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() => setAgn((a) => ({ ...a, armedRole: ar }))}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                          agn.armedRole === ar ? theme.chipActive : theme.chipIdle
                        }`}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-medium">Can join from</label>
                  <input
                    type="text"
                    value={agn.canJoinFrom}
                    onChange={(e) => setAgn((a) => ({ ...a, canJoinFrom: e.target.value }))}
                    placeholder="DD/MM/YYYY or Within 15 days"
                    className={theme.input}
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 pt-4 text-xs text-stone-700">
                  <input
                    type="checkbox"
                    checked={agn.willingToRelocate}
                    onChange={(e) => setAgn((a) => ({ ...a, willingToRelocate: e.target.checked }))}
                    className={`h-4 w-4 ${theme.checkbox}`}
                  />
                  Willing to relocate
                </label>
              </div>

              {submitError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {submitError}
                </div>
              )}

              <button type="submit" disabled={submitting} className={theme.primary}>
                {submitting ? 'Creating account...' : 'Finish & open profile'}
              </button>
            </form>
          )}

          {/* COMPANY 3-STEP FLOW */}
          {isEmployer && step === 1 && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                const err = validateCompStep(1)
                if (err) {
                  setSubmitError(err)
                  return
                }
                goToStep(2)
              }}
              className="space-y-4"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Step 1 of 3
                </p>
                <h1 className="mt-1 font-mono text-xl font-medium">Register your company</h1>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Company name</label>
                <input
                  required
                  type="text"
                  value={comp.name}
                  onChange={(e) => setComp((c) => ({ ...c, name: e.target.value }))}
                  placeholder="Registered name"
                  className={theme.input}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Your name and role</label>
                <input
                  required
                  type="text"
                  value={comp.contactRole}
                  onChange={(e) => setComp((c) => ({ ...c, contactRole: e.target.value }))}
                  placeholder="HR manager"
                  className={theme.input}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Work email</label>
                  <input
                    required
                    type="email"
                    value={comp.email}
                    onChange={(e) => setComp((c) => ({ ...c, email: e.target.value }))}
                    placeholder="name@company.com"
                    className={theme.input}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Mobile number</label>
                  <input
                    required
                    type="tel"
                    value={comp.phone}
                    onChange={(e) => setComp((c) => ({ ...c, phone: e.target.value }))}
                    placeholder="10 digits"
                    className={theme.input}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Password</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={comp.password}
                  onChange={(e) => setComp((c) => ({ ...c, password: e.target.value }))}
                  placeholder="8+ chars, A–Z, a–z, 0–9 & symbol (@#$!)"
                  className={theme.input}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Must include 8+ characters, uppercase, lowercase, number, and symbol (e.g., @, #, $, !).
                </p>
              </div>
              <button type="submit" className={theme.primary}>
                Register
              </button>
            </form>
          )}

          {isEmployer && step === 2 && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                const err = validateCompStep(2)
                if (err) {
                  setSubmitError(err)
                  return
                }
                goToStep(3)
              }}
              className="space-y-4"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Step 2 of 3
                </p>
                <h1 className="mt-1 font-mono text-xl font-medium">Company profile</h1>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                <div className="flex items-center gap-3">
                  {comp.logoFile ? (
                    <img
                      src={URL.createObjectURL(comp.logoFile)}
                      alt="Company logo preview"
                      className="h-10 w-10 rounded object-cover border border-slate-300"
                    />
                  ) : null}
                  <div>
                    <p className="font-medium">Company logo (optional)</p>
                    <p className="text-[11px] text-slate-500">
                      {comp.logoFile ? comp.logoFile.name : 'PNG, JPG, or WEBP (max 4 MB total)'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {comp.logoFile && (
                    <button
                      type="button"
                      onClick={() => setComp((c) => ({ ...c, logoFile: null }))}
                      className="text-xs text-slate-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  )}
                  <label className={`cursor-pointer ${theme.secondary}`}>
                    {comp.logoFile ? 'Change' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null
                        if (file) setComp((c) => ({ ...c, logoFile: file }))
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">Company office & site photos (optional)</p>
                    <p className="text-[11px] text-slate-500">
                      Show your main office, dispatch yard, or training facility to Ex-Servicemen (up to 8 photos, max 4 MB total per upload).
                    </p>
                  </div>
                  <label className={`cursor-pointer ${theme.secondary}`}>
                    Add office photos
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const picked = Array.from(e.target.files || [])
                        if (picked.length > 0) {
                          setComp((c) => ({
                            ...c,
                            officePhotoFiles: [...(c.officePhotoFiles || []), ...picked].slice(0, 8),
                          }))
                        }
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>
                {comp.officePhotoFiles?.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 pt-1 sm:grid-cols-6">
                    {comp.officePhotoFiles.map((f, idx) => (
                      <div key={`${f.name}-${idx}`} className="group relative overflow-hidden rounded border border-slate-300 bg-white">
                        <img
                          src={URL.createObjectURL(f)}
                          alt={f.name}
                          className="h-14 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setComp((c) => ({
                              ...c,
                              officePhotoFiles: c.officePhotoFiles.filter((_, i) => i !== idx),
                            }))
                          }
                          className="w-full bg-slate-900/80 py-0.5 text-[10px] text-white"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">About the company *</label>
                <textarea
                  required
                  rows={2}
                  value={comp.about}
                  onChange={(e) => setComp((c) => ({ ...c, about: e.target.value }))}
                  placeholder="What you do"
                  className={theme.input}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Office address *</label>
                <input
                  required
                  type="text"
                  value={comp.address}
                  onChange={(e) => setComp((c) => ({ ...c, address: e.target.value }))}
                  placeholder="City and state"
                  className={theme.input}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">CIN or firm registration *</label>
                  <input
                    required
                    type="text"
                    value={comp.cin}
                    onChange={(e) => setComp((c) => ({ ...c, cin: e.target.value }))}
                    placeholder="Registration number"
                    className={theme.input}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">GSTIN *</label>
                  <input
                    required
                    type="text"
                    maxLength={15}
                    value={comp.gstin}
                    onChange={(e) => setComp((c) => ({ ...c, gstin: e.target.value.toUpperCase() }))}
                    placeholder="15 characters"
                    className={theme.input}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">PSARA licence number</label>
                  <input
                    type="text"
                    value={comp.psaraNumber}
                    onChange={(e) => setComp((c) => ({ ...c, psaraNumber: e.target.value }))}
                    placeholder="For security agencies"
                    className={theme.input}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Licence valid until</label>
                  <input
                    type="date"
                    value={comp.psaraValidUntil}
                    onChange={(e) => setComp((c) => ({ ...c, psaraValidUntil: e.target.value }))}
                    className={theme.input}
                  />
                </div>
              </div>
              <button type="submit" className={theme.primary}>
                Save and add documents
              </button>
            </form>
          )}

          {isEmployer && step === 3 && (
            <form
              noValidate
              onSubmit={async (e) => {
                e.preventDefault()
                const err = validateCompStep(3)
                if (err) {
                  setSubmitError(err)
                  return
                }
                setSubmitError('')
                setSubmitting(true)
                try {
                  await onCompleteCompany({
                    ...comp,
                    phone: normalizeIndianMobile(comp.phone),
                  })
                } catch (err) {
                  setSubmitError(err.message || 'Registration failed')
                } finally {
                  setSubmitting(false)
                }
              }}
              className="space-y-4"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Step 3 of 3
                </p>
                <h1 className="mt-1 font-mono text-xl font-medium">Company documents</h1>
                <p className="mt-1 text-xs text-slate-500">
                  Attach PDF, PNG, JPG, or WEBP files now (max 4 MB total per file) or upload after sign-in under Company & Posts. No fileless compliance records are created without an attached file, and your company remains Pending review until required files are verified.
                </p>
              </div>
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {COMPANY_DOC_CHECKLIST.map((doc) => {
                  const pickedFile = comp.complianceDocFiles?.[doc.key] || null
                  return (
                    <div
                      key={doc.key}
                      className="flex items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div>
                        <span className="font-medium text-slate-900">{doc.title}</span>
                        {doc.required && (
                          <span className="ml-2 text-[10px] font-medium uppercase text-slate-500">
                            Required
                          </span>
                        )}
                        {pickedFile && (
                          <p className="mt-0.5 font-mono text-[11px] text-emerald-700">
                            {pickedFile.name}
                          </p>
                        )}
                      </div>
                      <label className={pickedFile ? 'cursor-pointer font-medium text-emerald-700' : `cursor-pointer ${theme.secondary}`}>
                        {pickedFile ? (
                          <span className="inline-flex items-center gap-1">
                            <Check className="h-3.5 w-3.5" /> Attached
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Upload className="h-3 w-3" /> Choose file
                          </span>
                        )}
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null
                            if (file) {
                              setComp((c) => ({
                                ...c,
                                complianceDocFiles: {
                                  ...(c.complianceDocFiles || {}),
                                  [doc.key]: file,
                                },
                              }))
                            }
                            e.target.value = ''
                          }}
                        />
                      </label>
                    </div>
                  )
                })}
              </div>
              <div className="space-y-2.5 border-t border-slate-200 pt-3">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-700">
                  <input
                    required
                    type="checkbox"
                    checked={comp.acceptedDpdp}
                    onChange={(e) => setComp((c) => ({ ...c, acceptedDpdp: e.target.checked }))}
                    className={`mt-0.5 h-4 w-4 shrink-0 ${theme.checkbox}`}
                  />
                  <span>
                    As a Data Fiduciary under the{' '}
                    <a
                      href="#/legal/employer"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline underline-offset-2"
                    >
                      DPDP Act 2023
                    </a>{' '}
                    (see also{' '}
                    <a
                      href="#/legal/privacy"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline underline-offset-2"
                    >
                      Privacy Notice
                    </a>
                    ), we will use candidate records solely to evaluate the stated job role and stop processing upon expiry or revocation.
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-700">
                  <input
                    required
                    type="checkbox"
                    checked={comp.acceptedFairHiring}
                    onChange={(e) => setComp((c) => ({ ...c, acceptedFairHiring: e.target.checked }))}
                    className={`mt-0.5 h-4 w-4 shrink-0 ${theme.checkbox}`}
                  />
                  <span>
                    Under the{' '}
                    <a
                      href="#/legal/terms"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline underline-offset-2"
                    >
                      Platform Terms
                    </a>{' '}
                    & Employer Rules, we declare compliance with PSARA 2005 (for security roles), Minimum Wages, EPF/ESIC laws, and will never charge any fee to Ex-Servicemen.
                  </span>
                </label>
              </div>
              {submitError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {submitError}
                </div>
              )}

              <button type="submit" disabled={submitting} className={theme.primary}>
                {submitting ? 'Submitting...' : 'Submit for checking'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
