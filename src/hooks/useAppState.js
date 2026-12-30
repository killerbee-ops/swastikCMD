import { useState, useEffect, useCallback } from 'react'
import { compressImageForUpload, generateId } from '../utils/helpers'

async function apiFetch(url, options = {}) {
  const isFormData = options.body instanceof FormData
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  })

  const contentType = res.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await res.json() : null
  if (!res.ok) {
    if (res.status === 413) {
      throw new Error('File is too large for upload (max 4 MB). Please pick a smaller image or PDF.')
    }
    throw new Error(data?.error || `Request failed (${res.status})`)
  }
  return data
}

const EMPTY_STATE = {
  loading: true,
  authenticated: false,
  otpEnabled: false,
  user: null,
  language: 'English',
  consentActive: true,
  activeCompanyId: '',
  profile: null,
  documents: [],
  habits: [],
  abilities: [],
  companies: [],
  candidates: [],
  shortlists: {},
  requests: [],
  applications: [],
  activityLog: [],
  auditLog: [],
  consents: [],
  grievances: [],
  policyVersion: '2026.1-IN',
  agniveerDocs: [],
  companyDocs: [],
  reports: [],
}

export function useAppState() {
  const [state, setState] = useState(EMPTY_STATE)
  const [toasts, setToasts] = useState([])

  const notify = useCallback((message, tone = 'success') => {
    const id = generateId('toast')
    setToasts((prev) => [...prev, { id, message, tone }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3600)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const applyServerPayload = useCallback((payload) => {
    if (!payload) return
    if (payload.authenticated === false) {
      setState({
        ...EMPTY_STATE,
        loading: false,
        authenticated: false,
        otpEnabled: Boolean(payload.otpEnabled ?? payload.catalog?.otpEnabled),
        companies: payload.catalog?.companies || [],
      })
      return
    }
    setState((prev) => ({
      ...prev,
      ...payload,
      loading: false,
      authenticated: true,
    }))
  }, [])

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiFetch('/api/auth/me', { method: 'GET' })
      applyServerPayload(data)
    } catch {
      setState((prev) => ({ ...prev, loading: false }))
    }
  }, [applyServerPayload])

  useEffect(() => {
    refreshSession()
  }, [refreshSession])

  const runAction = useCallback(
    async (fn, successMsg = null, tone = 'success') => {
      try {
        const data = await fn()
        applyServerPayload(data)
        if (successMsg) notify(successMsg, tone)
        return data
      } catch (err) {
        notify(err.message || 'Action failed', 'warning')
        throw err
      }
    },
    [applyServerPayload, notify],
  )

  // Auth
  const login = useCallback(
    async ({ identifier, password, portal }) => {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, portal }),
      })
      applyServerPayload(data)
      notify('Signed in')
      return data
    },
    [applyServerPayload, notify],
  )

  const requestOtp = useCallback(async ({ identifier, portal }) => {
    return apiFetch('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ identifier, portal }),
    })
  }, [])

  const verifyOtp = useCallback(
    async ({ identifier, otp, portal }) => {
      const data = await apiFetch('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ identifier, otp, portal }),
      })
      applyServerPayload(data)
      notify('Signed in via OTP')
      return data
    },
    [applyServerPayload, notify],
  )

  const registerAgniveer = useCallback(
    async (form) => {
      const { photoFile, ...payload } = form || {}
      let data = await apiFetch('/api/auth/register/agniveer', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      if (photoFile instanceof File) {
        const prepared = await compressImageForUpload(photoFile)
        const fd = new FormData()
        fd.append('photo', prepared)
        data = await apiFetch('/api/agniveer/photo', { method: 'POST', body: fd })
      }
      applyServerPayload(data)
      notify('Account created')
      return data
    },
    [applyServerPayload, notify],
  )

  const registerCompany = useCallback(
    async (form) => {
      const { logoFile, officePhotoFiles, complianceDocFiles, ...payload } = form || {}
      let data = await apiFetch('/api/auth/register/company', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      if (logoFile instanceof File) {
        const preparedLogo = await compressImageForUpload(logoFile)
        const fd = new FormData()
        fd.append('logo', preparedLogo)
        data = await apiFetch('/api/company/logo', { method: 'POST', body: fd })
      }
      if (Array.isArray(officePhotoFiles) && officePhotoFiles.length > 0) {
        const fd = new FormData()
        for (const f of officePhotoFiles.slice(0, 8)) {
          if (f instanceof File) {
            fd.append('images', await compressImageForUpload(f))
          }
        }
        data = await apiFetch('/api/company/office-images', { method: 'POST', body: fd })
      }
      if (complianceDocFiles && typeof complianceDocFiles === 'object') {
        for (const [docKey, file] of Object.entries(complianceDocFiles)) {
          if (!(file instanceof File)) continue
          const preparedDoc = await compressImageForUpload(file, {
            maxDim: 1800,
            maxBytes: 2 * 1024 * 1024,
          })
          const fd = new FormData()
          fd.append('docKey', docKey)
          fd.append('file', preparedDoc)
          data = await apiFetch('/api/company/compliance-docs', { method: 'POST', body: fd })
        }
      }
      applyServerPayload(data)
      notify('Company registered and submitted for verification')
      return data
    },
    [applyServerPayload, notify],
  )

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' })
    await refreshSession()
    notify('Signed out', 'info')
  }, [refreshSession, notify])

  const changePassword = useCallback(
    ({ currentPassword, newPassword }) =>
      runAction(
        () =>
          apiFetch('/api/auth/change-password', {
            method: 'POST',
            body: JSON.stringify({ currentPassword, newPassword }),
          }),
        'Password updated',
      ),
    [runAction],
  )

  // Agniveer profile, habits, abilities, documents
  const updateProfile = useCallback(
    (patch) =>
      runAction(
        () =>
          apiFetch('/api/agniveer/profile', {
            method: 'PUT',
            body: JSON.stringify(patch),
          }),
        'Profile details saved',
      ),
    [runAction],
  )

  const addDocument = useCallback(
    async (doc) => {
      const formData = new FormData()
      formData.append('title', doc.title || '')
      formData.append('type', doc.type || 'Certificate')
      formData.append('category', doc.category || 'From Service')
      formData.append('issuer', doc.issuer || '')
      formData.append('idNumber', doc.idNumber || '')
      formData.append('issuedAt', doc.issuedAt || '')
      formData.append('expiresAt', doc.expiresAt || '')
      formData.append('notes', doc.notes || '')
      if (doc.checklistKey) formData.append('checklistKey', doc.checklistKey)
      if (doc.fileName) formData.append('fileName', doc.fileName)
      formData.append('opsecConfirmed', String(Boolean(doc.opsecConfirmed)))
      formData.append('maskedConfirmed', String(Boolean(doc.maskedConfirmed)))
      if (doc.file instanceof File) {
        const prepared = await compressImageForUpload(doc.file, { maxDim: 1800, maxBytes: 2 * 1024 * 1024 })
        formData.append('file', prepared)
      }

      return runAction(
        () =>
          apiFetch('/api/agniveer/documents', {
            method: 'POST',
            body: formData,
          }),
        'Document uploaded for verification',
      )
    },
    [runAction],
  )

  const deleteDocument = useCallback(
    (docId) =>
      runAction(
        () => apiFetch(`/api/agniveer/documents/${docId}`, { method: 'DELETE' }),
        'Document deleted',
        'info',
      ),
    [runAction],
  )

  const addHabit = useCallback(
    (habit) =>
      runAction(
        () =>
          apiFetch('/api/agniveer/habits', {
            method: 'POST',
            body: JSON.stringify(habit),
          }),
        'Habit added',
      ),
    [runAction],
  )

  const updateHabit = useCallback(
    (id, patch) =>
      runAction(
        () =>
          apiFetch(`/api/agniveer/habits/${id}`, {
            method: 'PUT',
            body: JSON.stringify(patch),
          }),
        'Habit updated',
      ),
    [runAction],
  )

  const toggleHabitVisibility = useCallback(
    (id) =>
      runAction(() =>
        apiFetch(`/api/agniveer/habits/${id}/visibility`, { method: 'PATCH' }),
      ),
    [runAction],
  )

  const deleteHabit = useCallback(
    (id) =>
      runAction(
        () => apiFetch(`/api/agniveer/habits/${id}`, { method: 'DELETE' }),
        'Habit removed',
        'info',
      ),
    [runAction],
  )

  const addAbility = useCallback(
    (ability) =>
      runAction(
        () =>
          apiFetch('/api/agniveer/abilities', {
            method: 'POST',
            body: JSON.stringify(ability),
          }),
        'Ability added',
      ),
    [runAction],
  )

  const updateAbility = useCallback(
    (id, patch) =>
      runAction(
        () =>
          apiFetch(`/api/agniveer/abilities/${id}`, {
            method: 'PUT',
            body: JSON.stringify(patch),
          }),
        'Ability updated',
      ),
    [runAction],
  )

  const toggleAbilityVisibility = useCallback(
    (id) =>
      runAction(() =>
        apiFetch(`/api/agniveer/abilities/${id}/visibility`, { method: 'PATCH' }),
      ),
    [runAction],
  )

  const deleteAbility = useCallback(
    (id) =>
      runAction(
        () => apiFetch(`/api/agniveer/abilities/${id}`, { method: 'DELETE' }),
        'Ability removed',
        'info',
      ),
    [runAction],
  )

  // Consent & Applications
  const approveRequest = useCallback(
    (requestId, selectedDocIds, duration) =>
      runAction(
        () =>
          apiFetch(`/api/requests/${requestId}/approve`, {
            method: 'POST',
            body: JSON.stringify({ selectedDocIds, duration }),
          }),
        'Access approved',
      ),
    [runAction],
  )

  const declineRequest = useCallback(
    (requestId) =>
      runAction(
        () => apiFetch(`/api/requests/${requestId}/decline`, { method: 'POST' }),
        'Request declined',
        'info',
      ),
    [runAction],
  )

  const revokeCompanyAccess = useCallback(
    (requestId, docId = null) =>
      runAction(
        () =>
          apiFetch(`/api/requests/${requestId}/revoke`, {
            method: 'POST',
            body: JSON.stringify({ docId }),
          }),
        'Access revoked',
        'info',
      ),
    [runAction],
  )

  const shareWithCompany = useCallback(
    (companyId, documentIds, duration, purpose) =>
      runAction(
        () =>
          apiFetch('/api/share', {
            method: 'POST',
            body: JSON.stringify({ companyId, documentIds, duration, purpose }),
          }),
        'Credentials shared with company',
      ),
    [runAction],
  )

  const createCompanyRequest = useCallback(
    ({ personId, documentIds, checklistKeys, purpose, duration }) =>
      runAction(
        () =>
          apiFetch('/api/requests', {
            method: 'POST',
            body: JSON.stringify({ personId, documentIds, checklistKeys, purpose, duration }),
          }),
        'Verification request sent',
      ),
    [runAction],
  )

  const cancelRequest = useCallback(
    (requestId) =>
      runAction(
        () => apiFetch(`/api/requests/${requestId}/cancel`, { method: 'POST' }),
        'Request cancelled',
        'info',
      ),
    [runAction],
  )

  const toggleShortlist = useCallback(
    (_companyId, personId) =>
      runAction(() => apiFetch(`/api/company/shortlist/${personId}`, { method: 'POST' })),
    [runAction],
  )

  const updateCompanyProfile = useCallback(
    (_companyId, patch) =>
      runAction(
        () =>
          apiFetch('/api/company/profile', {
            method: 'PUT',
            body: JSON.stringify(patch),
          }),
        'Company profile updated',
      ),
    [runAction],
  )

  const addCompanyRole = useCallback(
    (_companyId, role) =>
      runAction(
        () =>
          apiFetch('/api/company/jobs', {
            method: 'POST',
            body: JSON.stringify(role),
          }),
        'Job post published',
      ),
    [runAction],
  )

  const deleteCompanyRole = useCallback(
    (_companyId, roleId) =>
      runAction(
        () => apiFetch(`/api/company/jobs/${roleId}`, { method: 'DELETE' }),
        'Job post removed',
        'info',
      ),
    [runAction],
  )

  const uploadCompanyDoc = useCallback(
    async (_companyId, docKey, file = null) => {
      const formData = new FormData()
      formData.append('docKey', docKey)
      if (file instanceof File) {
        const prepared = await compressImageForUpload(file, { maxDim: 1800, maxBytes: 2 * 1024 * 1024 })
        formData.append('file', prepared)
      }
      return runAction(
        () =>
          apiFetch('/api/company/compliance-docs', {
            method: 'POST',
            body: formData,
          }),
        'Compliance document uploaded for verification',
      )
    },
    [runAction],
  )

  const applyToJob = useCallback(
    (_company, role) =>
      runAction(
        () => apiFetch(`/api/jobs/${role.id}/apply`, { method: 'POST' }),
        'Application submitted',
      ),
    [runAction],
  )

  const updateApplicationStage = useCallback(
    (applicationId, status, confirmSide = null) =>
      runAction(
        () =>
          apiFetch(`/api/applications/${applicationId}/stage`, {
            method: 'PATCH',
            body: JSON.stringify({ status, confirmSide }),
          }),
        `Status updated to ${status}`,
      ),
    [runAction],
  )

  const reportJobPost = useCallback(
    ({ role, reason, details }) =>
      runAction(
        () =>
          apiFetch(`/api/jobs/${role.id}/report`, {
            method: 'POST',
            body: JSON.stringify({ reason, details }),
          }),
        'Report sent for review',
        'info',
      ),
    [runAction],
  )

  // Admin verification actions
  const verifyAgniveerDoc = useCallback(
    (docId, decision, reason = '') =>
      runAction(
        () =>
          apiFetch(`/api/admin/documents/${docId}/verify`, {
            method: 'POST',
            body: JSON.stringify({ decision, reason }),
          }),
        `Document ${decision.toLowerCase()}`,
        decision === 'Verified' ? 'success' : 'info',
      ),
    [runAction],
  )

  const verifyCompanyDoc = useCallback(
    (docId, decision, reason = '') =>
      runAction(
        () =>
          apiFetch(`/api/admin/company-docs/${docId}/verify`, {
            method: 'POST',
            body: JSON.stringify({ decision, reason }),
          }),
        `Compliance record ${decision.toLowerCase()}`,
        decision === 'Verified' ? 'success' : 'info',
      ),
    [runAction],
  )

  const resolveReport = useCallback(
    (reportId, decision) =>
      runAction(
        () =>
          apiFetch(`/api/admin/reports/${reportId}/resolve`, {
            method: 'POST',
            body: JSON.stringify({ decision }),
          }),
        `Report marked ${decision.toLowerCase()}`,
        'info',
      ),
    [runAction],
  )

  const uploadAgniveerPhoto = useCallback(
    async (file) => {
      const prepared = await compressImageForUpload(file)
      const fd = new FormData()
      fd.append('photo', prepared)
      return runAction(
        () => apiFetch('/api/agniveer/photo', { method: 'POST', body: fd }),
        'Profile photo updated',
      )
    },
    [runAction],
  )

  const deleteAgniveerPhoto = useCallback(
    () =>
      runAction(
        () => apiFetch('/api/agniveer/photo', { method: 'DELETE' }),
        'Profile photo removed',
        'info',
      ),
    [runAction],
  )

  const uploadCompanyLogo = useCallback(
    async (file) => {
      const prepared = await compressImageForUpload(file)
      const fd = new FormData()
      fd.append('logo', prepared)
      return runAction(
        () => apiFetch('/api/company/logo', { method: 'POST', body: fd }),
        'Company logo updated',
      )
    },
    [runAction],
  )

  const deleteCompanyLogo = useCallback(
    () =>
      runAction(
        () => apiFetch('/api/company/logo', { method: 'DELETE' }),
        'Company logo removed',
        'info',
      ),
    [runAction],
  )

  const uploadCompanyOfficeImages = useCallback(
    async (files, caption = '') => {
      const fd = new FormData()
      if (caption) fd.append('caption', caption)
      for (const f of Array.from(files || []).slice(0, 8)) {
        if (f instanceof File) {
          fd.append('images', await compressImageForUpload(f, { maxDim: 1400, maxBytes: 700 * 1024 }))
        }
      }
      return runAction(
        () => apiFetch('/api/company/office-images', { method: 'POST', body: fd }),
        'Office / site images uploaded',
      )
    },
    [runAction],
  )

  const deleteCompanyOfficeImage = useCallback(
    (imageId) =>
      runAction(
        () => apiFetch(`/api/company/office-images/${imageId}`, { method: 'DELETE' }),
        'Office image removed',
        'info',
      ),
    [runAction],
  )

  const setLanguage = useCallback(
    (language) =>
      runAction(
        () =>
          apiFetch('/api/agniveer/settings/language', {
            method: 'PUT',
            body: JSON.stringify({ language }),
          }),
        `Language updated to ${language}`,
        'info',
      ),
    [runAction],
  )

  const deleteAccount = useCallback(async () => {
    await apiFetch('/api/agniveer/account', { method: 'DELETE' })
    await refreshSession()
    notify('Account deleted', 'info')
  }, [refreshSession, notify])

  const deleteCompanyAccount = useCallback(async () => {
    await apiFetch('/api/company/account', { method: 'DELETE' })
    await refreshSession()
    notify('Company account deleted', 'info')
  }, [refreshSession, notify])

  const withdrawConsent = useCallback(
    (consentId) =>
      runAction(
        () => apiFetch(`/api/agniveer/consents/${consentId}/withdraw`, { method: 'POST' }),
        'Consent withdrawn and access revoked',
        'info',
      ),
    [runAction],
  )

  const regrantConsent = useCallback(
    (consentType) =>
      runAction(
        () =>
          apiFetch('/api/consents/regrant', {
            method: 'POST',
            body: JSON.stringify({ consentType }),
          }),
        'Consent granted',
      ),
    [runAction],
  )

  const submitGrievance = useCallback(
    async (payload) => {
      const data = await apiFetch('/api/grievances', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      if (data.authenticated) applyServerPayload(data)
      notify(`Grievance submitted (Ref: ${data.grievanceId})`)
      return data
    },
    [applyServerPayload, notify],
  )

  const resolveGrievance = useCallback(
    (id, status, resolutionNote = '') =>
      runAction(
        () =>
          apiFetch(`/api/admin/grievances/${id}/resolve`, {
            method: 'POST',
            body: JSON.stringify({ status, resolutionNote }),
          }),
        `Grievance marked ${status.toLowerCase()}`,
        'info',
      ),
    [runAction],
  )

  return {
    state,
    toasts,
    dismissToast,
    notify,
    refreshSession,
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
  }
}
