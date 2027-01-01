export function maskIdentifier(value = '') {
  const cleaned = String(value).replace(/\s+/g, '').trim()
  if (!cleaned) return '••••'
  if (cleaned.length <= 4) return '••••'
  return `•••• ${cleaned.slice(-4)}`
}

export function formatDate(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatRelativeTime(iso) {
  if (!iso) return ''
  const now = Date.now()
  const then = new Date(iso).getTime()
  const diffSec = Math.round((now - then) / 1000)
  if (diffSec < 60) return 'just now'
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.round(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.round(diffHr / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  return formatDate(iso)
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

export function getDaysUntil(iso) {
  if (!iso) return null
  const ms = new Date(iso).getTime() - Date.now()
  return Math.ceil(ms / (1000 * 60 * 60 * 24))
}

export function computeExpiryDate(duration) {
  const d = new Date()
  if (duration === '7 days') {
    d.setDate(d.getDate() + 7)
    return d.toISOString().slice(0, 10)
  }
  if (duration === '30 days') {
    d.setDate(d.getDate() + 30)
    return d.toISOString().slice(0, 10)
  }
  if (duration === '90 days') {
    d.setDate(d.getDate() + 90)
    return d.toISOString().slice(0, 10)
  }
  if (duration === '1 year') {
    d.setFullYear(d.getFullYear() + 1)
    return d.toISOString().slice(0, 10)
  }
  return null
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('')
}

export function normalizeIndianMobile(value = '') {
  const digits = String(value).replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1)
  return digits
}

export function isValidIndianMobile(value = '') {
  const norm = normalizeIndianMobile(value)
  return /^[6-9]\d{9}$/.test(norm)
}

export function isValidEmail(value = '') {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim())
}

export function isValidIdentifier(value = '') {
  const v = String(value).trim()
  return isValidIndianMobile(v) || isValidEmail(v)
}

export function isValidDob(value = '') {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value).trim())
  if (!m) return false
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const d = new Date(year, month - 1, day)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return false
  }
  const age = new Date().getFullYear() - year
  return age >= 17 && age <= 55
}

export function isValidGstin(value = '') {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(
    String(value).trim().toUpperCase(),
  )
}

const JUNK_NAMES = new Set([
  'asdf',
  'qwerty',
  'zxcv',
  'test',
  'demo',
  'user',
  'admin',
  'name',
  'none',
  'null',
  'fake',
  'abc',
  'xyz',
  'unknown',
  'no name',
  'test user',
  'test name',
  'demo user',
  'john doe',
  'jane doe',
])

