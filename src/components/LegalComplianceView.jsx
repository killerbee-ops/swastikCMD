import React, { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { btnPrimary, inputCls } from './UI'

const TABS = [
  { id: 'privacy', label: 'Privacy & DPDP Act 2023' },
  { id: 'terms', label: 'Terms & Defence OpSec' },
  { id: 'employer', label: 'Employer & PSARA Rules' },
  { id: 'grievance', label: 'Grievance Form' },
]

export default function LegalComplianceView({
  tab = 'privacy',
  policyVersion = '2026.1-IN',
  user,
  onChangeTab,
  onSubmitGrievance,
  onBack,
}) {
  const activeTab = TABS.some((t) => t.id === tab) ? tab : 'privacy'
  const [form, setForm] = useState({
    name: '',
    contact: user?.email || user?.phone || '',
    category: 'DPDP / Personal Data Rights',
    description: '',
  })
  const [ticketId, setTicketId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleGrievanceSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await onSubmitGrievance(form)
      setTicketId(res.grievanceId || 'GRV-SUBMITTED')
      setForm((f) => ({ ...f, description: '' }))
    } catch (err) {
      setError(err.message || 'Could not submit grievance')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f5f1] text-[#161816]">
      <header className="sticky top-0 z-30 border-b border-[#e2e0d8] bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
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
            <span className="hidden rounded-[3px] border border-[#d6d3c9] bg-[#f6f5f1] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#2d3a2e] sm:inline-block">
              Legal & Compliance · India
            </span>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-[#161816]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        </div>

        <div className="mx-auto flex max-w-5xl gap-5 overflow-x-auto border-t border-[#eceae2] px-5">
          {TABS.map((t) => {
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`relative shrink-0 py-3 text-xs transition ${
                  active ? 'font-semibold text-[#161816]' : 'text-stone-500 hover:text-[#161816]'
                }`}
              >
                {t.label}
                {active && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2d3a2e]" />}
              </button>
            )
          })}
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-8 sm:py-10">
        <div className="border-b border-[#e2e0d8] pb-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-stone-500">
            Policy Version {policyVersion} · India
          </p>
          <h1 className="mt-1 font-mono text-2xl font-medium">
            {TABS.find((t) => t.id === activeTab)?.label}
          </h1>
        </div>

        <div className="mt-6 border border-[#d6d3c9] bg-[#ebe9e0] px-4 py-3 text-xs leading-relaxed text-[#161816]">
          <span className="font-semibold">Independent Platform Notice:</span> EX-SERVICEMEN RESETTLEMENT HUB is a private platform and is{' '}
          <span className="font-semibold">not</span> affiliated with, endorsed by, or an official portal of the Ministry of Defence (MoD), Indian Army, Indian Navy, Indian Air Force, or UIDAI.
        </div>

        {activeTab === 'privacy' && (
          <div className="mt-6 space-y-6 border border-[#e2e0d8] bg-white p-6 text-sm leading-relaxed text-stone-700">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#161816]">
                1. Personal Data Collected & Purpose (DPDP Act, 2023)
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li>
                  <span className="font-medium text-[#161816]">Ex-Servicemen registration & profile fields:</span> Full name, mobile number, optional email, city/district & state, date of birth, bio summary, service wing & tenure, trade, height/weight, languages, open-to-work & availability status, training courses, personal habits, abilities, job preferences, optional profile photo, and optional nominee name/contact. Profile fields for service number, medical category, exit status, and conduct remain blank because the Admin Verification screen does not populate them.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Uploaded documents & technical logs:</span> Unclassified files you upload (such as discharge certificate, skill certificate, marksheet, ID, police verification, driving/arms licences, and medical fitness documents), consent ledger timestamps, and IP address / browser user-agent metadata in consent and security audit logs.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Visit counts:</span> We use Vercel Web Analytics, without cookies, to count visits.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">How employer visibility works:</span> When your profile has <span className="font-medium">Open to work</span> enabled (off by default) and active consent, verified employers can browse your work summary (name, wing, tenure, trade, location, availability, preferred shifts, and habits/abilities marked visible). Your service number, date of birth, medical category, profile photo, bio, and uploaded documents stay hidden on the server until you approve a request (`7 days`, `30 days`, `90 days`, `1 year`, or `Until revoked`). Approving even one document unlocks those dossier fields along with the selected document(s) until expiry or revocation.
                </li>
              </ul>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                2. Aadhaar & Masked-ID Handling
              </h2>
              <p className="text-xs">
                EX-SERVICEMEN RESETTLEMENT HUB does not require Aadhaar — you may use PAN, Driving Licence, or Passport instead, or a Masked Aadhaar (last 4 digits only). 12-digit Aadhaar patterns are blocked automatically on tested server text inputs: registration forms, profile edits, habits, abilities, document upload forms, company profile edits, office image captions, job posts, consent/share requests, job reports, and grievances. Uploaded PDF and image files are <span className="font-medium">not</span> OCR-scanned automatically and rely on uploader confirmation and manual Verification Desk inspection.
              </p>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                3. Account Rights (Access, Correction, Consent & Erasure)
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li>
                  <span className="font-medium text-[#161816]">Access & JSON export:</span> Ex-Servicemen (in <span className="font-mono">Profile → Privacy & settings</span>) and Employers (in <span className="font-mono">Company & Posts</span>) can download a JSON export of their own account metadata. Uploaded binary files can be downloaded separately.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Correction:</span> You can edit self-declared profile fields, habits, abilities, and job preferences anytime. Uploaded documents cannot be edited after submission — delete the document and upload a new one. Your identity badge updates from <span className="font-mono">Self-declared</span> to <span className="font-mono">Verified</span> only when the Verification Desk verifies an uploaded Discharge Certificate.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Consent withdrawal & re-grant:</span> Either an Ex-Serviceman or an Employer can withdraw platform consent anytime in settings. Withdrawal immediately revokes active document approvals, cancels pending requests, and cuts server roster discovery and file downloads (and hides employer job posts). Submitted job applications remain in application history unless closed. You can grant consent again from settings (previously revoked document shares remain revoked until newly approved).
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Account deletion:</span> Deleting your account immediately removes your profile/company details, documents, uploaded files/photos, job posts, requests, applications, and active sessions from the app. Minimum registration metadata, consent records, and security/activity logs are kept in access-restricted archive tables (not readable by any app route) for <span className="font-medium">400 days</span> and then permanently purged.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Nominee contact on file:</span> You can record a nominee name and contact in <span className="font-mono">Privacy & settings</span>; self-service nominee login or automated transfer is not implemented in the application.
                </li>
              </ul>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                4. Retention Schedule & Server Controls
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li><span className="font-medium text-[#161816]">Deleted accounts:</span> Profile, company data, documents, and files erased immediately; minimal registration details, consent records, and logs purged after <span className="font-mono">400 days</span>.</li>
                <li><span className="font-medium text-[#161816]">Inactive / unverified accounts:</span> <span className="font-mono">12-month (365-day)</span> policy threshold; automatic deletion is disabled until an advance warning notification provider is configured.</li>
                <li><span className="font-medium text-[#161816]">Sessions & OTPs:</span> Expired or revoked sessions purged after <span className="font-mono">30 days</span>; used or expired OTP codes purged after <span className="font-mono">1 day</span>.</li>
                <li><span className="font-medium text-[#161816]">Consent requests & logs:</span> Access stops immediately upon expiry/decline/revocation; inactive request records, <span className="font-mono">audit_log</span>, and <span className="font-mono">activity_log</span> purged after <span className="font-mono">400 days</span>.</li>
                <li><span className="font-medium text-[#161816]">Resolved grievances:</span> Purged after <span className="font-mono">3 years (1,095 days)</span>.</li>
                <li><span className="font-medium text-[#161816]">Transport & storage:</span> Passwords use salted <span className="font-mono">scrypt</span> hashes, sessions use server-validated signed <span className="font-mono">HttpOnly</span> cookies, and database TLS verification uses an environment-configured CA when provided.</li>
              </ul>
            </section>
          </div>
        )}

        {activeTab === 'terms' && (
          <div className="mt-6 space-y-6 border border-[#e2e0d8] bg-white p-6 text-sm leading-relaxed text-stone-700">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#161816]">
                1. Non-Classified Service Records (OpSec Undertaking)
              </h2>
              <p className="text-xs">
                By registering, users undertake never to upload or enter classified, secret, or restricted defence documents, unit deployment coordinates, movement orders, weapon/cryptographic SOPs, or personal data/photos of serving personnel. Upload only unclassified civilian or exit records.
              </p>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                2. Platform Role & Moderation
              </h2>
              <p className="text-xs">
                EX-SERVICEMEN RESETTLEMENT HUB connects Ex-Servicemen and registered employers and is free for Ex-Servicemen. The Verification Desk checks uploaded document attachments before marking documents <span className="font-mono">Verified</span> and can reject documents or remove reported job listings. Employers remain solely responsible for employment contracts, background checks, and compliance with Indian law.
              </p>
            </section>
          </div>
        )}

        {activeTab === 'employer' && (
          <div className="mt-6 space-y-6 border border-[#e2e0d8] bg-white p-6 text-sm leading-relaxed text-stone-700">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#161816]">
                1. Employer Verification & Compliance Rules
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li>
                  <span className="font-medium text-[#161816]">Required platform verification files:</span> Companies must upload and pass Verification Desk checks for their Registration certificate, GST certificate, company PAN, and (for security agencies or PSARA licence holders) PSARA licence before leaving <span className="font-mono">Pending review</span>. Unverified or consent-withdrawn companies cannot view the candidate roster, request documents, or publish job posts, and existing jobs are hidden automatically when verification returns to <span className="font-mono">Pending review</span>.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Optional filings & statutory duties:</span> EPF and ESIC certificate uploads are optional in the portal unless required by law for your workforce. Valid PSARA renewal dates, Minimum Wages compliance, and zero-fee hiring remain employer legal responsibilities and are not automatically verified by the platform.
                </li>
              </ul>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                2. Employer Data Handling Undertaking
              </h2>
              <p className="text-xs">
                Employers undertake to use consented candidate documents strictly to evaluate the candidate for stated openings, never charge placement or deposit fees to Ex-Servicemen, and respect consent expiry or revocation.
              </p>
            </section>
          </div>
        )}

        {activeTab === 'grievance' && (
          <div className="mt-6 space-y-6">
            <div className="border border-[#e2e0d8] bg-white p-6 text-xs leading-relaxed text-stone-700">
              <h2 className="text-sm font-semibold text-[#161816]">Grievance Submission</h2>
              <p className="mt-2 text-stone-600">
                Legal entity name, registered Indian office address, named Grievance Officer, and verified direct officer email/phone will be published here once confirmed before public launch. Submitting this form records your ticket in the platform database and issues an immediate reference ID on screen.
              </p>
            </div>

            <form
              onSubmit={handleGrievanceSubmit}
              className="space-y-4 border border-[#e2e0d8] bg-white p-6"
            >
              <h3 className="text-sm font-semibold text-[#161816]">Submit a grievance</h3>
              {ticketId && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  Grievance recorded (Reference ID:{' '}
                  <span className="font-mono font-semibold">{ticketId}</span>). Save this reference ID for tracking.
                </div>
              )}
              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">Your name *</label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    Email or mobile number *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.contact}
                    onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className={inputCls}
                >
                  <option value="DPDP / Personal Data Rights">DPDP / Personal Data Rights</option>
                  <option value="Unauthorised Document Access">Unauthorised Document Access</option>
                  <option value="Fraud / Fee Demand by Employer">Fraud / Fee Demand by Employer</option>
                  <option value="OpSec / Content Takedown (IT Rules 2021)">
                    OpSec / Content Takedown (IT Rules 2021)
                  </option>
                  <option value="Other Legal or Account Issue">Other Legal or Account Issue</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Details *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe the issue, account/company involved, and requested action..."
                  className={inputCls}
                />
              </div>
              <button type="submit" disabled={submitting} className={btnPrimary}>
                {submitting ? 'Submitting...' : 'Submit grievance'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  )
}
