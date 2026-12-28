import { useState, useEffect, useCallback } from 'react'
import { createSeedState, STORAGE_KEY } from '../data/seed'
import { computeExpiryDate, generateId, maskIdentifier } from '../utils/helpers'

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSeedState()
    const parsed = JSON.parse(raw)
    if (!parsed || !parsed.profile || !Array.isArray(parsed.documents)) {
      return createSeedState()
    }
    const seed = createSeedState()
    return {
      ...seed,
      ...parsed,
      language: parsed.language || 'English',
      shortlists: parsed.shortlists && typeof parsed.shortlists === 'object' ? parsed.shortlists : seed.shortlists,
      applications: Array.isArray(parsed.applications) ? parsed.applications : seed.applications,
      reports: Array.isArray(parsed.reports) ? parsed.reports : seed.reports,
      adminQueue: Array.isArray(parsed.adminQueue) ? parsed.adminQueue : seed.adminQueue,
      companies: Array.isArray(parsed.companies) ? parsed.companies : seed.companies,
    }
  } catch {
    return createSeedState()
  }
}

export function useAppState() {
  const [state, setState] = useState(loadInitialState)
  const [toasts, setToasts] = useState([])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Ignore storage quota errors in demo mode
    }
  }, [state])

  const notify = useCallback((message, tone = 'success') => {
    const id = generateId('toast')
    setToasts((prev) => [...prev, { id, message, tone }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3400)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const appendActivity = (prev, actor, action, type) => ({
    ...prev,
    activityLog: [
      {
        id: generateId('act'),
        actor,
        action,
        type,
        timestamp: new Date().toISOString(),
      },
      ...prev.activityLog,
    ].slice(0, 60),
  })

  const setRole = useCallback((role) => {
    setState((prev) => ({ ...prev, role }))
  }, [])

  const setActiveCompanyId = useCallback((activeCompanyId) => {
    setState((prev) => ({ ...prev, activeCompanyId }))
  }, [])

  const updateProfile = useCallback(
    (patch) => {
      setState((prev) =>
        appendActivity(
          { ...prev, profile: { ...prev.profile, ...patch } },
          prev.profile.fullName,
          'Updated personal profile details',
          'profile',
        ),
      )
      notify('Profile details saved')
    },
    [notify],
  )

  // Documents
  const addDocument = useCallback(
    (doc) => {
      const newDoc = {
        id: generateId('doc'),
        checklistKey: doc.checklistKey || null,
        title: doc.title.trim(),
        type: doc.type.trim() || doc.category,
        category: doc.category,
        issuer: doc.issuer.trim(),
        maskedNumber: maskIdentifier(doc.idNumber),
        status: 'In review',
        issuedAt: doc.issuedAt || new Date().toISOString().slice(0, 10),
        expiresAt: doc.expiresAt || null,
        verifiedAt: null,
        fileName: doc.fileName || `${doc.title.toLowerCase().replace(/\s+/g, '_')}.pdf`,
        notes: doc.notes?.trim() || 'Uploaded for verification.',
      }
      setState((prev) =>
        appendActivity(
          { ...prev, documents: [newDoc, ...prev.documents] },
          prev.profile.fullName,
          `Added ${newDoc.category.toLowerCase()} document: ${newDoc.title}`,
          'upload',
        ),
      )
      notify(`"${newDoc.title}" added to your vault`)
    },
    [notify],
  )

  const deleteDocument = useCallback(
    (docId) => {
      setState((prev) => {
        const doc = prev.documents.find((d) => d.id === docId)
        if (!doc) return prev
        const nextRequests = prev.requests.map((r) => ({
          ...r,
          documentIds: r.documentIds.filter((id) => id !== docId),
        }))
        const nextAbilities = prev.abilities.map((a) =>
          a.linkedDocId === docId ? { ...a, linkedDocId: null } : a,
        )
        return appendActivity(
          {
            ...prev,
            documents: prev.documents.filter((d) => d.id !== docId),
            requests: nextRequests.filter((r) => r.documentIds.length > 0),
            abilities: nextAbilities,
          },
          prev.profile.fullName,
          `Removed document: ${doc.title}`,
          'revoke',
        )
      })
      notify('Document removed from vault', 'info')
    },
    [notify],
  )

  // Habits
  const addHabit = useCallback(
    (habit) => {
      const newHabit = {
        id: generateId('hab'),
        title: habit.title.trim(),
        category: habit.category,
        frequency: habit.frequency,
        consistency: habit.consistency?.trim() || 'Newly added',
        note: habit.note?.trim() || '',
        visible: habit.visible !== false,
      }
      setState((prev) =>
        appendActivity(
          { ...prev, habits: [newHabit, ...prev.habits] },
          prev.profile.fullName,
          `Added personal habit: ${newHabit.title}`,
          'profile',
        ),
      )
      notify('Habit added to your profile')
    },
    [notify],
  )

  const updateHabit = useCallback(
    (id, patch) => {
      setState((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)),
      }))
      notify('Habit updated')
    },
    [notify],
  )

  const toggleHabitVisibility = useCallback((id) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => (h.id === id ? { ...h, visible: !h.visible } : h)),
    }))
  }, [])

  const deleteHabit = useCallback(
    (id) => {
      setState((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== id),
      }))
      notify('Habit removed', 'info')
    },
    [notify],
  )

  // Abilities
  const addAbility = useCallback(
    (ability) => {
      const newAbility = {
        id: generateId('ab'),
        title: ability.title.trim(),
        category: ability.category,
        level: ability.level,
        note: ability.note?.trim() || '',
        linkedDocId: ability.linkedDocId || null,
        visible: ability.visible !== false,
      }
      setState((prev) =>
        appendActivity(
          { ...prev, abilities: [newAbility, ...prev.abilities] },
          prev.profile.fullName,
          `Added ability: ${newAbility.title} (${newAbility.level})`,
          'profile',
        ),
      )
      notify('Ability added to your profile')
    },
    [notify],
  )

  const updateAbility = useCallback(
    (id, patch) => {
      setState((prev) => ({
        ...prev,
        abilities: prev.abilities.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }))
      notify('Ability updated')
    },
    [notify],
  )

  const toggleAbilityVisibility = useCallback((id) => {
    setState((prev) => ({
      ...prev,
      abilities: prev.abilities.map((a) => (a.id === id ? { ...a, visible: !a.visible } : a)),
    }))
  }, [])

  const deleteAbility = useCallback(
    (id) => {
      setState((prev) => ({
        ...prev,
        abilities: prev.abilities.filter((a) => a.id !== id),
      }))
      notify('Ability removed', 'info')
    },
    [notify],
  )

  // Requests & Consent
  const approveRequest = useCallback(
    (requestId, selectedDocIds, duration) => {
      setState((prev) => {
        const req = prev.requests.find((r) => r.id === requestId)
        if (!req) return prev
        const company = prev.companies.find((c) => c.id === req.companyId)
        const docsToGrant = selectedDocIds?.length ? selectedDocIds : req.documentIds
        const nextRequests = prev.requests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                documentIds: docsToGrant,
                requestedDuration: duration || r.requestedDuration,
                status: 'Approved',
                respondedAt: new Date().toISOString(),
                expiresAt: computeExpiryDate(duration || r.requestedDuration),
              }
            : r,
        )
        return appendActivity(
          { ...prev, requests: nextRequests },
          prev.profile.fullName,
          `Approved ${company?.name || 'company'} access to ${docsToGrant.length} document${docsToGrant.length === 1 ? '' : 's'} (${duration || req.requestedDuration})`,
          'approve',
        )
      })
      notify('Access approved with your selected terms')
    },
    [notify],
  )

  const declineRequest = useCallback(
    (requestId) => {
      setState((prev) => {
        const req = prev.requests.find((r) => r.id === requestId)
        if (!req) return prev
        const company = prev.companies.find((c) => c.id === req.companyId)
        const nextRequests = prev.requests.map((r) =>
          r.id === requestId
            ? { ...r, status: 'Declined', respondedAt: new Date().toISOString() }
            : r,
        )
        return appendActivity(
          { ...prev, requests: nextRequests },
          prev.profile.fullName,
          `Declined document request from ${company?.name || 'company'}`,
          'revoke',
        )
      })
      notify('Request declined', 'info')
    },
    [notify],
  )

  const revokeCompanyAccess = useCallback(
    (requestId, docId = null) => {
      setState((prev) => {
        const req = prev.requests.find((r) => r.id === requestId)
        if (!req) return prev
        const company = prev.companies.find((c) => c.id === req.companyId)
        let actionText = `Revoked all access for ${company?.name || 'company'}`
        const nextRequests = prev.requests.map((r) => {
          if (r.id !== requestId) return r
          if (!docId || r.documentIds.length <= 1) {
            return { ...r, status: 'Revoked', respondedAt: new Date().toISOString() }
          }
          const doc = prev.documents.find((d) => d.id === docId)
          actionText = `Revoked ${company?.name || 'company'} access to ${doc?.title || 'a document'}`
          return { ...r, documentIds: r.documentIds.filter((id) => id !== docId) }
        })
        return appendActivity(
          { ...prev, requests: nextRequests },
          prev.profile.fullName,
          actionText,
          'revoke',
        )
      })
      notify('Access revoked immediately', 'info')
    },
    [notify],
  )

  const shareWithCompany = useCallback(
    (companyId, documentIds, duration, purpose) => {
      setState((prev) => {
        const company = prev.companies.find((c) => c.id === companyId)
        const newReq = {
          id: generateId('req'),
          companyId,
          personId: prev.profile.id,
          direction: 'user_to_company',
          documentIds,
          purpose: purpose?.trim() || 'Proactive profile & verified document share.',
          requestedDuration: duration,
          status: 'Approved',
          createdAt: new Date().toISOString(),
          respondedAt: new Date().toISOString(),
          expiresAt: computeExpiryDate(duration),
        }
        return appendActivity(
          { ...prev, requests: [newReq, ...prev.requests] },
          prev.profile.fullName,
          `Connected and shared ${documentIds.length} document${documentIds.length === 1 ? '' : 's'} with ${company?.name || 'company'}`,
          'approve',
        )
      })
      notify('Connected and shared with company')
    },
    [notify],
  )

  const createCompanyRequest = useCallback(
    ({ companyId, personId, documentIds, purpose, duration }) => {
      setState((prev) => {
        const company = prev.companies.find((c) => c.id === companyId)
        const personName =
          personId === prev.profile.id
            ? prev.profile.fullName
            : prev.otherCandidates.find((c) => c.id === personId)?.fullName || 'Candidate'
        const newReq = {
          id: generateId('req'),
          companyId,
          personId,
          direction: 'company_to_user',
          documentIds,
          purpose: purpose?.trim() || 'Verification request for registered opportunity.',
          requestedDuration: duration || '90 days',
          status: 'Pending',
          createdAt: new Date().toISOString(),
          respondedAt: null,
          expiresAt: null,
        }
        return appendActivity(
          { ...prev, requests: [newReq, ...prev.requests] },
          company?.name || 'Company',
          `Sent access request to ${personName} for ${documentIds.length} document${documentIds.length === 1 ? '' : 's'}`,
          'request',
        )
      })
      notify('Verification request sent')
    },
    [notify],
  )

  const cancelRequest = useCallback(
    (requestId) => {
      setState((prev) => {
        const req = prev.requests.find((r) => r.id === requestId)
        if (!req) return prev
        const company = prev.companies.find((c) => c.id === req.companyId)
        return appendActivity(
          {
            ...prev,
            requests: prev.requests.map((r) =>
              r.id === requestId ? { ...r, status: 'Cancelled', respondedAt: new Date().toISOString() } : r,
            ),
          },
          company?.name || 'Company',
          'Cancelled a pending verification request',
          'revoke',
        )
      })
      notify('Request cancelled', 'info')
    },
    [notify],
  )

  const toggleShortlist = useCallback(
    (companyId, personId) => {
      setState((prev) => {
        const current = prev.shortlists?.[companyId] || []
        const exists = current.includes(personId)
        const nextList = exists
          ? current.filter((id) => id !== personId)
          : [...current, personId]
        notify(exists ? 'Removed from shortlist' : 'Added to shortlist', exists ? 'info' : 'success')
        return {
          ...prev,
          shortlists: {
            ...(prev.shortlists || {}),
            [companyId]: nextList,
          },
        }
      })
    },
    [notify],
  )

  const updateCompanyProfile = useCallback(
    (companyId, patch) => {
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) => (c.id === companyId ? { ...c, ...patch } : c)),
      }))
      notify('Company profile updated')
    },
    [notify],
  )

  const addCompanyRole = useCallback(
    (companyId, role) => {
      const newRole = {
        id: generateId('role'),
        title: role.title.trim(),
        openings: Number(role.openings) || 1,
        location: role.location.trim(),
        siteAddress: role.siteAddress?.trim() || '',
        salaryFrom: role.salaryFrom || '',
        salaryTo: role.salaryTo || '',
        shifts: role.shifts?.length ? role.shifts : ['Day'],
        dutyHours: role.dutyHours || '8 hours',
        weeklyOff: role.weeklyOff || '1 a week',
        facilities: role.facilities || [],
        jobType: role.jobType || 'Permanent',
        armedRole: role.armedRole || 'Unarmed',
        fitnessReq: role.fitnessReq?.trim() || '',
        joiningDate: role.joiningDate || '',
        tenurePref: role.tenurePref?.trim() || '4 or 6 years',
      }
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) =>
          c.id === companyId
            ? { ...c, openRoles: [newRole, ...(c.openRoles || [])] }
            : c,
        ),
      }))
      notify('Job post published')
    },
    [notify],
  )

  const deleteCompanyRole = useCallback(
    (companyId, roleId) => {
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) =>
          c.id === companyId
            ? { ...c, openRoles: (c.openRoles || []).filter((r) => r.id !== roleId) }
            : c,
        ),
      }))
      notify('Job post removed', 'info')
    },
    [notify],
  )

  const uploadCompanyDoc = useCallback(
    (companyId, docKey) => {
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) =>
          c.id === companyId
            ? { ...c, docsStatus: { ...(c.docsStatus || {}), [docKey]: 'Pending' } }
            : c,
        ),
      }))
      notify('Company document uploaded for checking')
    },
    [notify],
  )

  const applyToJob = useCallback(
    (company, role) => {
      setState((prev) => {
        const exists = (prev.applications || []).some(
          (a) => a.roleId === role.id && a.personId === prev.profile.id,
        )
        if (exists) return prev
        const newApp = {
          id: generateId('app'),
          roleId: role.id,
          companyId: company.id,
          personId: prev.profile.id,
          roleTitle: role.title,
          location: role.location,
          status: 'Applied',
          appliedAt: new Date().toISOString(),
          candidateConfirmedJoin: false,
          employerConfirmedJoin: false,
        }
        return appendActivity(
          { ...prev, applications: [newApp, ...(prev.applications || [])] },
          prev.profile.fullName,
          `Applied for ${role.title} at ${company.name}`,
          'request',
        )
      })
      notify(`Applied to ${company.name}`)
    },
    [notify],
  )

  const updateApplicationStage = useCallback(
    (applicationId, status, confirmSide = null) => {
      setState((prev) => ({
        ...prev,
        applications: (prev.applications || []).map((app) => {
          if (app.id !== applicationId) return app
          const next = { ...app, status }
          if (confirmSide === 'employer') next.employerConfirmedJoin = true
          if (confirmSide === 'candidate') next.candidateConfirmedJoin = true
          if (next.employerConfirmedJoin && next.candidateConfirmedJoin) next.status = 'Joined'
          return next
        }),
      }))
      notify(`Stage updated to ${status}`)
    },
    [notify],
  )

  const reportJobPost = useCallback(
    ({ company, role, reason, details }) => {
      const rep = {
        id: generateId('rep'),
        roleId: role.id,
        companyId: company.id,
        roleTitle: role.title,
        reason,
        details: details?.trim() || '',
        reportedBy: 'Agniveer User',
        createdAt: new Date().toISOString(),
        status: 'Pending',
      }
      setState((prev) => ({
        ...prev,
        reports: [rep, ...(prev.reports || [])],
      }))
      notify('Report sent for admin review', 'info')
    },
    [notify],
  )

  const resolveAdminItem = useCallback(
    (id, decision, kind = 'queue') => {
      setState((prev) => {
        if (kind === 'report') {
          const rep = prev.reports.find((r) => r.id === id)
          return {
            ...prev,
            reports: prev.reports.map((r) =>
              r.id === id ? { ...r, status: decision === 'Approve' ? 'Removed' : 'Dismissed' } : r,
            ),
            companies:
              decision === 'Approve' && rep
                ? prev.companies.map((c) =>
                    c.id === rep.companyId
                      ? { ...c, openRoles: (c.openRoles || []).filter((r) => r.id !== rep.roleId) }
                      : c,
                  )
                : prev.companies,
          }
        }
        const item = prev.adminQueue.find((a) => a.id === id)
        if (!item) return prev
        let nextDocs = prev.documents
        let nextCompanies = prev.companies
        if (item.kind === 'document') {
          nextDocs = prev.documents.map((d) =>
            d.id === item.refId
              ? { ...d, status: decision === 'Approve' ? 'Verified' : 'Rejected' }
              : d,
          )
        }
        if (item.kind === 'company') {
          nextCompanies = prev.companies.map((c) =>
            c.id === item.refId
              ? {
                  ...c,
                  trustTier: decision === 'Approve' ? 'Licence checked' : 'Pending review',
                  docsStatus: { ...(c.docsStatus || {}), psara_lic: decision === 'Approve' ? 'Verified' : 'Rejected' },
                }
              : c,
          )
        }
        return {
          ...prev,
          documents: nextDocs,
          companies: nextCompanies,
          adminQueue: prev.adminQueue.map((a) =>
            a.id === id ? { ...a, status: decision === 'Approve' ? 'Approved' : 'Rejected' } : a,
          ),
        }
      })
      notify(decision === 'Approve' ? 'Approved' : 'Rejected', decision === 'Approve' ? 'success' : 'info')
    },
    [notify],
  )

  const setLanguage = useCallback(
    (language) => {
      setState((prev) => ({ ...prev, language }))
      notify(`Language preference: ${language}`, 'info')
    },
    [notify],
  )

  const registerCompany = useCallback(
    (data) => {
      const id = generateId('comp')
      const newComp = {
        id,
        name: data.name.trim(),
        industry: data.industry?.trim() || 'Security Services',
        location: data.address?.trim() || 'India',
        trustTier: 'Pending review',
        accent: 'bg-slate-800',
        initials: data.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || '')
          .join(''),
        description: data.about?.trim() || 'Registered employer hiring ex-Agniveers.',
        employees: '—',
        contactEmail: data.email?.trim() || '',
        cin: data.cin?.trim() || '',
        gstin: data.gstin?.trim() || '',
        psaraNumber: data.psaraNumber?.trim() || '',
        psaraValidUntil: data.psaraValidUntil || '',
        docsStatus: data.docsStatus || {},
        lookingFor: ['Ex-Agniveers', '4–6 yr tenure'],
        openRoles: [],
      }
      setState((prev) => ({
        ...prev,
        activeCompanyId: id,
        companies: [newComp, ...prev.companies],
        adminQueue: [
          {
            id: generateId('adm'),
            kind: 'company',
            title: newComp.name,
            subtitle: `Company verification & PSARA licence (${newComp.psaraNumber || 'submitted'})`,
            refId: id,
            status: 'Pending',
          },
          ...(prev.adminQueue || []),
        ],
      }))
      notify('Company submitted for checking')
      return id
    },
    [notify],
  )

  const deleteAccount = useCallback(() => {
    const fresh = createSeedState()
    setState(fresh)
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore
    }
    notify('Local demo account cleared and reset', 'info')
  }, [notify])

  const resetDemoData = useCallback(() => {
    const fresh = createSeedState()
    setState(fresh)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh))
    } catch {
      // Ignore
    }
    notify('Demo data restored to default', 'info')
  }, [notify])

  return {
    state,
    toasts,
    dismissToast,
    notify,
    setRole,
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
  }
}
