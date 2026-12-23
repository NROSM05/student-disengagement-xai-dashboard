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
