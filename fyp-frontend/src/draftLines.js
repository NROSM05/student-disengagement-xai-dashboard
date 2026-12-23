// Keep old case records intact while displaying their Markdown headings as text.
export function draftLines(value) {
  return String(value || '').split(/\r?\n/).flatMap(raw => {
    const line = raw.trim().replace(/^\s*#+\s*/, '').replace(/\*\*/g, '');
    const match = line.match(/^(analysis|recommendations?|subject)\s*:\s*(.*)$/i);
    if (!match) return [{text: line}];
    const label = match[1][0].toUpperCase() + match[1].slice(1).toLowerCase();
    if (label === 'Subject') return [{text: 'Subject: ' + match[2], heading: true}];
    return [{text: label, heading: true}, ...(match[2] ? [{text: match[2]}] : [])];
  });
}
