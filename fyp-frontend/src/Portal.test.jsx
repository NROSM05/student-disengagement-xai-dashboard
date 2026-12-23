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
vi.mock('firebase/firestore',()=>({getFirestore:()=>({}),collection:vi.fn(),onSnapshot:()=>()=>{}}));
vi.mock('firebase/auth',()=>({
  getAuth:()=>({}), onAuthStateChanged:(_,cb)=>{cb({uid:'demo'});return ()=>{};}
}));
vi.mock('./Chart',()=>({default:()=> <div>Chart</div>}));

it('requests an explanation and a draft without sending identifiers to the advisor', async()=>{
  render(<Portal goHome={()=>{}}/>);
  fireEvent.click(await screen.findByText('30268'));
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
