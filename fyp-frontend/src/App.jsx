import React, { lazy, Suspense, useState } from 'react';
import { BrainCircuit, ArrowRight } from 'lucide-react';

const Portal = lazy(() => import('./Portal'));
const steps = [
  ['Record', '281 clicks · 0% recorded average', 'Check whether assessments are missing. A recorded zero alone cannot tell a tutor why a student might be struggling.'],
  ['Prediction', '2% estimated pass probability', 'The random forest flagged this example for review. The estimate is uncertain and should never determine a student’s outcome.'],
  ['Explanation', 'Performance and activity lowered the estimate', 'SHAP ranks recorded performance first and activity second in this case. These contributions describe the model, not the causes of disengagement.'],
  ['Support', 'Offer a check-in', 'How are you finding the module? If anything is getting in the way, we can arrange a short meeting to discuss support and next steps.']
];

export default function App() {
  const [page, setPage] = useState('home');
  const [step, setStep] = useState(0);
  if (page === 'login') {
    if (!import.meta.env.VITE_FIREBASE_API_KEY) return <main className="p-10">
      <p>Faculty sign-in needs Firebase configuration. The sample is still available.</p>
      <button onClick={() => setPage('home')}>Back home</button></main>;
    return <Suspense fallback={<p className="p-10">Loading faculty portal…</p>}>
      <Portal goHome={() => setPage('home')} />
    </Suspense>;
  }
  return <main className="min-h-screen bg-slate-50 text-slate-900 flex flex-col items-center justify-center p-5">
    <div className="p-4 rounded-3xl text-white bg-blue-600 mb-7 shadow-lg"><BrainCircuit size={45}/></div>
    <h1 className="font-black tracking-tight text-center text-5xl md:text-7xl">Student Risk <span className="text-blue-600">Explained.</span></h1>
    <p className="max-w-lg text-center my-6 text-slate-600">Follow a student record from academic risk prediction to a tutor’s response.</p>
    {page === 'home' ? <button onClick={() => {setStep(0); setPage('demo');}} className="px-7 py-4 rounded-2xl bg-blue-600 text-white font-bold flex gap-3 items-center">Explore a sample case <ArrowRight size={18}/></button> :
      <section className="max-w-2xl w-full p-6 bg-white rounded-3xl shadow-sm">
        <p className="text-sm text-slate-500 mb-4">Recorded OULAD example · No live prediction or email</p>
        <nav className="flex gap-2 flex-wrap">{steps.map(([label], i) => <button key={label} aria-pressed={i===step}
          className={i===step ? 'bg-blue-600 text-white rounded-xl px-3 py-2' : 'bg-slate-100 rounded-xl px-3 py-2'}
          onClick={() => setStep(i)}>{label}</button>)}</nav>
        <div aria-live="polite" className="min-h-40 py-6">
          <h2 className="font-bold text-2xl mb-2">{steps[step][1]}</h2><p>{steps[step][2]}</p>
        </div>
        <div className="flex justify-between"><button onClick={() => setPage('home')}>Close example</button>
          <button className="text-blue-700 font-bold" onClick={() => setStep((step+1)%steps.length)}>{step===3?'Start again':'Next step'}</button></div>
      </section>}
    <button className="mt-7 font-bold underline underline-offset-4" onClick={() => setPage('login')}>Access Faculty Portal</button>
    <small className="mt-6 text-slate-500">Academic prototype · Kingston University final-year project</small>
  </main>;
}
