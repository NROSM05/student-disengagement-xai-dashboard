import React from 'react';
import { it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import { makeReport } from './report';

it('shows the public walkthrough without fetching a record', () => {
  const network = vi.spyOn(globalThis, 'fetch');
  try {
    render(<App />);
    fireEvent.click(screen.getByText('Explore a sample case'));
    expect(screen.getByText(/281 clicks/)).toBeVisible();
    fireEvent.click(screen.getByText('Next step'));
    expect(screen.getByText(/2% estimated/)).toBeVisible();
    fireEvent.click(screen.getByText('Explanation'));
    expect(screen.getByText(/SHAP ranks/)).toBeVisible();
    fireEvent.click(screen.getByText('Support'));
    expect(screen.getByText(/Offer a check-in/)).toBeVisible();
    fireEvent.click(screen.getByText('Close example'));
    expect(screen.getByText('Access Faculty Portal')).toBeVisible();
    expect(network).not.toHaveBeenCalled();
  } finally { network.mockRestore(); }
});

const record = {studentMetrics:{student_id:30268,total_clicks:281,avg_score:0},
  prediction:'Fail', probability:0.02, strategy:'Offer a check-in.'};

it('exports historical cases with no stored SHAP values', () => {
  expect(makeReport(record).output().slice(0,4)).toBe('%PDF');
});

it('paginates long case notes with grouped contributions', () => {
  const pdf=makeReport({...record, predictedAt:Date.now(),
    drivers:{avg_score:-0.3,region:0.01},strategy:'Line of text.\n'.repeat(110)});
  expect(pdf.getNumberOfPages()).toBeGreaterThan(1);
});
