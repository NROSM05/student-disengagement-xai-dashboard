import React from 'react';
import { expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Portal from './Portal';

const api = vi.hoisted(() => ({
  interceptors:{request:{use:vi.fn()}},
  get:vi.fn(async()=>({data:[{id_student:30268,total_clicks:281,avg_score:0}]})),
  post:vi.fn(async path=>({data:path==='/predict' ?
    {success_prediction:'Fail',probability:0.02,feature_importance:{avg_score:-0.3}} :
    {source:'fallback', advice:'**Analysis:**\nCheck records.\n**Recommendation:** Offer support.'}}))
}));
vi.mock('axios',()=>({default:{create:()=>api}}));
vi.mock('firebase/app',()=>({initializeApp:()=>({})}));
vi.mock('firebase/firestore',()=>({getFirestore:()=>({}),collection:vi.fn(),serverTimestamp:()=>null,addDoc:async(_,record)=>api.publish(record),onSnapshot:(_,cb)=>{api.publish=record=>cb({docs:[{id:'2',data:()=>record}]});cb({docs:[{id:"1",data:()=>({strategy:"Saved plan",prediction:"Pass",studentMetrics:{student_id:45462,total_clicks:1492,avg_score:68,region:"Scotland"}})}]});return ()=>{};}}));
vi.mock('firebase/auth',()=>({
  getAuth:()=>({}), onAuthStateChanged:(_,cb)=>{cb({uid:'demo'});return ()=>{};}
}));
vi.mock('./Chart',()=>({default:()=> <div>Chart</div>}));

it('requests an explanation and a draft without sending identifiers to the advisor', async()=>{
  render(<Portal goHome={()=>{}}/>);
  fireEvent.click(await screen.findByText('30268'));
  expect(screen.getByRole('tab',{name:'Early Warning'})).toHaveAttribute('aria-selected','true');
  fireEvent.click(screen.getByRole('tab',{name:'Full Module'}));
  fireEvent.click(screen.getByText(/run ai model/i));
  expect(await screen.findByText('2%')).toBeVisible();
  fireEvent.click(screen.getByText('GET ADVICE'));
  expect(await screen.findByText(/Rule-based template/)).toBeVisible();
  expect(screen.getByRole('heading',{name:'Analysis'})).toBeVisible();
  expect(screen.getByRole('heading',{name:'Recommendation'})).toBeVisible();
  expect(screen.getByText('Offer support.')).toBeVisible();
  fireEvent.click(screen.getByText(/draft email/i));
  expect(await screen.findByText(/Email draft/)).toBeVisible();
  expect(api.post).toHaveBeenLastCalledWith('/generate-advice',{
    probability:0.02,prediction:'Fail',mode:'email',avg_score:0,total_clicks:281
  });
});

it('opens saved cases in Full Module and new classroom selections in Early Warning',async()=>{
  render(<Portal goHome={()=>{}}/>);
  fireEvent.click(await screen.findByText('Logs'));
  fireEvent.click(await screen.findByText('Saved plan'));
  expect(screen.getByRole('tabpanel',{name:'Full Module'})).toBeVisible();
  fireEvent.click(screen.getByText('Classroom'));
  fireEvent.click(await screen.findByText('30268'));
  expect(screen.getByRole('tabpanel',{name:'Early Warning'})).toBeVisible();
  fireEvent.keyDown(screen.getByRole('tab',{name:'Early Warning'}),{key:'ArrowRight'});
  expect(screen.getByRole('tabpanel',{name:'Full Module'})).toBeVisible();
});

it('logs a stage-specific briefing and opens its read-only snapshot',async()=>{
  api.get.mockResolvedValue({data:[{id_student:45462,total_clicks:1492,avg_score:68}]});
  render(<Portal goHome={()=>{}}/>);
  fireEvent.click(await screen.findByText('45462'));
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'90'}});
  fireEvent.click(screen.getByText('Get advice'));
  fireEvent.click(await screen.findByText('Log case'));
  fireEvent.click(await screen.findByText(/Early Warning · Day 90 · Briefing/));
  expect(screen.getByRole('combobox')).toHaveValue('90');
  expect(screen.getByRole('combobox')).toBeDisabled();
  expect(screen.getByText(/1 click in the latest fortnight/)).toBeVisible();
  expect(screen.getByText('Download PDF')).toBeVisible();
});
