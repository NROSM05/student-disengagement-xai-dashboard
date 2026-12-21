import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from 'recharts';
import { Activity } from 'lucide-react';
const XAIChart = ({ result }) => {
  const labelMap = { 'total_clicks': 'Activity', 'avg_score': 'Performance' };
  const data = Object.entries(result.feature_importance).map(([name, value]) => ({
    name: labelMap[name] || name.replaceAll('_', ' '),
    value
  })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 5);

  return (
    <div className="bg-white p-10 rounded-[3rem] border border-slate-100 shadow-xl h-80 overflow-hidden relative">
      <div className="flex justify-between items-center mb-10">
        <h4 className="text-[11px] font-black uppercase text-slate-400 tracking-[0.3em] flex items-center gap-3"><Activity size={18} className="text-blue-500" /> Decision Drivers</h4>
        <span className="text-[9px] font-bold text-slate-300 uppercase underline decoration-blue-100 decoration-4 italic">Green raises · Red lowers pass estimate</span>
      </div>
      <div className="h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
            <XAxis type="number" hide />
            <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 9, fontWeight: 900, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
            <Tooltip />
            <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={18}>
              {data.map((entry, index) => <Cell key={index} fill={entry.value > 0 ? '#10b981' : '#f43f5e'} />)}
            </Bar>
            <ReferenceLine x={0} stroke="#94a3b8" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default XAIChart;
