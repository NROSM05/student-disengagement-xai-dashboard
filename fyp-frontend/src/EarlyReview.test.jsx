import React from 'react';
import {it,expect} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import EarlyReview from './EarlyReview';
import records from './snapshots.json';
it('switches cutoffs and marks without displaying later activity',()=>{
  const {rerender}=render(<EarlyReview id={45462}/>);
  expect(screen.getByText(/709 clicks/)).toBeVisible();
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByText(/Assumes release/)).toBeVisible();
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'30'}});
  expect(screen.getByText(/591 clicks/)).toBeVisible();
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'90'}});
  expect(screen.getByText(/726 clicks/)).toBeVisible();
  rerender(<EarlyReview id={Object.keys(records).find(id=>!records[id]['90'])}/>);
  expect(screen.getByText(/No eligible/)).toBeVisible();
});

it('sends a stage and topic only, then clears drafts when the snapshot changes',async()=>{
  const calls=[];
  const api={post:async(url,body)=>{
    calls.push([url,body]);
    return {data:{source:'fallback',advice:'Sample draft'}};
  }};
  render(<EarlyReview id={45462} api={api}/>);
  fireEvent.click(screen.getByText('Get advice'));
  expect(await screen.findByText('Sample draft')).toBeVisible();
  expect(calls).toEqual([['/early-advice',{topic:'planning',mode:'advice',day:60}]]);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.queryByText('Sample draft')).toBeNull();
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'90'}});
  fireEvent.click(screen.getByText('Draft email'));
  expect(await screen.findByText('Sample draft')).toBeVisible();
  expect(calls[1][1]).toEqual({topic:'routine',mode:'email',day:90});
});

it('discards a pending reply on stage change',async()=>{
  let finish;
  const api={post:()=>new Promise(resolve=>{finish=resolve;})};
  render(<EarlyReview id={45462} api={api}/>);
  fireEvent.click(screen.getByText('Get advice'));
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'30'}});
  finish({data:{source:'gemini',advice:'Old advice'}});
  await Promise.resolve();
  expect(screen.queryByText('Old advice')).toBeNull();
  expect(screen.getByText('Get advice')).toBeEnabled();
});

it('keeps the exact snapshot and email when a case is reopened',async()=>{
  const email='Subject: Study routine\n\nHello,\n\nWould a short exercise help?';
  const api={post:async()=>({data:{source:'gemini',advice:email}})};
  let record;
  const {unmount}=render(<EarlyReview api={api} id={45462} saveCase={x=>{record=x;}}/>);
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'90'}});
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Draft email'));
  fireEvent.click(await screen.findByText('Log case'));
  expect(record.day).toBe(90);
  expect(record.grades).toBe(true);
  expect(record.summary).toContain('1 click in');
  expect(record.draft.advice).toBe(email);
  unmount();
  render(<EarlyReview id={45462} saved={record}/>);
  expect(screen.getByRole('combobox')).toBeDisabled();
  expect(screen.getByRole('checkbox')).toBeChecked();
  expect(screen.getByText('Subject: Study routine')).toBeVisible();
  expect(screen.queryByText('Log case')).toBeNull();
  const {makeReport}=await import('./report');
  expect(makeReport(record).output('arraybuffer').byteLength).toBeGreaterThan(1000);
});
