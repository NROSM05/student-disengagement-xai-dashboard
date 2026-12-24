import {clicks, reviewSummary} from './reviewText';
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

export default function EarlyReview({id,choose,api,saveCase,download,saving,saved}) {
  const [day,setDay]=useState(String(saved?.day ?? 60));
  const [grades,setGrades]=useState(saved?.grades ?? false);
  if (!saved && !Object.hasOwn(records,id)) return <div className={card}>
    <h2 className="text-xl font-black">{id?'No early snapshots for this record':'Choose a student to begin'}</h2>
    <button className="mt-4 font-bold text-blue-700" onClick={choose}>Open Classroom →</button>
  </div>;
  const row=saved?.snapshot ?? (grades?marked:records)[id][day];
  return <div className="grid items-start gap-6 text-slate-900 lg:grid-cols-[minmax(320px,1fr)_2fr]">
    <aside className={card}>
      <div className="flex items-center justify-between gap-2">
        <h2 className={title}>Review stage</h2>
        <span className="flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700"><Fingerprint size={14}/>{id}</span>
      </div>
      <p className="my-4 text-sm text-slate-500">AAA · 2013J · Historical simulation</p>
      <select disabled={!!saved} aria-label="Review stage" value={day} onChange={e=>setDay(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-bold">
        <option value="30">Day 30 · Early warning</option>
        <option value="60">Day 60 · Progress review</option>
        <option value="90">Day 90 · Mid-module review</option>
      </select>
      <label className="my-4 flex items-center gap-2 text-sm font-semibold">
        <input disabled={!!saved} type="checkbox" checked={grades} onChange={e=>setGrades(e.target.checked)}/>
        Simulate a 14-day marking delay
      </label>
      {grades && <p className="mb-4 text-xs text-slate-600">Assumes release 14 days after the later of deadline and submission.</p>}
      {row && <div className="border-t border-slate-200 pt-5">
        <h3 className={title}>Activity through day {day}</h3>
        <p className="mt-4 text-lg font-bold">{clicks(row.clicks)} · {row.active_days} active {row.active_days===1?'day':'days'}</p>
        <dl className="mt-4 space-y-3 text-sm">
          {Object.entries({'Last 14 days':clicks(row.recent),'Previous 14 days':clicks(row.prior),
            'Submitted by review':row.submitted+' of '+row.due+' due','Late submissions':row.late,
            'Assessment average':grades?(row.graded?row.score+'% ('+row.graded+' marked)':'No marks yet'):'Excluded'
          }).map(([k,v])=><div key={k} className="flex justify-between gap-2"><dt className="text-slate-600">{k}</dt><dd className="text-right font-bold">{v}</dd></div>)}
        </dl>
      </div>}
      <p className="mt-6 text-xs leading-5 text-slate-500">Saved research snapshots include training records. Withdrawals count as non-passes.</p>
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
        <EarlyAdvisor id={id} saved={saved} saveCase={saveCase} download={download} saving={saving} key={[id,day,grades].join("-")} api={api} day={Number(day)} row={row} grades={grades}/>
      </> : <p className={card}>No eligible enrolment at this stage. Try an earlier review or another student.</p>}
    </div>
  </div>;
}

function supportTopic(row, grades) {
  if (!row.clicks) return 'access';
  if (row.submitted < row.due) return 'submission';
  if (row.recent < row.prior) return 'routine';
  if (row.late) return 'planning';
  if (grades && row.graded > 0) return 'feedback';
  return 'goal';
}

const topics = {
  access:'Resource access', submission:'Submission check', routine:'Study routine',
  planning:'Deadline planning', feedback:'Using feedback', goal:'Next study goal'
};

function EarlyAdvisor({api, day, row, grades, id, saveCase, download, saving, saved}) {
  const [pending,setPending] = useState('');
  const [draft,setDraft] = useState(saved?.draft ?? null);
  const [error,setError] = useState('');
  const topic = saved?.topic ?? supportTopic(row, grades);
  const summary = saved?.summary ?? reviewSummary(row, grades);
  const record = saved ?? {
    kind:'early', day, grades, topic, summary, snapshot:row, draft,
    studentMetrics:{student_id:id}, probability:row.estimated_pass,
    drivers:Object.fromEntries(Object.entries(labels).filter(([k])=>k in row).map(([k,label])=>[label,row[k]])),
    strategy:draft?.advice ?? ''
  };

  async function request(mode) {
    setPending(mode);
    setDraft(null);
    setError('');
    try {
      const {data} = await api.post('/early-advice', {day,topic,mode});
      if (!data?.advice || !['gemini','fallback'].includes(data.source)) throw new Error();
      setDraft({advice:data.advice,source:data.source,mode});
    } catch (err) {
      const status = err.response?.status;
      setError(status===429 ? 'Please wait a minute before requesting another draft.' :
        status===401 ? 'Please sign in again.' : 'The advisor is unavailable. Please try again.');
    } finally {
      setPending('');
    }
  }

  return <section className="rounded-3xl bg-slate-900 p-7 text-white">
    <h3 className="text-xl font-black">Tutor support · Day {day}</h3>
    <p className="mt-2 text-sm text-blue-200">{topics[topic]} · {grades?'Simulated marking delay':'No marks used'}</p>
    <p className="my-4 text-sm leading-6 text-slate-300">The advisor receives only the review stage, topic and request type. Review drafts before use. No email is sent.</p>
    <div className="flex flex-wrap gap-3">
      {!saved && ['advice','email'].map(mode=><button key={mode} disabled={!!pending || saving}
        onClick={()=>request(mode)}
        className={'rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-60 '+(mode==='advice'?'bg-blue-600 hover:bg-blue-700':'bg-slate-700 hover:bg-slate-600')}>
        {pending===mode?'Preparing…':mode==='advice'?'Get advice':'Draft email'}
      </button>)}
      {download && <button className="rounded-xl border border-slate-500 px-4 py-3 text-sm font-bold" disabled={!!pending}
        onClick={()=>download(record)}>Download PDF</button>}
      {!saved && draft && <button className="rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-900" disabled={saving}
        onClick={()=>saveCase(record)}>{saving?'Saving…':'Log case'}</button>}
    </div>
    {error && <p role="alert" className="mt-4 text-rose-200">{error}</p>}
    {draft && <div className="mt-5 rounded-2xl bg-slate-800 p-5 text-sm leading-6">
      <h4 className="font-bold text-blue-200">{draft.mode==='email'?'Email draft':'Tutor briefing'} · {draft.source==='gemini'?'Gemini-assisted':'Rule-based template'}</h4>
      {draft.source==='fallback' && <p className="text-xs text-slate-300">Gemini was disabled, unavailable or returned an unsuitable response.</p>}
      {draft.mode==='advice' && <p className="mt-3">Day {day} snapshot · {summary}</p>}
      <div className="mt-3 space-y-2 leading-5">
        {draft.advice.trim().split(/\n\s*\n/).map((paragraph,index)=>
          <p key={index} className={'whitespace-pre-line '+(paragraph.startsWith('Subject:')?'font-bold text-blue-200':'')}>{paragraph}</p>)}
      </div>
    </div>}
  </section>;
}
