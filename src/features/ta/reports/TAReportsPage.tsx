import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3, TrendingUp, Users, Clock, Sparkles, Download,
  Send, Building2, ArrowUpRight, ArrowDownRight, AlertCircle, Loader2
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from 'recharts';
import { useReportsData } from '@/hooks/useReports';
import { api } from '@/lib/api';

const funnelColors = ['#6366f1', '#8b5cf6', '#a78bfa', '#f59e0b', '#22c55e', '#10b981'];

const suggestedQueries = [
  'My placement ratio this month',
  'Which JRs have stalled?',
  'Top candidates for Frontend Lead',
  'Client-wise hiring velocity',
  'Compare my Q1 vs Q2 performance',
];

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.4 } } };

interface AIReportQueryResponse {
  success: boolean;
  data: { answer: string; scope: string };
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload) return null;
  return (
    <div className="rounded-lg border border-blue-100 dark:border-white/10 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl px-3 py-2 shadow-xl">
      <p className="text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">{label}</p>
      {payload.map((entry: any, i: number) => (
        <p key={i} className="text-xs" style={{ color: entry.color }}>
          {entry.name}: <span className="font-semibold">{entry.value}</span>
        </p>
      ))}
    </div>
  );
};

export default function TAReportsPage() {
  const [aiQuery, setAiQuery] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isQuerying, setIsQuerying] = useState(false);

  const { isLoading, funnelData, monthlyPlacements, clientMetrics, summary } = useReportsData();

  const handleAiQuery = async () => {
    if (!aiQuery.trim()) return;
    setIsQuerying(true);
    setAiError(null);
    setAiResponse(null);
    try {
      const res = await api.post<AIReportQueryResponse>('/ai/report-query', { question: aiQuery });
      setAiResponse(res.data.answer);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to get an answer from the AI');
    } finally {
      setIsQuerying(false);
    }
  };

  const performanceMetrics = [
    { label: 'Total Candidates', value: String(summary.totalCandidates), trend: +12, icon: Users, color: '#22c55e' },
    { label: 'Open JRs', value: String(summary.openJRs), trend: +5, icon: Clock, color: '#f59e0b' },
    { label: 'Conversion Rate', value: `${summary.conversionRate}%`, trend: +5, icon: TrendingUp, color: '#6366f1' },
    { label: 'Active Pipeline', value: String(summary.activePipeline), trend: +15, icon: BarChart3, color: '#a78bfa' },
  ];

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      <motion.div variants={item} className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">My Reports</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-500 mt-1">Personal performance metrics and insights</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 rounded-lg border border-blue-100 dark:border-white/10 bg-blue-50 dark:bg-white/5 text-sm text-slate-700 dark:text-zinc-300 hover:bg-blue-100 dark:hover:bg-white/10 transition-all">
          <Download className="w-4 h-4" /> Export All
        </button>
      </motion.div>

      {/* AI Query */}
      <motion.div variants={item} className="rounded-xl border border-purple-200 dark:border-purple-500/10 bg-purple-50/40 dark:bg-purple-500/[0.02] backdrop-blur-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400" />
            <h3 className="text-sm font-semibold text-purple-600 dark:text-purple-400">AI Report Query</h3>
          </div>
          <span className="text-[9px] text-slate-400 dark:text-zinc-500">Powered by Gemini · answers only from your real data</span>
        </div>
        <div className="flex gap-2 mb-3">
          <input
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAiQuery()}
            placeholder="Ask anything about your recruitment data..."
            className="flex-1 px-4 py-2.5 rounded-lg bg-white dark:bg-white/5 border border-purple-200 dark:border-purple-500/20 text-sm text-slate-900 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:border-purple-500 focus:outline-none"
          />
          <button onClick={handleAiQuery} disabled={!aiQuery.trim() || isQuerying} className="px-4 py-2.5 rounded-lg bg-purple-600 text-white hover:bg-purple-500 disabled:opacity-30 transition-all">
            {isQuerying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex gap-2 flex-wrap mb-3">
          {suggestedQueries.map((q) => (
            <button key={q} onClick={() => setAiQuery(q)} className="text-[10px] px-2.5 py-1 rounded-full border border-purple-200 dark:border-purple-500/20 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-500/10 transition-colors">{q}</button>
          ))}
        </div>
        {isQuerying && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-purple-100/50 dark:bg-purple-500/5 border border-purple-200 dark:border-purple-500/10">
            <div className="flex gap-1">
              <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:0ms]" />
              <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:300ms]" />
            </div>
            <span className="text-xs text-purple-600 dark:text-purple-400">Analyzing your data...</span>
          </div>
        )}
        {aiError && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-500/5 border border-red-200 dark:border-red-500/10 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {aiError}
          </div>
        )}
        {aiResponse && (
          <div className="p-4 rounded-lg bg-white dark:bg-white/[0.03] border border-purple-200 dark:border-purple-500/10">
            <pre className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap font-sans">{aiResponse}</pre>
          </div>
        )}
      </motion.div>

      {/* Metrics */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <div key={i} className="h-28 rounded-xl bg-blue-50 dark:bg-white/[0.03] animate-pulse border border-blue-100 dark:border-white/[0.06]" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {performanceMetrics.map((m) => {
            const Icon = m.icon;
            const isPositive = m.trend > 0;
            return (
              <motion.div key={m.label} variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5 hover:border-blue-200 dark:hover:border-white/[0.12] transition-all">
                <div className="flex items-start justify-between mb-3">
                  <div className="p-2.5 rounded-lg" style={{ backgroundColor: `${m.color}15` }}>
                    <Icon className="w-5 h-5" style={{ color: m.color }} />
                  </div>
                  <div className={`flex items-center gap-0.5 text-xs font-medium ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {isPositive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                    {Math.abs(m.trend)}%
                  </div>
                </div>
                <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mb-1">{m.value}</p>
                <p className="text-xs text-slate-500 dark:text-zinc-500">{m.label}</p>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">Candidates Added by Month</h3>
            <button className="text-xs text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300 flex items-center gap-1"><Download className="w-3 h-3" /> CSV</button>
          </div>
          <div className="h-56">
            {isLoading ? <div className="h-full bg-blue-50 dark:bg-white/[0.02] rounded-lg animate-pulse" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyPlacements} barSize={32}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} className="dark:stroke-[#27272a]" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="value" name="Candidates" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">Pipeline Conversion Funnel</h3>
            <button className="text-xs text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300 flex items-center gap-1"><Download className="w-3 h-3" /> CSV</button>
          </div>
          {isLoading ? <div className="h-48 bg-blue-50 dark:bg-white/[0.02] rounded-lg animate-pulse" /> : (
            <div className="space-y-3">
              {funnelData.map((stage, i) => (
                <div key={stage.stage} className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 dark:text-zinc-500 w-20 text-right shrink-0">{stage.stage}</span>
                  <div className="flex-1 h-7 bg-blue-50 dark:bg-white/[0.03] rounded-lg overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(stage.pct, 2)}%` }}
                      transition={{ duration: 0.8, delay: i * 0.1 }}
                      className="h-full rounded-lg flex items-center justify-end pr-2"
                      style={{ backgroundColor: funnelColors[i] }}
                    >
                      <span className="text-[10px] font-bold text-white">{stage.count}</span>
                    </motion.div>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-zinc-500 w-10 shrink-0">{stage.pct}%</span>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {/* Client Activity Table */}
      <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-blue-100 dark:border-white/[0.06]">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-500 dark:text-indigo-400" /> Client Activity
          </h3>
          <button className="text-xs text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300 flex items-center gap-1"><Download className="w-3 h-3" /> Export</button>
        </div>
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-slate-400 dark:text-zinc-500">Loading...</div>
          ) : clientMetrics.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400 dark:text-zinc-500">No client data yet</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-blue-100 dark:border-white/[0.06]">
                  {['Client', 'Open JRs', 'Submissions', 'Placements', 'Status'].map(h => (
                    <th key={h} className="text-left text-xs font-medium text-slate-500 dark:text-zinc-500 px-5 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {clientMetrics.map((c) => (
                  <tr key={c.client} className="border-b border-blue-50 dark:border-white/[0.03] hover:bg-blue-50/50 dark:hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-3 text-sm font-medium text-slate-800 dark:text-zinc-200">{c.client}</td>
                    <td className="px-5 py-3 text-sm text-slate-500 dark:text-zinc-400">{c.openJRs}</td>
                    <td className="px-5 py-3 text-sm text-slate-500 dark:text-zinc-400">{c.submissions}</td>
                    <td className="px-5 py-3 text-sm font-medium text-emerald-600 dark:text-emerald-400">{c.placements}</td>
                    <td className="px-5 py-3">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${c.status === 'active' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-slate-200/60 dark:bg-zinc-500/10 text-slate-500 dark:text-zinc-500'}`}>
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}