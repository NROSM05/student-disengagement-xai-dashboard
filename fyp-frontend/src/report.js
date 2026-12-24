import { clicks } from './reviewText';
import { draftLines } from './draftLines';
import { jsPDF } from 'jspdf';

export function makeReport(record) {
  const doc = new jsPDF({unit: 'pt', format: 'a4', compress: true});
  const early = record.kind === "early";
  const m = record.studentMetrics;
  const stamp = v => v ? new Date(v).toISOString().slice(0,16).replace('T',' ') + ' UTC' : 'Unavailable';
  const ink = '#122640', blue = '#1755bc';
  let y;
  function header(){
    doc.setFillColor(ink).rect(0,0,596,88,'F');
    doc.setTextColor('#ffffff').setFont('helvetica','bold').setFontSize(11)
      .text('STUDENT RISK   /   ACADEMIC PROTOTYPE',40,30);
    doc.setFontSize(22).text('Tutor review',40,64);
    doc.setFontSize(12).text('Case ' + (m.student_id ?? 'sample'),552,61,{align:'right'});
    doc.setTextColor(ink).setFontSize(9).text('For tutor review only   /   Model estimates are uncertain. Verify missing assessments.',40,811);
    doc.text(String(doc.getNumberOfPages()),554,811,{align:'right'});
    y=115;
  }
  function room(size) { if (y+size>782) {doc.addPage();header();} }
  function line(value,bold=false){
    const style = () => doc.setTextColor(bold ? blue : ink).setFont('helvetica',bold?'bold':'normal').setFontSize(bold?12:11);
    style();
    for (const row of doc.splitTextToSize(String(value),508)) {
      room(17);style();doc.text(row,40,y);y+=17;
    }
  }
  header();
  if (!early) line('Prediction time: ' + stamp(record.predictedAt));
  line(early && !record.timestamp ? 'Review preview' : 'Case logged: ' + stamp(record.timestamp?.toDate?.()));
  line('Report created: ' + stamp(Date.now()));
  y+=14;
  const probability = Number.isFinite(record.probability) ? (100*record.probability).toFixed(1)+'%' : 'Unavailable';
  if (early) {
    const r=record.snapshot;
    line('Early Warning / AAA 2013J / Day '+record.day+' / Historical simulation',true);
    line('Estimated pass probability: '+probability+'     /     Reference: '+(100*r.baseline_pass).toFixed(1)+'%',true);
    line('Withdrawals count as non-passes. The sample includes training records.');
    line('Activity: '+clicks(r.clicks)+' / Active days: '+r.active_days);
    line(record.grades?'Simulated 14-day marking delay. '+(r.graded?r.graded+' marked.':'No marks yet.'):'Marks excluded.');
    line(record.summary);
  } else {
  line('Predicted ' + record.prediction + '     /     Estimated pass probability: ' + probability,true);
  line('Activity: ' + m.total_clicks + ' clicks     /     Assessment average: ' + m.avg_score + '%');
  }
  y+=16;
  line('Contributions to the pass estimate',true);
  const rows = Object.entries(record.drivers || {}).filter(([,v]) => Number.isFinite(v)).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
  if (!rows.length) line('Feature contributions were not recorded for this case.');
  const max = Math.max(.001,...rows.map(([,v])=>Math.abs(v)));
  for (const [name,v] of rows) {
    room(24);
    const width=130*Math.abs(v)/max;
    doc.setTextColor(ink).setFont('helvetica','normal').setFontSize(10).text(name.replaceAll('_',' '),40,y);
    doc.setDrawColor('#99abc0').line(320,y-13,320,y+6);
    if(width)doc.setFillColor(v<0?'#c03653':'#007d68').rect(v<0?320-width:320,y-9,width,10,'F');
    doc.text((v>0?'+':'')+(v*100).toFixed(2)+' pp',550,y,{align:'right'});
    y+=21;
  }
  if(rows.length) line('Signed SHAP values in percentage points (pp). Associations do not imply causation.');
  y+=16;room(45);line(early ? (record.draft ?
    (record.draft.mode==='email'?'Email draft / Unsent':'Tutor briefing')+' / '+
    (record.draft.source==='gemini'?'Gemini-assisted':'Rule-based template') :
    'No draft generated') : 'Tutor notes',true);
  for (const {text, heading} of draftLines(record.strategy)) {
    if (heading) room(44);
    if (text) line(text, Boolean(heading)); else y+=8;
  }
  return doc;
}