export function validatePersonName(value = '') {
  const clean = String(value).trim().replace(/\s+/g, ' ')
  if (!clean) return 'Enter your full name as printed on your discharge certificate'
  if (/\d/.test(clean) || !/^[A-Za-z]+(?:[\s.'-]+[A-Za-z]+)*\.?$/.test(clean)) {
    return 'Full name can contain only letters, spaces, dots, hyphens, or apostrophes (no numbers or symbols)'
  }
  const lettersOnly = clean.replace(/[^A-Za-z]/g, '')
  if (lettersOnly.length < 4) {
    return 'Enter your full name (at least 4 letters)'
  }
  if (/(.)\1{2,}/i.test(lettersOnly)) {
    return 'Enter a real full name without repeated identical characters'
  }
  const words = clean.split(/\s+/).filter(Boolean)
  if (words.length < 2) {
    return 'Enter both your first and last name (as on your discharge certificate)'
  }
  const maxWordLetters = Math.max(...words.map((w) => w.replace(/[^A-Za-z]/g, '').length))
  if (maxWordLetters < 2) {
    return 'Enter your full name with a valid surname or first name'
  }
  const lower = clean.toLowerCase()
  const lowerWords = words.map((w) => w.replace(/[^A-Za-z]/g, '').toLowerCase())
  if (
    JUNK_NAMES.has(lower) ||
    lowerWords.every((w) => JUNK_NAMES.has(w)) ||
    (words.length >= 2 && lowerWords.every((w) => w === lowerWords[0]))
  ) {
    return 'Please enter your genuine full name'
  }
  return ''
}

export function validateCompanyName(value = '') {
  const clean = String(value).trim().replace(/\s+/g, ' ')
  if (clean.length < 3 || !/^[A-Za-z0-9][A-Za-z0-9\s&.,'()/-]{2,99}$/.test(clean)) {
    return 'Enter a valid registered company name (at least 3 characters)'
  }
  const lettersOnly = clean.replace(/[^A-Za-z]/g, '')
  if (lettersOnly.length < 3 || /(.)\1{2,}/i.test(lettersOnly)) {
    return 'Enter a real registered company name'
  }
  if (JUNK_NAMES.has(clean.toLowerCase())) {
    return 'Please enter your genuine company name'
  }
  return ''
}

export function validateContactRole(value = '') {
  const clean = String(value).trim().replace(/\s+/g, ' ')
  if (/\d/.test(clean) || !/^[A-Za-z][A-Za-z\s.,'()/-]{2,79}$/.test(clean)) {
    return 'Enter your name and designation using letters only (e.g., Ritu Verma, HR Manager)'
  }
  const lettersOnly = clean.replace(/[^A-Za-z]/g, '')
  if (lettersOnly.length < 4 || /(.)\1{2,}/i.test(lettersOnly) || clean.split(/\s+/).length < 2) {
    return 'Enter both your full name and designation (e.g., Ritu Verma, HR Manager)'
  }
  return ''
}

export function validateStrongPassword(password = '', contextValues = []) {
  const pw = String(password || '')
  if (pw.length < 8) return 'Password must be at least 8 characters long'
  if (pw.length > 128) return 'Password must be 128 characters or fewer'
  if (/\s/.test(pw)) return 'Password cannot contain spaces'
  if (!/[A-Z]/.test(pw)) return 'Include at least 1 uppercase letter (A–Z) in your password'
  if (!/[a-z]/.test(pw)) return 'Include at least 1 lowercase letter (a–z) in your password'
  if (!/\d/.test(pw)) return 'Include at least 1 number (0–9) in your password'
  if (!/[^A-Za-z0-9\s]/.test(pw)) {
    return 'Include at least 1 special character (e.g., @, #, $, %, !, &) in your password'
  }
  if (/(.)\1{3,}/.test(pw)) {
    return 'Password is too weak (avoid repeating the same character 4+ times)'
  }
  const lower = pw.toLowerCase()
  const weakSeqs = ['123456', '654321', 'qwerty', 'abcdef', 'password', 'pass@123']
  if (weakSeqs.some((seq) => lower === seq || (lower.includes(seq) && pw.length <= 10))) {
    return 'Password is too common or easy to guess — choose a stronger passphrase'
  }
  for (const ctx of contextValues) {
    const clean = String(ctx || '').trim().toLowerCase()
    if (clean.length >= 4 && lower.includes(clean)) {
      return 'Password should not contain your name, mobile number, or email'
    }
  }
  return ''
}

export const SERVICE_WINGS = ['Indian Army', 'Indian Navy', 'Indian Air Force']
export const TENURE_OPTIONS = ['Under 5 years', '4 years', '6 years', '7–14 years', '15–20 years', '20+ years']
export const MEDICAL_CATEGORIES = ['SHAPE-1', 'SHAPE-2', 'Fit (Civilian)']

export const DOCUMENT_CATEGORIES = [
  'From Service',
  'Identity & Education',
  'For Security Jobs',
  'Clearance & Other Certificates',
]

export const STANDARD_DOC_CHECKLIST = [
  { key: 'discharge', title: 'Discharge book / certificate', subtitle: 'Service records office', category: 'From Service', type: 'Service Record', required: true },
  { key: 'skill', title: 'Trade / skill certificate', subtitle: 'Skills & trade proficiency from service', category: 'From Service', type: 'Skill Proficiency', required: true },
  { key: 'class12_eq', title: 'Class 12 equivalence', subtitle: 'If issued to you', category: 'From Service', type: 'Education Equivalence', required: false },
  { key: 'gov_id', title: 'Government ID (Aadhaar / PAN)', subtitle: 'Number hidden by default', category: 'Identity & Education', type: 'National ID', required: true },
  { key: 'marksheet', title: 'Class 10 or 12 marksheet', subtitle: 'Education', category: 'Identity & Education', type: 'Education', required: true },
  { key: 'police_ver', title: 'Police verification', subtitle: 'Character check', category: 'For Security Jobs', type: 'Verification', required: false },
  { key: 'medical_fit', title: 'Medical fitness', subtitle: 'Recent certificate', category: 'For Security Jobs', type: 'Medical Record', required: false },
  { key: 'psara_train', title: 'Security training (PSARA)', subtitle: 'PSARA course, if required', category: 'For Security Jobs', type: 'Training', required: false },
  { key: 'driving_lic', title: 'Driving licence', subtitle: 'For driver roles', category: 'For Security Jobs', type: 'License', required: false },
  { key: 'arms_lic', title: 'Arms licence', subtitle: 'For armed guard roles', category: 'For Security Jobs', type: 'License', required: false },
  { key: 'pcc', title: 'Police clearance certificate', subtitle: 'Government issued', category: 'Clearance & Other Certificates', type: 'Clearance', required: false },
  { key: 'other_cert', title: 'Other certificates', subtitle: 'NCC, sports, courses', category: 'Clearance & Other Certificates', type: 'Certificate', required: false },
]

export const COMPANY_DOC_CHECKLIST = [
  { key: 'reg_cert', title: 'Registration certificate', required: true },
  { key: 'gst_cert', title: 'GST certificate', required: true },
  { key: 'pan_company', title: 'PAN of company', required: true },
  { key: 'psara_lic', title: 'PSARA licence', requiredIfSecurity: true },
  { key: 'epf_reg', title: 'EPF registration', required: false },
  { key: 'esic_reg', title: 'ESIC registration', required: false },
]

export function isCompanyDocRequired(docKey, company = {}) {
  if (['reg_cert', 'gst_cert', 'pan_company'].includes(docKey)) return true
  if (docKey === 'psara_lic') {
    const psaraNum = String(company?.psaraNumber || company?.psara_number || '').trim()
    const hasPsaraNum = Boolean(psaraNum) && !/^n\/?a$/i.test(psaraNum)
    const isSec = /security|guard/i.test(String(company?.industry || ''))
    return hasPsaraNum || isSec
  }
  return false
}

export const SHIFT_OPTIONS = ['Day', 'Night', 'Rotating']
export const DUTY_HOUR_OPTIONS = ['8 hours', '12 hours']
export const WEEKLY_OFF_OPTIONS = ['1 a week', '2 a week', 'Rotating']
export const FACILITY_OPTIONS = ['Accommodation', 'Food', 'Transport', 'Uniform', 'PF', 'ESIC', 'Insurance']
export const JOB_TYPE_OPTIONS = ['Permanent', 'Contract', 'Part time']
export const ARMED_ROLE_OPTIONS = ['Unarmed', 'Armed, licence needed']
export const CITY_OPTIONS = ['Chandigarh', 'Delhi', 'Jaipur', 'Gurugram', 'Mumbai', 'Pune', 'Bengaluru', 'Hyderabad', 'Noida', 'Mohali', 'Indore', 'Lucknow', 'Kochi']
export const REPORT_REASONS = [
  'Asked me for money',
  'Fake job or company',
  'Wrong salary or location',
  'Misbehaviour',
]
export const HIRING_STAGES = ['Applied', 'Request sent', 'Documents shared', 'Interview', 'Offer accepted', 'Joined', 'Closed']

export const HABIT_CATEGORIES = ['Discipline', 'Fitness', 'Safety', 'Communication', 'Learning']
export const HABIT_FREQUENCIES = ['Daily', 'Weekly', 'Always']
export const ABILITY_CATEGORIES = ['Operations', 'Technical', 'Security', 'Leadership', 'Languages']
export const ABILITY_LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert']
export const ACCESS_DURATIONS = ['7 days', '30 days', '90 days', '1 year', 'Until revoked']

export const STATUS_DOT = {
  Verified: 'bg-emerald-700',
  Approved: 'bg-emerald-700',
  Joined: 'bg-emerald-700',
  'Offer accepted': 'bg-emerald-700',
  Interview: 'bg-blue-700',
  Pending: 'bg-amber-600',
  'In review': 'bg-amber-600',
  'Expiring Soon': 'bg-amber-700',
  Applied: 'bg-amber-600',
  'Request sent': 'bg-amber-600',
  'Documents shared': 'bg-emerald-700',
  Declined: 'bg-stone-400',
  Rejected: 'bg-red-700',
  Revoked: 'bg-red-700',
  Closed: 'bg-stone-400',
  Cancelled: 'bg-stone-400',
}

export async function compressImageForUpload(file, { maxDim = 1280, quality = 0.84, maxBytes = 800 * 1024 } = {}) {
  if (!(file instanceof File)) return file
  const mime = (file.type || '').toLowerCase()
  const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(file.name || '')
  if (isPdf) return file

  const supportedDirectly = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(mime)
  if (supportedDirectly && file.size > 0 && file.size <= maxBytes) {
    return file
  }

  try {
    const imgUrl = URL.createObjectURL(file)
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = imgUrl
    })
    URL.revokeObjectURL(imgUrl)

    let { width, height } = img
    if (!width || !height) return file
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height)
      width = Math.max(1, Math.round(width * ratio))
      height = Math.max(1, Math.round(height * ratio))
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(img, 0, 0, width, height)

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) return file
    const baseName = (file.name || 'image').replace(/\.[^.]+$/, '')
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' })
  } catch {
    return file
  }
}
