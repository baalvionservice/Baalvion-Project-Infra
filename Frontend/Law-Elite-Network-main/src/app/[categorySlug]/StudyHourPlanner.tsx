"use client";

import React, { useState } from 'react';
import Link from 'next/link';

/**
 * Real calculator, not a decorative widget: applies the same two facts our
 * own /law-school-success/how-many-hours-should-you-study-in-law-school
 * article cites and sources -- ABA Standard 310(b)(1)'s "not less than ...
 * two hours of out-of-class student work per week" per credit hour, and the
 * 2023 Law School Survey of Student Engagement's real reported average of
 * 31-32 hours/week -- so the two numbers here are the same ones a reader
 * would find by clicking through, not a separate invented formula.
 */
export function StudyHourPlanner() {
  const [credits, setCredits] = useState(15);

  const abaOutOfClassHours = credits * 2;
  const abaTotalHours = credits * 3; // + ~1 hour/week of class time per credit

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-sm p-6 md:p-8">
      <p className="text-[11px] font-black uppercase tracking-widest text-slate-500 mb-2">Study Hour Planner</p>
      <h2 className="font-headline text-xl md:text-2xl font-extrabold text-slate-900 mb-4">
        How many hours does your credit load actually add up to?
      </h2>

      <label className="block mb-6">
        <span className="text-sm font-semibold text-slate-700">Your credit hours this semester</span>
        <input
          type="range"
          min={1}
          max={20}
          value={credits}
          onChange={(e) => setCredits(Number(e.target.value))}
          className="w-full mt-2 accent-[#E13131]"
        />
        <span className="text-2xl font-black text-slate-900">{credits} credits</span>
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-sm p-4">
          <p className="text-3xl font-black text-[#E13131]">{abaOutOfClassHours}<span className="text-base font-bold text-slate-400"> hrs/week</span></p>
          <p className="text-xs text-slate-500 mt-1">Out-of-class study time under the ABA's formal minimum (2 hrs/credit/week)</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-sm p-4">
          <p className="text-3xl font-black text-slate-900">{abaTotalHours}<span className="text-base font-bold text-slate-400"> hrs/week</span></p>
          <p className="text-xs text-slate-500 mt-1">Total weekly time commitment, adding ~1 class hour per credit on top</p>
        </div>
      </div>

      <p className="text-xs text-slate-500 mt-4">
        Real surveyed students report studying less than this formula on average (31-32 hrs/week regardless of credit load, per the 2023 Law School Survey of Student Engagement) -- see our{' '}
        <Link href="/law-school-success/how-many-hours-should-you-study-in-law-school" className="text-blue-700 hover:underline font-semibold">
          full guide
        </Link>{' '}
        for what explains the gap.
      </p>
    </div>
  );
}
