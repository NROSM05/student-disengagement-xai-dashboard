export const clicks = count => count + (count === 1 ? ' click' : ' clicks');
export function reviewSummary(row, grades) {
  const mark = grades && row.graded > 0 ? ' The simulated marking schedule gives a '+row.score+'% average.' : '';
  return clicks(row.recent)+' in the latest fortnight compared with '+clicks(row.prior)+
    ' in the previous fortnight. '+row.submitted+' of '+row.due+' due submitted, '+row.late+
    ' late.'+mark+' Check for extensions and offline study before drawing conclusions.';
}
