import React, { useState } from 'react'
import { Plus, Pencil, Trash2, Check, X, ArrowUpRight, Upload } from 'lucide-react'
import { Modal, StatusText, btnPrimary, btnSecondary, inputCls } from './UI'
import {
  ABILITY_CATEGORIES,
  ABILITY_LEVELS,
  ARMED_ROLE_OPTIONS,
  CITY_OPTIONS,
  DUTY_HOUR_OPTIONS,
  FACILITY_OPTIONS,
  HABIT_CATEGORIES,
  HABIT_FREQUENCIES,
  JOB_TYPE_OPTIONS,
  MEDICAL_CATEGORIES,
  SERVICE_WINGS,
  SHIFT_OPTIONS,
  TENURE_OPTIONS,
  WEEKLY_OFF_OPTIONS,
  formatDate,
  initials,
} from '../utils/helpers'

export default function HabitsAbilitiesView({ state, actions, onNavigate }) {
  const {
    profile,
    habits,
    abilities,
    documents,
    requests,
    companies,
    consents = [],
    auditLog = [],
    policyVersion = '2026.1-IN',
    language = 'English',
  } = state

  const todayIso = new Date().toISOString().slice(0, 10)
  const pendingCount = requests.filter(
    (r) => r.personId === profile.id && r.status === 'Pending',
  ).length
  const activeAccess = requests.filter(
    (r) =>
      r.personId === profile.id &&
      r.status === 'Approved' &&
      (!r.expiresAt || r.expiresAt >= todayIso),
  )
  const verifiedDocsCount = documents.filter((d) => d.status === 'Verified').length
  const getCompanyName = (id) => companies.find((c) => c.id === id)?.name || 'Company'

  // Modals
  const [editProfileOpen, setEditProfileOpen] = useState(false)
  const [profileForm, setProfileForm] = useState(profile)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [prefsForm, setPrefsForm] = useState(profile.jobPreferences || {})
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [nomineeForm, setNomineeForm] = useState({
    nomineeName: profile.nomineeName || '',
    nomineeContact: profile.nomineeContact || '',
  })
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [pwError, setPwError] = useState('')
  const [newTraining, setNewTraining] = useState('')

  // Quick inline add states
  const [addingHabit, setAddingHabit] = useState(false)
  const [habitDraft, setHabitDraft] = useState({
    title: '',
    category: 'Discipline',
    frequency: 'Daily',
    consistency: '',
    visible: true,
  })
  const [editingHabitId, setEditingHabitId] = useState(null)
  const [editHabitDraft, setEditHabitDraft] = useState(null)

  const [addingAbility, setAddingAbility] = useState(false)
  const [abilityDraft, setAbilityDraft] = useState({
    title: '',
    category: 'Operations',
    level: 'Intermediate',
    linkedDocId: '',
    visible: true,
  })
  const [editingAbilityId, setEditingAbilityId] = useState(null)
  const [editAbilityDraft, setEditAbilityDraft] = useState(null)

  const getDoc = (id) => documents.find((d) => d.id === id)

  const saveProfile = (e) => {
    e.preventDefault()
    actions.updateProfile({
      fullName: profileForm.fullName.trim() || profile.fullName,
      wing: profileForm.wing,
      tenure: profileForm.tenure,
      trade: profileForm.trade.trim(),
      batchYear: profileForm.batchYear.trim(),
      location: profileForm.location.trim(),
      dateOfBirth: profileForm.dateOfBirth?.trim() || '',
      heightWeight: profileForm.heightWeight?.trim() || '',
      languages: profileForm.languages?.trim() || '',
      educationCredit: profileForm.educationCredit.trim(),
      availability: profileForm.availability.trim(),
      openToWork: profileForm.openToWork !== false,
      bio: profileForm.bio.trim(),
    })
    setEditProfileOpen(false)
  }

  const toggleArr = (arr = [], val) =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]

  const savePrefs = (e) => {
    e.preventDefault()
    actions.updateProfile({ jobPreferences: prefsForm })
    setPrefsOpen(false)
  }

  const downloadMyData = () => {
    window.open('/api/agniveer/export', '_blank')
  }

  const addTrainingItem = (e) => {
    e.preventDefault()
    if (!newTraining.trim()) return
    const next = [...(profile.trainingCompleted || []), newTraining.trim()]
    actions.updateProfile({ trainingCompleted: next })
    setNewTraining('')
  }

  const removeTrainingItem = (idx) => {
    const next = (profile.trainingCompleted || []).filter((_, i) => i !== idx)
    actions.updateProfile({ trainingCompleted: next })
  }

  const prefs = profile.jobPreferences || {}

  const submitNewHabit = (e) => {
    e.preventDefault()
    if (!habitDraft.title.trim()) return
    actions.addHabit(habitDraft)
    setHabitDraft({
      title: '',
      category: 'Discipline',
      frequency: 'Daily',
      consistency: '',
      visible: true,
    })
    setAddingHabit(false)
  }

  const saveEditHabit = (e) => {
    e.preventDefault()
    if (!editHabitDraft?.title?.trim()) return
    actions.updateHabit(editingHabitId, editHabitDraft)
    setEditingHabitId(null)
    setEditHabitDraft(null)
  }

  const submitNewAbility = (e) => {
    e.preventDefault()
    if (!abilityDraft.title.trim()) return
    actions.addAbility({ ...abilityDraft, linkedDocId: abilityDraft.linkedDocId || null })
    setAbilityDraft({
      title: '',
      category: 'Operations',
      level: 'Intermediate',
      linkedDocId: '',
      visible: true,
    })
    setAddingAbility(false)
  }

  const saveEditAbility = (e) => {
    e.preventDefault()
    if (!editAbilityDraft?.title?.trim()) return
    actions.updateAbility(editingAbilityId, {
      ...editAbilityDraft,
      linkedDocId: editAbilityDraft.linkedDocId || null,
    })
    setEditingAbilityId(null)
    setEditAbilityDraft(null)
  }

  return (
    <div className="space-y-10">
      {/* Agniveer Identity & Service Header */}
      <section className="space-y-6 border-b border-[#e2e0d8] pb-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex shrink-0 flex-col items-center gap-1.5">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  className="h-16 w-16 rounded-[4px] border border-[#d8d5cc] object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-[4px] bg-[#2d3a2e] text-base font-semibold text-white">
                  {initials(profile.fullName)}
                </div>
              )}
              <div className="flex items-center gap-2 text-[11px]">
                <label className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#2d3a2e] hover:underline underline-offset-2">
                  <Upload className="h-3 w-3" />
                  {uploadingPhoto ? 'Uploading...' : profile.photoUrl ? 'Change' : 'Add photo'}
                  <input
                    type="file"
                    disabled={uploadingPhoto}
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (!file) return
                      setUploadingPhoto(true)
                      try {
                        await actions.uploadAgniveerPhoto(file)
                      } finally {
                        setUploadingPhoto(false)
                      }
                    }}
                  />
                </label>
                {profile.photoUrl && !uploadingPhoto && (
                  <button
                    type="button"
                    onClick={() => actions.deleteAgniveerPhoto()}
                    className="text-stone-400 hover:text-red-700"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-[#161816]">
                  {profile.fullName}
                </h1>
                <StatusText
                  status={profile.identityLevel === 'Verified' ? 'Verified' : 'Pending'}
                  label={profile.identityLevel || 'Self-declared'}
                />
                <button
                  type="button"
                  onClick={() => actions.updateProfile({ openToWork: !profile.openToWork })}
                  className={`rounded-[3px] border px-2 py-0.5 text-[11px] font-medium transition ${
                    profile.openToWork
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-stone-200 bg-stone-100 text-stone-500'
                  }`}
                >
                  {profile.openToWork ? 'Open to work' : 'Not looking'}
                </button>
              </div>
              <p className="mt-0.5 text-sm text-stone-600">
                Ex-Serviceman · {profile.wing} · {profile.trade}
              </p>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-600">
                {profile.bio}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-500">
                <span>{profile.location}</span>
                <span>{profile.availability}</span>
                <button
                  type="button"
                  onClick={() => onNavigate('documents')}
                  className="inline-flex items-center gap-1 text-[#161816] underline decoration-stone-300 underline-offset-4 transition hover:decoration-[#2d3a2e]"
                >
                  <span className="tabular-nums">{verifiedDocsCount}</span> verified documents
                  <ArrowUpRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('jobs')}
                  className="inline-flex items-center gap-1 text-[#161816] underline decoration-stone-300 underline-offset-4 transition hover:decoration-[#2d3a2e]"
                >
                  My applications
                  <ArrowUpRight className="h-3 w-3" />
                </button>
                {pendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('companies')}
                    className="inline-flex items-center gap-1 font-medium text-amber-800 underline decoration-amber-500/60 underline-offset-4 hover:text-amber-950"
                  >
                    {pendingCount} pending {pendingCount === 1 ? 'request' : 'requests'}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setNomineeForm({
                  nomineeName: profile.nomineeName || '',
                  nomineeContact: profile.nomineeContact || '',
                })
                setSettingsOpen(true)
              }}
              className={btnSecondary}
            >
              Privacy & settings
            </button>
            <button
              type="button"
              onClick={() => {
                setProfileForm({ ...profile })
                setEditProfileOpen(true)
              }}
              className={btnSecondary}
            >
              Customise profile
            </button>
          </div>
        </div>

        {/* Service & Personal Details Strip */}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[#e2e0d8] pt-5 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-stone-400">Service No.</dt>
            <dd className="mt-0.5 font-mono text-xs font-medium text-[#161816]">
              {profile.serviceCode || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-stone-400">Tenure / Exit</dt>
            <dd className="mt-0.5 font-mono text-xs font-medium text-[#161816]">
              {profile.tenure} ({profile.batchYear || '—'})
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-stone-400">Medical</dt>
            <dd className="mt-0.5 font-mono text-xs font-medium text-[#161816]">
              {profile.medicalCategory || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-stone-400">Height / Weight</dt>
            <dd className="mt-0.5 text-xs font-medium text-[#161816]">
              {profile.heightWeight || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-stone-400">Date of birth</dt>
            <dd className="mt-0.5 text-xs font-medium text-[#161816]">
              {profile.dateOfBirth ? `${profile.dateOfBirth} (hidden until approved)` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-stone-400">Languages</dt>
            <dd className="mt-0.5 text-xs font-medium text-[#161816]">
              {profile.languages || '—'}
            </dd>
          </div>
        </dl>
        <p className="text-[11px] text-stone-400">
          Identity status updates to Verified when Verification Desk approves your Discharge Certificate. Service No., Medical, Conduct, and Exit fields are left blank (not set on the Admin screen). Do not add unit names, postings or operation details.
        </p>
      </section>

      {/* Training Completed & Job Preferences */}
      <section className="grid grid-cols-1 gap-8 border-b border-[#e2e0d8] pb-8 md:grid-cols-2">
        <div>
          <h2 className="text-sm font-semibold text-[#161816]">Training completed</h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Service and civilian training without unit names or postings.
          </p>
          <ul className="mt-3 divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {(profile.trainingCompleted || []).map((t, i) => (
              <li key={`${t}_${i}`} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs text-[#161816]">
                <span>{t}</span>
                <button
                  type="button"
                  onClick={() => removeTrainingItem(i)}
                  className="text-stone-400 hover:text-red-700"
                  aria-label="Remove training"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={addTrainingItem} className="mt-2.5 flex gap-2">
            <input
              type="text"
              value={newTraining}
              onChange={(e) => setNewTraining(e.target.value)}
              placeholder="Add training course..."
              className={inputCls}
            />
            <button type="submit" className={btnSecondary}>Add</button>
          </form>
        </div>

        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#161816]">Job preferences</h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Used to match roles and show availability to employers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPrefsForm({
                  shifts: [],
                  facilities: [],
                  jobTypes: [],
                  ...prefs,
                })
                setPrefsOpen(true)
              }}
              className="text-xs font-medium text-[#2d3a2e] hover:underline underline-offset-4"
            >
              Edit
            </button>
          </div>
          <dl className="mt-3 divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white text-xs">
            <div className="flex justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-stone-500">Target roles</dt>
              <dd className="text-right font-medium text-[#161816]">{prefs.role || '—'}</dd>
            </div>
            <div className="flex justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-stone-500">Cities</dt>
              <dd className="text-right font-medium text-[#161816]">
                {[prefs.preferredCity, prefs.secondCity].filter(Boolean).join(', ') || '—'}
                {prefs.willingToRelocate ? ' (open to relocate)' : ''}
              </dd>
            </div>
            <div className="flex justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-stone-500">Salary expectation</dt>
              <dd className="font-mono text-right font-medium text-[#161816]">
                {prefs.minSalary || prefs.expectedSalary
                  ? `₹${prefs.minSalary || '—'} – ₹${prefs.expectedSalary || '—'}/mo`
                  : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-stone-500">Shift & hours</dt>
              <dd className="text-right font-medium text-[#161816]">
                {(prefs.shifts || []).join(', ') || 'Any'} · {prefs.dutyHours || '—'} · {prefs.weeklyOff || '—'} off
              </dd>
            </div>
            <div className="flex justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-stone-500">Facilities needed</dt>
              <dd className="text-right font-medium text-[#161816]">
                {(prefs.facilities || []).join(', ') || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-stone-500">Type / Armed / Join</dt>
              <dd className="text-right font-medium text-[#161816]">
                {(prefs.jobTypes || []).join(', ') || '—'} · {prefs.armedRole || 'Unarmed'} · {prefs.canJoinFrom || '—'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Personal Habits & Discipline */}
      <section>
        <div className="flex items-end justify-between border-b border-[#e2e0d8] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#161816]">
              Personal habits & discipline
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Daily routines, fitness, and safety practices visible to registered employers.
            </p>
          </div>
          {!addingHabit && (
            <button
              type="button"
              onClick={() => setAddingHabit(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2d3a2e] hover:underline underline-offset-4"
            >
              <Plus className="h-3.5 w-3.5" />
              Add habit
            </button>
          )}
        </div>

        {addingHabit && (
          <form onSubmit={submitNewHabit} className="border-b border-[#e2e0d8] bg-white px-4 py-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <input
                  autoFocus
                  required
                  type="text"
                  value={habitDraft.title}
                  onChange={(e) => setHabitDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="e.g., 05:30 AM PT & 5 km run"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <select
                  value={habitDraft.category}
                  onChange={(e) => setHabitDraft((d) => ({ ...d, category: e.target.value }))}
                  className={inputCls}
                >
                  {HABIT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <select
                  value={habitDraft.frequency}
                  onChange={(e) => setHabitDraft((d) => ({ ...d, frequency: e.target.value }))}
                  className={inputCls}
                >
                  {HABIT_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={habitDraft.consistency}
                  onChange={(e) => setHabitDraft((d) => ({ ...d, consistency: e.target.value }))}
                  placeholder="Record / note"
                  className={inputCls}
                />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-stone-600">
                <input
                  type="checkbox"
                  checked={habitDraft.visible}
                  onChange={(e) => setHabitDraft((d) => ({ ...d, visible: e.target.checked }))}
                  className="h-3.5 w-3.5 rounded border-stone-300 accent-[#2d3a2e]"
                />
                Visible to employers
              </label>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setAddingHabit(false)} className={btnSecondary}>
                  Cancel
                </button>
                <button type="submit" className={btnPrimary}>
                  Save
                </button>
              </div>
            </div>
          </form>
        )}

        <ul className="divide-y divide-[#eceae2] border-b border-[#e2e0d8] bg-white">
          {habits.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-stone-500">
              No habits added yet.
            </li>
          ) : (
            habits.map((habit) =>
              editingHabitId === habit.id && editHabitDraft ? (
                <li key={habit.id} className="px-4 py-3.5">
                  <form
                    onSubmit={saveEditHabit}
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center"
                  >
                    <input
                      autoFocus
                      required
                      type="text"
                      value={editHabitDraft.title}
                      onChange={(e) => setEditHabitDraft((d) => ({ ...d, title: e.target.value }))}
                      className={`${inputCls} sm:col-span-5`}
                    />
                    <select
                      value={editHabitDraft.category}
                      onChange={(e) =>
                        setEditHabitDraft((d) => ({ ...d, category: e.target.value }))
                      }
                      className={`${inputCls} sm:col-span-2`}
                    >
                      {HABIT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <select
                      value={editHabitDraft.frequency}
                      onChange={(e) =>
                        setEditHabitDraft((d) => ({ ...d, frequency: e.target.value }))
                      }
                      className={`${inputCls} sm:col-span-2`}
                    >
                      {HABIT_FREQUENCIES.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editHabitDraft.consistency}
                      onChange={(e) =>
                        setEditHabitDraft((d) => ({ ...d, consistency: e.target.value }))
                      }
                      placeholder="Note"
                      className={`${inputCls} sm:col-span-2`}
                    />
                    <div className="flex items-center justify-end gap-1 sm:col-span-1">
                      <button
                        type="submit"
                        className="rounded p-1.5 text-[#2d3a2e] hover:bg-stone-100"
                        aria-label="Save habit"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHabitId(null)
                          setEditHabitDraft(null)
                        }}
                        className="rounded p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                        aria-label="Cancel"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                </li>
              ) : (
                <li
                  key={habit.id}
                  className="group flex flex-col gap-2 px-4 py-3.5 transition hover:bg-[#faf9f6] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        habit.visible ? 'text-[#161816]' : 'text-stone-500'
                      }`}
                    >
                      {habit.title}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {habit.category} · {habit.frequency}
                      {habit.consistency ? ` · ${habit.consistency}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <button
                      type="button"
                      onClick={() => actions.toggleHabitVisibility(habit.id)}
                      className={`text-xs transition ${
                        habit.visible
                          ? 'text-stone-600 hover:text-[#161816]'
                          : 'text-stone-400 hover:text-stone-700'
                      }`}
                    >
                      {habit.visible ? 'Visible' : 'Private'}
                    </button>
                    <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHabitId(habit.id)
                          setEditHabitDraft({
                            title: habit.title,
                            category: habit.category,
                            frequency: habit.frequency,
                            consistency: habit.consistency || '',
                            visible: habit.visible,
                          })
                        }}
                        className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-800"
                        aria-label="Edit habit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.deleteHabit(habit.id)}
                        className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                        aria-label="Delete habit"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ),
            )
          )}
        </ul>
      </section>

      {/* Abilities & Service Skills */}
      <section>
        <div className="flex items-end justify-between border-b border-[#e2e0d8] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#161816]">
              Abilities & service skills
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Link verified service certificates, licenses, or diplomas to back each skill.
            </p>
          </div>
          {!addingAbility && (
            <button
              type="button"
              onClick={() => setAddingAbility(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2d3a2e] hover:underline underline-offset-4"
            >
              <Plus className="h-3.5 w-3.5" />
              Add ability
            </button>
          )}
        </div>

        {addingAbility && (
          <form onSubmit={submitNewAbility} className="border-b border-[#e2e0d8] bg-white px-4 py-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <input
                  autoFocus
                  required
                  type="text"
                  value={abilityDraft.title}
                  onChange={(e) => setAbilityDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="e.g., Radio ops, HMV driving, CCTV"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <select
                  value={abilityDraft.category}
                  onChange={(e) => setAbilityDraft((d) => ({ ...d, category: e.target.value }))}
                  className={inputCls}
                >
                  {ABILITY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <select
                  value={abilityDraft.level}
                  onChange={(e) => setAbilityDraft((d) => ({ ...d, level: e.target.value }))}
                  className={inputCls}
                >
                  {ABILITY_LEVELS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <select
                  value={abilityDraft.linkedDocId}
                  onChange={(e) =>
                    setAbilityDraft((d) => ({ ...d, linkedDocId: e.target.value }))
                  }
                  className={inputCls}
                >
                  <option value="">No supporting document</option>
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-stone-600">
                <input
                  type="checkbox"
                  checked={abilityDraft.visible}
                  onChange={(e) => setAbilityDraft((d) => ({ ...d, visible: e.target.checked }))}
                  className="h-3.5 w-3.5 rounded border-stone-300 accent-[#2d3a2e]"
                />
                Visible to employers
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddingAbility(false)}
                  className={btnSecondary}
                >
                  Cancel
                </button>
                <button type="submit" className={btnPrimary}>
                  Save
                </button>
              </div>
            </div>
          </form>
        )}

        <ul className="divide-y divide-[#eceae2] border-b border-[#e2e0d8] bg-white">
          {abilities.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-stone-500">
              No abilities added yet.
            </li>
          ) : (
            abilities.map((ability) => {
              const linked = ability.linkedDocId ? getDoc(ability.linkedDocId) : null
              if (editingAbilityId === ability.id && editAbilityDraft) {
                return (
                  <li key={ability.id} className="px-4 py-3.5">
                    <form
                      onSubmit={saveEditAbility}
                      className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center"
                    >
                      <input
                        autoFocus
                        required
                        type="text"
                        value={editAbilityDraft.title}
                        onChange={(e) =>
                          setEditAbilityDraft((d) => ({ ...d, title: e.target.value }))
                        }
                        className={`${inputCls} sm:col-span-4`}
                      />
                      <select
                        value={editAbilityDraft.category}
                        onChange={(e) =>
                          setEditAbilityDraft((d) => ({ ...d, category: e.target.value }))
                        }
                        className={`${inputCls} sm:col-span-2`}
                      >
                        {ABILITY_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <select
                        value={editAbilityDraft.level}
                        onChange={(e) =>
                          setEditAbilityDraft((d) => ({ ...d, level: e.target.value }))
                        }
                        className={`${inputCls} sm:col-span-2`}
                      >
                        {ABILITY_LEVELS.map((l) => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                      <select
                        value={editAbilityDraft.linkedDocId || ''}
                        onChange={(e) =>
                          setEditAbilityDraft((d) => ({ ...d, linkedDocId: e.target.value }))
                        }
                        className={`${inputCls} sm:col-span-3`}
                      >
                        <option value="">No linked doc</option>
                        {documents.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.title}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center justify-end gap-1 sm:col-span-1">
                        <button
                          type="submit"
                          className="rounded p-1.5 text-[#2d3a2e] hover:bg-stone-100"
                          aria-label="Save ability"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAbilityId(null)
                            setEditAbilityDraft(null)
                          }}
                          className="rounded p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                          aria-label="Cancel"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </form>
                  </li>
                )
              }

              return (
                <li
                  key={ability.id}
                  className="group flex flex-col gap-2 px-4 py-3.5 transition hover:bg-[#faf9f6] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <p
                        className={`text-sm font-medium ${
                          ability.visible ? 'text-[#161816]' : 'text-stone-500'
                        }`}
                      >
                        {ability.title}
                      </p>
                      <span className="text-xs text-stone-500">{ability.level}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {ability.category}
                      {linked ? ` · Backed by ${linked.title}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-4">
                    <button
                      type="button"
                      onClick={() => actions.toggleAbilityVisibility(ability.id)}
                      className={`text-xs transition ${
                        ability.visible
                          ? 'text-stone-600 hover:text-[#161816]'
                          : 'text-stone-400 hover:text-stone-700'
                      }`}
                    >
                      {ability.visible ? 'Visible' : 'Private'}
                    </button>
                    <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAbilityId(ability.id)
                          setEditAbilityDraft({
                            title: ability.title,
                            category: ability.category,
                            level: ability.level,
                            linkedDocId: ability.linkedDocId || '',
                            visible: ability.visible,
                          })
                        }}
                        className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-800"
                        aria-label="Edit ability"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.deleteAbility(ability.id)}
                        className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                        aria-label="Delete ability"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              )
            })
          )}
        </ul>
      </section>

      {/* Edit Service Record Modal */}
      <Modal
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        title="Edit service record"
        subtitle="Changes update live in the Company view."
        size="lg"
      >
        <form onSubmit={saveProfile} className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#e2e0d8] bg-[#faf9f6] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-3">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  className="h-10 w-10 rounded-[4px] border border-[#d8d5cc] object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-[4px] bg-[#2d3a2e] text-xs font-semibold text-white">
                  {initials(profile.fullName)}
                </div>
              )}
              <div>
                <p className="font-medium text-[#161816]">Profile photograph</p>
                <p className="text-[11px] text-stone-500">Hidden from employers until you approve a request</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {profile.photoUrl && !uploadingPhoto && (
                <button
                  type="button"
                  onClick={() => actions.deleteAgniveerPhoto()}
                  className="text-xs text-stone-500 hover:text-red-700"
                >
                  Remove
                </button>
              )}
              <label className={`cursor-pointer ${btnSecondary}`}>
                {uploadingPhoto ? 'Uploading...' : profile.photoUrl ? 'Change photo' : 'Upload photo'}
                <input
                  type="file"
                  disabled={uploadingPhoto}
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    setUploadingPhoto(true)
                    try {
                      await actions.uploadAgniveerPhoto(file)
                    } finally {
                      setUploadingPhoto(false)
                    }
                  }}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Full name</label>
              <input
                required
                type="text"
                value={profileForm.fullName}
                onChange={(e) => setProfileForm((f) => ({ ...f, fullName: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">City & State</label>
              <input
                type="text"
                value={profileForm.location}
                onChange={(e) => setProfileForm((f) => ({ ...f, location: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Force wing</label>
              <select
                value={profileForm.wing}
                onChange={(e) => setProfileForm((f) => ({ ...f, wing: e.target.value }))}
                className={inputCls}
              >
                {SERVICE_WINGS.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Tenure</label>
              <select
                value={profileForm.tenure}
                onChange={(e) => setProfileForm((f) => ({ ...f, tenure: e.target.value }))}
                className={inputCls}
              >
                {TENURE_OPTIONS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Verification status
              </label>
              <div className="rounded-md border border-[#e2e0d8] bg-stone-50 px-3 py-2 text-xs text-stone-600">
                {profile.identityLevel || 'Self-declared'} (Verification Desk only)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Trade / specialization
              </label>
              <input
                type="text"
                value={profileForm.trade}
                onChange={(e) => setProfileForm((f) => ({ ...f, trade: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Batch years</label>
              <input
                type="text"
                value={profileForm.batchYear}
                onChange={(e) => setProfileForm((f) => ({ ...f, batchYear: e.target.value }))}
                placeholder="e.g., 2022–2026"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Education / credits
              </label>
              <input
                type="text"
                value={profileForm.educationCredit}
                onChange={(e) =>
                  setProfileForm((f) => ({ ...f, educationCredit: e.target.value }))
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Availability</label>
              <input
                type="text"
                value={profileForm.availability}
                onChange={(e) => setProfileForm((f) => ({ ...f, availability: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Height & weight</label>
              <input
                type="text"
                value={profileForm.heightWeight || ''}
                onChange={(e) => setProfileForm((f) => ({ ...f, heightWeight: e.target.value }))}
                placeholder="175 cm, 70 kg"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Languages</label>
              <input
                type="text"
                value={profileForm.languages || ''}
                onChange={(e) => setProfileForm((f) => ({ ...f, languages: e.target.value }))}
                placeholder="Hindi, English"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Date of birth</label>
              <input
                type="text"
                value={profileForm.dateOfBirth || ''}
                onChange={(e) => setProfileForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                placeholder="DD/MM/YYYY"
                className={inputCls}
              />
            </div>
          </div>

          <p className="text-[11px] text-stone-500">
            Date of birth is always hidden from employers until you approve a request.
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">Summary</label>
            <textarea
              rows={3}
              value={profileForm.bio}
              onChange={(e) => setProfileForm((f) => ({ ...f, bio: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditProfileOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" className={btnPrimary}>
              Save record
            </button>
          </div>
        </form>
      </Modal>

      {/* Job Preferences Modal */}
      <Modal
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title="Job preferences"
        subtitle="What you are looking for after service."
        size="lg"
      >
        <form onSubmit={savePrefs} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">Job role</label>
            <input
              type="text"
              value={prefsForm.role || ''}
              onChange={(e) => setPrefsForm((p) => ({ ...p, role: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Preferred city</label>
              <select
                value={prefsForm.preferredCity || ''}
                onChange={(e) => setPrefsForm((p) => ({ ...p, preferredCity: e.target.value }))}
                className={inputCls}
              >
                {CITY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Second choice city</label>
              <select
                value={prefsForm.secondCity || ''}
                onChange={(e) => setPrefsForm((p) => ({ ...p, secondCity: e.target.value }))}
                className={inputCls}
              >
                {CITY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Min salary (₹/mo)</label>
              <input
                type="number"
                value={prefsForm.minSalary || ''}
                onChange={(e) => setPrefsForm((p) => ({ ...p, minSalary: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Expected salary (₹/mo)</label>
              <input
                type="number"
                value={prefsForm.expectedSalary || ''}
                onChange={(e) => setPrefsForm((p) => ({ ...p, expectedSalary: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-stone-700">Shift</p>
            <div className="flex flex-wrap gap-2">
              {SHIFT_OPTIONS.map((sh) => (
                <button
                  key={sh}
                  type="button"
                  onClick={() => setPrefsForm((p) => ({ ...p, shifts: toggleArr(p.shifts, sh) }))}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                    (prefsForm.shifts || []).includes(sh)
                      ? 'border-[#2d3a2e] bg-[#2d3a2e] text-white'
                      : 'border-[#d8d5cc] bg-white text-stone-600'
                  }`}
                >
                  {sh}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Duty hours</label>
              <select
                value={prefsForm.dutyHours || '8 hours'}
                onChange={(e) => setPrefsForm((p) => ({ ...p, dutyHours: e.target.value }))}
                className={inputCls}
              >
                {DUTY_HOUR_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Weekly off</label>
              <select
                value={prefsForm.weeklyOff || '1 a week'}
                onChange={(e) => setPrefsForm((p) => ({ ...p, weeklyOff: e.target.value }))}
                className={inputCls}
              >
                {WEEKLY_OFF_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-stone-700">Facilities needed</p>
            <div className="flex flex-wrap gap-2">
              {FACILITY_OPTIONS.map((fac) => (
                <button
                  key={fac}
                  type="button"
                  onClick={() =>
                    setPrefsForm((p) => ({ ...p, facilities: toggleArr(p.facilities, fac) }))
                  }
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                    (prefsForm.facilities || []).includes(fac)
                      ? 'border-[#2d3a2e] bg-[#2d3a2e] text-white'
                      : 'border-[#d8d5cc] bg-white text-stone-600'
                  }`}
                >
                  {fac}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Armed role</label>
              <select
                value={prefsForm.armedRole || 'Unarmed'}
                onChange={(e) => setPrefsForm((p) => ({ ...p, armedRole: e.target.value }))}
                className={inputCls}
              >
                {ARMED_ROLE_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Can join from</label>
              <input
                type="text"
                value={prefsForm.canJoinFrom || ''}
                onChange={(e) => setPrefsForm((p) => ({ ...p, canJoinFrom: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {JOB_TYPE_OPTIONS.map((jt) => (
              <button
                key={jt}
                type="button"
                onClick={() => setPrefsForm((p) => ({ ...p, jobTypes: toggleArr(p.jobTypes, jt) }))}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                  (prefsForm.jobTypes || []).includes(jt)
                    ? 'border-[#2d3a2e] bg-[#2d3a2e] text-white'
                    : 'border-[#d8d5cc] bg-white text-stone-600'
                }`}
              >
                {jt}
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-stone-600">
            <input
              type="checkbox"
              checked={Boolean(prefsForm.willingToRelocate)}
              onChange={(e) => setPrefsForm((p) => ({ ...p, willingToRelocate: e.target.checked }))}
              className="h-3.5 w-3.5 accent-[#2d3a2e]"
            />
            Willing to relocate
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPrefsOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" className={btnPrimary}>
              Save preferences
            </button>
          </div>
        </form>
      </Modal>

      {/* Privacy & Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Privacy, DPDP Rights & Settings"
        subtitle={`Policy version ${policyVersion} · Digital Personal Data Protection Act, 2023`}
        size="lg"
      >
        <div className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Employer document access ({activeAccess.length})
            </p>
            {activeAccess.length === 0 ? (
              <p className="mt-2 text-xs text-stone-500">No company currently has access.</p>
            ) : (
              <ul className="mt-2 divide-y divide-[#eceae2] border-y border-[#e2e0d8]">
                {activeAccess.map((req) => (
                  <li key={req.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div>
                      <p className="font-medium text-[#161816]">{getCompanyName(req.companyId)}</p>
                      <p className="text-stone-500">
                        {req.expiresAt ? `Ends ${formatDate(req.expiresAt)}` : 'Until revoked'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => actions.revokeCompanyAccess(req.id)}
                      className="font-medium text-red-700 hover:underline underline-offset-4"
                    >
                      Cancel access
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* DPDP Consent Ledger */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              DPDP Act 2023 consent record ({consents.length})
            </p>
            <ul className="mt-2 divide-y divide-[#eceae2] border-y border-[#e2e0d8]">
              {consents.map((c) => {
                const latestForType = consents.find((item) => item.consentType === c.consentType)
                const isLatest = latestForType?.id === c.id
                return (
                  <li key={c.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                    <div>
                      <p className="font-medium text-[#161816]">{c.consentLabel}</p>
                      <p className="text-stone-500">
                        Policy {c.policyVersion} · {c.status === 'granted' ? `Granted ${formatDate(c.acceptedAt)}` : `Withdrawn ${formatDate(c.withdrawnAt)}`}
                      </p>
                    </div>
                    {isLatest && c.status === 'granted' ? (
                      <button
                        type="button"
                        onClick={() => actions.withdrawConsent(c.id)}
                        className="shrink-0 font-medium text-red-700 hover:underline underline-offset-4"
                      >
                        Withdraw
                      </button>
                    ) : isLatest && c.status === 'withdrawn' ? (
                      <button
                        type="button"
                        onClick={() => actions.regrantConsent(c.consentType)}
                        className="shrink-0 font-medium text-[#2d3a2e] hover:underline underline-offset-4"
                      >
                        Give consent again
                      </button>
                    ) : (
                      <span className="shrink-0 text-stone-400">History</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>

          {/* DPDP Sec. 14 Nominee */}
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              await actions.updateProfile({
                nomineeName: nomineeForm.nomineeName.trim(),
                nomineeContact: nomineeForm.nomineeContact.trim(),
              })
            }}
            className="space-y-2 border-t border-[#e2e0d8] pt-4"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Nominee (DPDP Act Section 14)
            </p>
            <p className="text-[11px] text-stone-500">
              Contact details stored on file (no automated nominee login or self-service portal action).
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={nomineeForm.nomineeName}
                onChange={(e) => setNomineeForm((n) => ({ ...n, nomineeName: e.target.value }))}
                placeholder="Nominee full name"
                className={`${inputCls} sm:col-span-5`}
              />
              <input
                type="text"
                value={nomineeForm.nomineeContact}
                onChange={(e) => setNomineeForm((n) => ({ ...n, nomineeContact: e.target.value }))}
                placeholder="Mobile or email"
                className={`${inputCls} sm:col-span-5`}
              />
              <button type="submit" className={`${btnSecondary} sm:col-span-2`}>
                Save
              </button>
            </div>
          </form>

          <div className="flex items-center justify-between border-y border-[#e2e0d8] py-3">
            <div>
              <p className="text-xs font-medium text-[#161816]">Language</p>
              <p className="text-[11px] text-stone-500">English or Hindi</p>
            </div>
            <select
              value={language}
              onChange={(e) => actions.setLanguage(e.target.value)}
              className="rounded-md border border-[#d8d5cc] bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
            </select>
          </div>

          {/* Change Password */}
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setPwError('')
              if (pwForm.newPassword !== pwForm.confirmPassword) {
                setPwError('New password and confirmation do not match')
                return
              }
              try {
                await actions.changePassword({
                  currentPassword: pwForm.currentPassword,
                  newPassword: pwForm.newPassword,
                })
                setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
              } catch (err) {
                setPwError(err.message || 'Could not update password')
              }
            }}
            className="space-y-2 border-t border-[#e2e0d8] pt-4"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Change password
            </p>
            {pwError && (
              <p className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
                {pwError}
              </p>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                required
                type="password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                placeholder="Current password"
                className={inputCls}
              />
              <input
                required
                type="password"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                placeholder="New strong password"
                className={inputCls}
              />
              <input
                required
                type="password"
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                placeholder="Confirm new password"
                className={inputCls}
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" className={btnSecondary}>
                Update password
              </button>
            </div>
          </form>

          {/* Security & Access Audit Log */}
          <div className="border-t border-[#e2e0d8] pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Security audit log — logins & document views ({auditLog.length})
            </p>
            {auditLog.length === 0 ? (
              <p className="mt-2 text-xs text-stone-500">No login or document view events logged yet.</p>
            ) : (
              <ul className="mt-2 max-h-44 divide-y divide-[#eceae2] overflow-y-auto border-y border-[#e2e0d8]">
                {auditLog.slice(0, 15).map((ev) => (
                  <li key={ev.id} className="flex items-start justify-between gap-3 py-2 text-[11px]">
                    <div>
                      <p className="font-medium text-[#161816]">
                        {ev.details || ev.eventType}
                      </p>
                      <p className="text-stone-500">
                        {ev.actorLabel || ev.actorRole} · IP {ev.ipAddress || 'local'}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-stone-400">
                      {formatDate(ev.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
            <a href="#/legal/privacy" className="underline underline-offset-4 hover:text-[#161816]">
              DPDP Privacy Notice
            </a>
            <a href="#/legal/grievance" className="underline underline-offset-4 hover:text-[#161816]">
              Contact Grievance Officer
            </a>
          </div>

          <div className="flex flex-col gap-2">
            <button type="button" onClick={downloadMyData} className={btnSecondary}>
              Download my data (JSON)
            </button>
            <button
              type="button"
              onClick={async () => {
                if (window.confirm('Delete your account? Your profile, documents, uploaded photos/files, jobs, and active sessions are removed immediately. Minimum registration metadata, consent records, and logs are kept access-restricted for 400 days.')) {
                  await actions.deleteAccount()
                  setSettingsOpen(false)
                }
              }}
              className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 transition hover:bg-red-50"
            >
              Delete my account
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
