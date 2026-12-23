import React, {useState} from 'react';
import {Activity, CalendarDays, Fingerprint} from 'lucide-react';
import records from './snapshots.json';
import marked from './marks.json';

const labels = {participation:'Participation', trend:'Recent trend', recency:'Last activity',
  completion:'Submissions', timing:'Late work', marks:'Marks'};
const card = 'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8';
const title = 'text-xs font-black uppercase tracking-widest text-slate-500';
const percent = x => (100*x).toFixed(1)+'%';

function Drivers({row}) {
  const effects = Object.keys(labels).filter(k=>k in row)
    .sort((a,b)=>Math.abs(row[b])-Math.abs(row[a]));
  const max = Math.max(.001,...effects.map(k=>Math.abs(row[k])));
  return <section className={card}>
    <h3 className="flex items-center gap-3 text-xl font-black"><Activity className="text-blue-600"/>What shaped this estimate?</h3>
    <p className="mt-2 mb-5 text-sm text-slate-600">Grouped SHAP contributions from a {percent(row.baseline_pass)} reference, in percentage points.</p>
    {effects.map(key=>{
      const v=row[key], up=v>=0;
      return <div key={key} className="flex items-center gap-2 text-xs sm:text-sm">
        <span className="w-24 font-semibold">{labels[key]}</span>
        <div aria-hidden="true" className="relative h-10 flex-1">
          <div className="absolute inset-y-0 left-1/2 border-l border-slate-300"/>
          <div className={'absolute top-3 h-4 '+(up?'left-1/2 rounded-r-full bg-emerald-500':'right-1/2 rounded-l-full bg-rose-500')}
            style={{width:48*Math.abs(v)/max+'%'}}/>
        </div>
        <b className={'w-14 text-right tabular-nums '+(up?'text-emerald-700':'text-rose-700')}>{v>0?'+':''}{(v*100).toFixed(2)}</b>
      </div>;
    })}
    <p className="mt-5 text-xs leading-5 text-slate-500">Positive values raise the pass estimate. Negative values lower it. These describe the model’s behaviour and cannot establish cause.</p>
  </section>;
}

export default function EarlyReview({id,choose}) {
  const [day,setDay]=useState('60');
  const [grades,setGrades]=useState(false);
  if (!Object.hasOwn(records,id)) return <div className={card}>
    <h2 className="text-xl font-black">{id?'No early snapshots for this record':'Choose a student to begin'}</h2>
    <button className="mt-4 font-bold text-blue-700" onClick={choose}>Open Classroom →</button>
  </div>;
  const row=(grades?marked:records)[id][day];
  return <div className="grid items-start gap-6 text-slate-900 lg:grid-cols-[minmax(320px,1fr)_2fr]">
    <aside className={card}>
      <div className="flex items-center justify-between gap-2">
        <h2 className={title}>Review stage</h2>
        <span className="flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700"><Fingerprint size={14}/>{id}</span>
      </div>
      <p className="my-4 text-sm text-slate-500">AAA · 2013J · Historical simulation</p>
      <select aria-label="Review stage" value={day} onChange={e=>setDay(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-bold">
        <option value="30">Day 30 · Early warning</option>
        <option value="60">Day 60 · Progress review</option>
        <option value="90">Day 90 · Mid-module review</option>
      </select>
      <label className="my-4 flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={grades} onChange={e=>setGrades(e.target.checked)}/>
        Simulate a 14-day marking delay
      </label>
      {grades && <p className="mb-4 text-xs text-slate-600">Assumes release 14 days after the later of deadline and submission.</p>}
      {row && <div className="border-t border-slate-200 pt-5">
        <h3 className={title}>Activity through day {day}</h3>
        <p className="mt-4 text-lg font-bold">{row.clicks} clicks · {row.active_days} active days</p>
        <dl className="mt-4 space-y-3 text-sm">
          {Object.entries({'Last 14 days':row.recent+' clicks','Previous 14 days':row.prior+' clicks',
            'Submitted by review':row.submitted+' of '+row.due+' due','Late submissions':row.late,
            'Assessment average':grades?(row.graded?row.score+'% ('+row.graded+' marked)':'No marks yet'):'Excluded'
          }).map(([k,v])=><div key={k} className="flex justify-between gap-2"><dt className="text-slate-600">{k}</dt><dd className="text-right font-bold">{v}</dd></div>)}
        </dl>
      </div>}
      <p className="mt-6 text-xs leading-5 text-slate-500">Saved research snapshots include training records. Withdrawals count as non-passes. Advice and reports use the Full Module tab only.</p>
    </aside>
    <div className="space-y-6" aria-live="polite">
      {row ? <>
        <section className="rounded-3xl bg-slate-900 p-7 text-white sm:p-9">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-200"><CalendarDays size={17}/>Day {day} · Estimated pass probability</h3>
          <p className="my-5 text-6xl font-black tracking-tight">{percent(row.estimated_pass)}</p>
          <div className="h-2 overflow-hidden rounded-full bg-slate-700"><div className="h-full rounded-full bg-blue-400" style={{width:percent(row.estimated_pass)}}/></div>
          <p className="mt-4 text-sm text-slate-300">{grades?'Simulated marking delay':'Activity and submissions only'} · {percent(1-row.estimated_pass)} estimated risk of failure or withdrawal</p>
        </section>
        <Drivers row={row}/>
      </> : <p className={card}>No eligible enrolment at this stage. Try an earlier review or another student.</p>}
    </div>
  </div>;
}
