import React, { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { btnPrimary, inputCls } from './UI'

const TABS = [
  { id: 'privacy', label: 'Privacy & DPDP Act 2023' },
  { id: 'terms', label: 'Terms & Defence OpSec' },
  { id: 'employer', label: 'Employer & PSARA Rules' },
  { id: 'grievance', label: 'Grievance Officer' },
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
                src="/logo.png"
                alt="SWASTIK CMD"
                className="h-9 w-9 shrink-0 rounded-full object-contain"
              />
              <span className="text-sm font-semibold tracking-[0.04em]">SWASTIK CMD</span>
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
            Policy Version {policyVersion} · Applicable in India
          </p>
          <h1 className="mt-1 font-mono text-2xl font-medium">
            {TABS.find((t) => t.id === activeTab)?.label}
          </h1>
        </div>

        {/* Independent Platform Notice */}
        <div className="mt-6 border border-[#d6d3c9] bg-[#ebe9e0] px-4 py-3 text-xs leading-relaxed text-[#161816]">
          <span className="font-semibold">Independent Platform Notice:</span> SWASTIK CMD is a private employment and consent-based credential registry for ex-Agniveers. It is{' '}
          <span className="font-semibold">not</span> affiliated with, endorsed by, or an official portal of the Ministry of Defence (MoD), Indian Army, Indian Navy, Indian Air Force, or UIDAI.
        </div>

        {activeTab === 'privacy' && (
          <div className="mt-6 space-y-6 border border-[#e2e0d8] bg-white p-6 text-sm leading-relaxed text-stone-700">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#161816]">
                1. Itemised Notice under the Digital Personal Data Protection Act, 2023 (DPDP Act)
              </h2>
              <p className="text-xs">
                Under Sections 5 and 6 of the DPDP Act, 2023, SWASTIK CMD acts as a Data Fiduciary when collecting and processing your personal data strictly on your free, specific, informed, unconditional, and unambiguous consent.
              </p>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li>
                  <span className="font-medium text-[#161816]">Personal data collected:</span> Name, mobile/email, city/district, service wing & tenure (4 or 6 years), trade, medical fitness category, languages, height/weight, habits, skills, and documents you choose to upload.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Specified purposes:</span> (a) Matching ex-Agniveers with verified civilian/security employers, (b) Verification of authentic exit & educational credentials, and (c) Time-bound, purpose-limited sharing only when you click <span className="font-medium">Approve</span>.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">No silent sharing:</span> Employers cannot open your uploaded files, issuer reference numbers, or date of birth unless you grant an explicit, time-limited approval (7 days to 1 year, or until revoked).
                </li>
              </ul>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                2. Aadhaar Act, 2016 & UIDAI Masked-ID Rules
              </h2>
              <p className="text-xs">
                In compliance with the Aadhaar (Targeted Delivery of Financial and Other Subsidies, Benefits and Services) Act, 2016 and UIDAI guidelines, SWASTIK CMD{' '}
                <span className="font-semibold text-[#161816]">does not require Aadhaar</span> and{' '}
                <span className="font-semibold text-[#161816]">prohibits storing full 12-digit Aadhaar numbers</span>. You may use PAN, Driving Licence, or Passport as an alternative ID, or upload only a <span className="font-medium">Masked Aadhaar</span> (downloaded from myAadhaar / DigiLocker showing only the last 4 digits). Any 12-digit Aadhaar pattern entered into text fields is automatically blocked.
              </p>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                3. Your Rights as a Data Principal (Sections 11–14, DPDP Act 2023)
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li>
                  <span className="font-medium text-[#161816]">Right to access & portability (Sec. 11):</span> Download a complete JSON copy of your profile, documents, consents, and applications inside <span className="font-mono">Profile → Privacy & settings</span>.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Right to correction & erasure (Sec. 12):</span> Edit any record anytime or permanently delete your account and uploaded files via <span className="font-mono">Delete my account</span>.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Right to withdraw consent (Sec. 6(4)):</span> Revoke access for any single company or withdraw platform consent in <span className="font-mono">Privacy & settings</span>, which immediately revokes all active employer shares.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Right to nominate (Sec. 14):</span> Designate a nominee in your Privacy & settings modal to exercise your rights in the event of death or incapacity.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Right to grievance redressal (Sec. 13):</span> Contact our Grievance Officer below before escalating any unresolved complaint to the <span className="font-medium">Data Protection Board of India</span>.
                </li>
              </ul>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                4. Data Retention & Security Practices (IT Act, 2000 & SPDI Rules)
              </h2>
              <p className="text-xs">
                Passwords are stored with salted <span className="font-mono">scrypt</span> hashes, sessions use signed <span className="font-mono">HttpOnly</span> cookies, uploaded documents are access-controlled per-request on the server, and records are erased immediately upon account deletion or once the stated retention period expires unless retention is required by Indian law.
              </p>
            </section>
          </div>
        )}

        {activeTab === 'terms' && (
          <div className="mt-6 space-y-6 border border-[#e2e0d8] bg-white p-6 text-sm leading-relaxed text-stone-700">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#161816]">
                1. Official Secrets Act, 1923 & Armed Forces OpSec Undertaking
              </h2>
              <p className="text-xs">
                Every ex-Agniveer user strictly undertakes that they will{' '}
                <span className="font-semibold text-[#161816]">never</span> upload, type, or share:
              </p>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li>Classified, secret, confidential, or restricted defence documents;</li>
                <li>Unit locations, operational postings, deployment coordinates, movement orders, or patrol schedules;</li>
                <li>Weapon, radar, cryptographic, or tactical SOP manuals; or</li>
                <li>Personal data or photographs of serving Armed Forces personnel.</li>
              </ul>
              <p className="text-xs">
                Only unclassified post-service certificates (Discharge Certificate, Agniveer Skill Certificate, Educational Equivalence, Civilian Licenses, and Medical Fitness Category) may be uploaded.
              </p>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                2. Intermediary Role (IT Act, 2000 Sec. 79 & IT Rules, 2021)
              </h2>
              <p className="text-xs">
                SWASTIK CMD operates as an online intermediary connecting ex-Agniveers and registered employers. Employers are solely responsible for independent background checks, employment contracts, wages, and statutory compliance. SWASTIK CMD does not guarantee job placement and charges{' '}
                <span className="font-semibold">zero fees to Agniveers</span>.
              </p>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                3. Prohibited Conduct & Takedown
              </h2>
              <p className="text-xs">
                Impersonation, forged discharge/skill certificates (punishable under the Bharatiya Nyaya Sanhita, 2023), demanding placement fees or deposits from candidates, or posting misleading job terms will result in immediate account termination and reporting to lawful authorities.
              </p>
            </section>
          </div>
        )}

        {activeTab === 'employer' && (
          <div className="mt-6 space-y-6 border border-[#e2e0d8] bg-white p-6 text-sm leading-relaxed text-stone-700">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#161816]">
                1. PSARA, 2005 & Indian Labour Compliance
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li>
                  <span className="font-medium text-[#161816]">PSARA Licence:</span> Private security agencies hiring guards or supervisors must hold an active state licence under the Private Security Agencies (Regulation) Act, 2005 (PSARA) and keep valid registration, GSTIN, PAN, EPF, and ESIC records on file.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Zero Candidate Fees:</span> Employers and their recruiters must never charge any registration, training, uniform deposit, or placement fee from Agniveers.
                </li>
                <li>
                  <span className="font-medium text-[#161816]">Statutory Benefits:</span> Job posts must accurately state monthly wages (complying with applicable Minimum Wages), duty hours, weekly offs, and EPF/ESIC coverage.
                </li>
              </ul>
            </section>

            <section className="space-y-2 border-t border-[#eceae2] pt-5">
              <h2 className="text-sm font-semibold text-[#161816]">
                2. Employer Obligations as a DPDP Data Fiduciary
              </h2>
              <p className="text-xs">
                When an ex-Agniveer approves access to their masked identity or service documents, the Employer becomes an independent Data Fiduciary for that copy and legally agrees to:
              </p>
              <ul className="list-disc space-y-1 pl-5 text-xs">
                <li>Process the documents solely to evaluate the candidate for the stated job opening;</li>
                <li>Never sell, publish, transfer to unconsented third parties, or retain records beyond the hiring evaluation or approved expiry period;</li>
                <li>Honour candidate revocation immediately and report any personal data breach as required under Section 8(6) of the DPDP Act, 2023.</li>
              </ul>
            </section>
          </div>
        )}

        {activeTab === 'grievance' && (
          <div className="mt-6 space-y-6">
            <div className="border border-[#e2e0d8] bg-white p-6 text-xs leading-relaxed text-stone-700">
              <h2 className="text-sm font-semibold text-[#161816]">
                Grievance & Data Protection Officer (IT Rules 2021 & DPDP Act 2023)
              </h2>
              <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <dt className="text-stone-400">Designated Officer</dt>
                  <dd className="mt-0.5 font-medium text-[#161816]">
                    Grievance Officer — SWASTIK CMD Compliance Desk
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-400">Official Email</dt>
                  <dd className="mt-0.5 font-mono text-[#161816]">grievance@swastikcmd.in</dd>
                </div>
                <div>
                  <dt className="text-stone-400">Response SLA</dt>
                  <dd className="mt-0.5 font-medium text-[#161816]">
                    Acknowledge in 24 hrs · Resolve within 15 days
                  </dd>
                </div>
              </dl>
            </div>

            <form
              onSubmit={handleGrievanceSubmit}
              className="space-y-4 border border-[#e2e0d8] bg-white p-6"
            >
              <h3 className="text-sm font-semibold text-[#161816]">Submit a formal grievance</h3>
              {ticketId && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  Your grievance has been logged (Reference ID:{' '}
                  <span className="font-mono font-semibold">{ticketId}</span>). Our Grievance Officer will respond within 15 days.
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
