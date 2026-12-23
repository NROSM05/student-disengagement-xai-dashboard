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
