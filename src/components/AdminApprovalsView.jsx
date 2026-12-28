import React from 'react'
import { ArrowLeft } from 'lucide-react'
import { StatusText, btnPrimary, btnSecondary } from './UI'
import { formatRelativeTime } from '../utils/helpers'

export default function AdminApprovalsView({ state, actions, onBack }) {
  const { adminQueue = [], reports = [], companies = [] } = state

  const getCompanyName = (id) => companies.find((c) => c.id === id)?.name || 'Company'

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f5f1] text-[#161816]">
      <header className="sticky top-0 z-30 border-b border-[#e2e0d8] bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBack} className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-[3px] bg-[#2d3a2e] text-[10px] font-bold text-[#f6f5f1]">
                SC
              </span>
              <span className="text-sm font-semibold tracking-[0.04em]">SWASTIK CMD</span>
            </button>
            <span className="rounded-[3px] border border-[#d6d3c9] bg-[#f6f5f1] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#2d3a2e]">
              Approvals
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
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-10 px-5 py-8 sm:py-10">
        <div className="border-b border-[#e2e0d8] pb-4">
          <h1 className="font-mono text-2xl font-medium">Approvals</h1>
          <p className="mt-1 text-xs text-stone-500">
            Admin verification queue — review Agniveer certificates, employer PSARA licences, and reported job posts.
          </p>
        </div>

        {/* Certificate & Licence Checks */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Pending checks ({adminQueue.filter((i) => i.status === 'Pending').length})
          </h2>
          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {adminQueue.length === 0 ? (
              <p className="px-4 py-6 text-xs text-stone-500">Nothing pending.</p>
            ) : (
              adminQueue.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-sm font-medium text-[#161816]">{item.title}</p>
                      <StatusText status={item.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">{item.subtitle}</p>
                  </div>
                  {item.status === 'Pending' && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => actions.resolveAdminItem(item.id, 'Approve', 'queue')}
                        className={btnPrimary}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.resolveAdminItem(item.id, 'Reject', 'queue')}
                        className={btnSecondary}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Reported Posts */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Reported job posts ({reports.filter((r) => r.status === 'Pending').length})
          </h2>
          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {reports.length === 0 ? (
              <p className="px-4 py-6 text-xs text-stone-500">No reported posts.</p>
            ) : (
              reports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-sm font-medium text-[#161816]">
                        {rep.roleTitle} · {getCompanyName(rep.companyId)}
                      </p>
                      <StatusText status={rep.status === 'Removed' ? 'Approved' : rep.status === 'Dismissed' ? 'Closed' : 'Pending'} label={rep.status} />
                      <span className="text-xs text-stone-400">
                        {formatRelativeTime(rep.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-amber-800">{rep.reason}</p>
                    {rep.details && <p className="mt-0.5 text-xs text-stone-500">{rep.details}</p>}
                  </div>
                  {rep.status === 'Pending' && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => actions.resolveAdminItem(rep.id, 'Approve', 'report')}
                        className={btnPrimary}
                      >
                        Remove post
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.resolveAdminItem(rep.id, 'Reject', 'report')}
                        className={btnSecondary}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
