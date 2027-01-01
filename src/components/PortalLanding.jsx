import React from 'react'
import { ArrowRight } from 'lucide-react'

export default function PortalLanding({
  onEnterAgniveer,
  onRegisterAgniveer,
  onEnterCompany,
  onRegisterCompany,
  onOpenAdmin,
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f6f5f1] text-[#161816]">
      {/* Slim Header */}
      <header className="border-b border-[#e2e0d8] bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png?v=3"
              alt="EX-SERVICEMEN RESETTLEMENT HUB"
              className="h-9 w-auto shrink-0 rounded-[4px] bg-white px-1 py-0.5 object-contain"
            />
            <span className="text-sm font-semibold tracking-[0.03em] text-[#161816]">
              EX-SERVICEMEN RESETTLEMENT HUB
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
            Ex-Servicemen Registry
          </span>
        </div>
      </header>

      {/* Main Gateway */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-10 sm:py-14">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-widest text-stone-500">
            Join as
          </p>
          <h1 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#161816] sm:text-4xl">
            Ex-Serviceman records. Compliance-checked employers.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone-600">
            Ex-Servicemen separating or retiring from the Indian Army, Navy, or Air Force keep their discharge documents, personal habits, and skills in one place. Registered companies use a separate console to post jobs, shortlist candidates, and request consent-based checks.
          </p>
          <p className="mt-4 inline-block rounded-md border border-[#d6d3c9] bg-[#ebe9e0] px-3 py-1.5 text-xs font-medium text-[#2d3a2e]">
            Free for Ex-Servicemen. Never pay anyone for a job here.
          </p>
        </div>

        {/* Two Distinct Portals */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Agniveer Portal Card */}
          <section className="flex flex-col justify-between border border-[#d6d3c9] bg-white">
            <div className="border-b border-[#eceae2] bg-[#2d3a2e] px-6 py-4 text-[#f6f5f1]">
              <p className="font-mono text-[10px] uppercase tracking-widest text-stone-300">
                Portal 01 · Ex-Servicemen
              </p>
              <h2 className="mt-1 text-lg font-semibold">I am an Ex-Serviceman looking for work</h2>
            </div>

            <div className="flex-1 p-6">
              <ul className="divide-y divide-[#eceae2] border-y border-[#eceae2] text-xs text-stone-700">
                <li className="py-2.5">Service & exit document vault (discharge book & records)</li>
                <li className="py-2.5">Personal details, habits & service skills</li>
                <li className="py-2.5">Employer job posts & direct applications</li>
                <li className="py-2.5">Consent-gated employer access & privacy controls</li>
              </ul>
            </div>

            <div className="space-y-2 border-t border-[#eceae2] px-6 py-4">
              <button
                type="button"
                onClick={onEnterAgniveer}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#2d3a2e] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#222c23]"
              >
                Log in as Ex-Serviceman
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onRegisterAgniveer}
                className="w-full rounded-md border border-[#d8d5cc] bg-white px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
              >
                New Ex-Serviceman? Create account
              </button>
            </div>
          </section>

          {/* Employer Portal Card */}
          <section className="flex flex-col justify-between border border-slate-300 bg-white">
            <div className="border-b border-slate-700 bg-[#1f262c] px-6 py-4 text-slate-100">
              <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                Portal 02 · Employer
              </p>
              <h2 className="mt-1 text-lg font-semibold">We are a company hiring staff</h2>
            </div>

            <div className="flex-1 p-6">
              <ul className="divide-y divide-slate-100 border-y border-slate-200 text-xs text-slate-700">
                <li className="py-2.5">Ex-Servicemen roster across Army, Navy & Air Force</li>
                <li className="py-2.5">Post requirements with salary, shifts & facilities</li>
                <li className="py-2.5">Hiring pipeline & confirmed joining workflow</li>
                <li className="py-2.5">CIN, GSTIN & PSARA compliance verification</li>
              </ul>
            </div>

            <div className="space-y-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={onEnterCompany}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#1f262c] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#14191e]"
              >
                Log in as Employer
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onRegisterCompany}
                className="w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                New company? Register
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#e2e0d8] bg-white">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 px-5 py-4 text-xs text-stone-500 sm:flex-row sm:items-center">
          <span>
            EX-SERVICEMEN RESETTLEMENT HUB · Independent platform (not affiliated with MoD / Armed Forces)
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#/legal/privacy" className="text-stone-500 transition hover:text-[#161816]">
              Privacy & DPDP
            </a>
            <a href="#/legal/terms" className="text-stone-500 transition hover:text-[#161816]">
              Terms & OpSec
            </a>
            <a href="#/legal/employer" className="text-stone-500 transition hover:text-[#161816]">
              Employer Rules
            </a>
            <a href="#/legal/grievance" className="text-stone-500 transition hover:text-[#161816]">
              Grievance Officer
            </a>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-stone-500 transition hover:text-[#161816]"
            >
              Verification & Approvals
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
