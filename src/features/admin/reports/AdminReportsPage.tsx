import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3, Download, FileSpreadsheet, Calendar, TrendingUp,
  Users, Building2, Cpu, Bot, Send, Sparkles, Clock, Target,
  Briefcase, ChevronDown, Info, Loader2, AlertCircle
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  LineChart, Line, AreaChart, Area, Cell, PieChart, Pie
} from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// ─── Animations ────────────────────────────────────────────────────────────────
const pageVariants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.06 } } };
const itemVariants = { hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0, transition: { duration: 0.4 } } };

// ─── Types ─────────────────────────────────────────────────────────────────────
interface OverviewData {
  totalPlacements: number;
  avgTimeToFill: number | null;
  pipelineConversion: number;
  openRequisitions: number;
}

interface TAComparisonRow {
  rank: number;
  user_id: number;
  name: string;
  submissions: number;
  placements: number;
  conversionRate: number;
  score: number;
}

interface ClientHiringRow {
  client_id: number;
  client: string;
  hires: number;
  active: boolean;
}

interface FunnelRow {
  stage: string;
  count: number;
  pct: number;
}

interface TrendRow {
  month: string;
  requirements: number;
  submissions: number;
  placements: number;
  velocity: number | null;
}

interface AIReportQueryResponse {
  success: boolean;
  data: { answer: string; scope: string };
}

// ─── Demo-only data (Agent Efficiency tab — no backend exists for this yet) ────
const agentActionsTimeline = [
  { day: 'Mon', actions: 42 }, { day: 'Tue', actions: 56 }, { day: 'Wed', actions: 38 },
  { day: 'Thu', actions: 64 }, { day: 'Fri', actions: 47 }, { day: 'Sat', actions: 12 }, { day: 'Sun', actions: 8 },
];
const agentAccuracy = [
  { agent: 'JR Drafter', accuracy: 94, processed: 156 },
  { agent: 'Screener', accuracy: 89, processed: 342 },
  { agent: 'Pipeline Tracker', accuracy: 97, processed: 890 },
  { agent: 'Report Generator', accuracy: 100, processed: 48 },
];
const suggestedPrompts = [
  'What is our placement rate this quarter?',
  'Which TA has the best conversion rate?',
  'Compare client hiring volumes',
  'What are the top pipeline bottlenecks?',
];

// ─── Sub-Components ────────────────────────────────────────────────────────────
function GlassCard({ title, icon, action, children, className = '' }: { title?: string; icon?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl overflow-hidden ${className}`}>
      {title && (
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <div className="flex items-center gap-2">
            {icon && <span className="text-[#6366f1]">{icon}</span>}
            <h3 className="text-sm font-semibold text-[#fafafa]">{title}</h3>
          </div>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

function MetricCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <motion.div variants={itemVariants} className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="p-2 rounded-lg" style={{ backgroundColor: `${color}15` }}>{icon}</div>
      </div>
      <p className="text-2xl font-bold text-[#fafafa]">{value}</p>
      <p className="text-xs text-[#a1a1aa] mt-1">{label}</p>
    </motion.div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`px-4 py-2 text-sm font-medium rounded-lg transition-all whitespace-nowrap ${active ? 'bg-[#6366f1] text-white' : 'text-[#a1a1aa] hover:text-[#fafafa] hover:bg-white/5'}`}>
      {children}
    </button>
  );
}

function ExportButton() {
  return (
    <button className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg bg-white/5 text-[#a1a1aa] hover:text-[#fafafa] hover:bg-white/10 transition-colors">
      <FileSpreadsheet size={12} /> Export
    </button>
  );
}

function DemoBadge() {
  return (
    <span className="flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
      <Info size={10} /> Demo data — not wired to backend yet
    </span>
  );
}

function EmptyState({ label }: { label: string }) {
  return <div className="py-12 text-center text-sm text-[#52525b]">{label}</div>;
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#18181f] border border-white/10 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-xs text-[#a1a1aa] mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <p key={i} className="text-sm font-medium" style={{ color: p.color }}>{p.name}: {p.value}</p>
      ))}
    </div>
  );
}

const funnelColors = ['#6366f1', '#818cf8', '#a78bfa', '#22c55e', '#f59e0b', '#10b981'];

// ─── Main Component ────────────────────────────────────────────────────────────
export default function AdminReportsPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [dateRange, setDateRange] = useState('last-6-months');
  const [aiQuery, setAiQuery] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [isQuerying, setIsQuerying] = useState(false);

  const tabs = ['Overview', 'TA Performance', 'Client Activity', 'Pipeline', 'Agent Efficiency'];

  const monthsForRange = dateRange === 'last-30-days' ? 1 : dateRange === 'last-3-months' ? 3 : dateRange === 'this-year' ? 12 : 6;

  const { data: overview, isLoading: overviewLoading } = useQuery<{ success: boolean; data: OverviewData }>({
    queryKey: ['reports-overview'],
    queryFn: () => api.get('/reports/overview'),
  });

  const { data: taData, isLoading: taLoading } = useQuery<{ success: boolean; data: TAComparisonRow[] }>({
    queryKey: ['reports-ta-comparison'],
    queryFn: () => api.get('/reports/ta-comparison'),
    enabled: activeTab === 'ta-performance',
  });

  const { data: clientData, isLoading: clientLoading } = useQuery<{ success: boolean; data: ClientHiringRow[] }>({
    queryKey: ['reports-client-hiring'],
    queryFn: () => api.get('/reports/client-hiring'),
    enabled: activeTab === 'client-activity',
  });

  const { data: funnelData, isLoading: funnelLoading } = useQuery<{ success: boolean; data: FunnelRow[] }>({
    queryKey: ['reports-pipeline-funnel'],
    queryFn: () => api.get('/reports/pipeline-funnel'),
    enabled: activeTab === 'pipeline',
  });

  const { data: trendsData, isLoading: trendsLoading } = useQuery<{ success: boolean; data: TrendRow[]; note?: string }>({
    queryKey: ['reports-trends', monthsForRange],
    queryFn: () => api.get(`/reports/trends?months=${monthsForRange}`),
    enabled: activeTab === 'overview',
  });

  const ov = overview?.data;
  const trends = trendsData?.data ?? [];
  const taRows = taData?.data ?? [];
  const clientRows = clientData?.data ?? [];
  const funnelRows = funnelData?.data ?? [];

  const activeClients = clientRows.filter(c => c.active);
  const inactiveClients = clientRows.filter(c => !c.active);
  const maxHires = Math.max(1, ...clientRows.map(c => c.hires));
  const funnelMax = funnelRows[0]?.count ?? 0;

  const handleAiQuery = async () => {
    if (!aiQuery.trim()) return;
    setIsQuerying(true);
    setAiError(null);
    setAiResponse('');
    try {
      const res = await api.post<AIReportQueryResponse>('/ai/report-query', { question: aiQuery });
      setAiResponse(res.data.answer);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to get an answer from the AI');
    } finally {
      setIsQuerying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] p-6">
      <motion.div variants={pageVariants} initial="hidden" animate="visible" className="max-w-[1600px] mx-auto space-y-6">
        {/* Header */}
        <motion.div variants={itemVariants} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#fafafa] flex items-center gap-3">
              <div className="p-2 bg-[#6366f1]/10 rounded-lg"><BarChart3 size={22} className="text-[#6366f1]" /></div>
              Reports
            </h1>
            <p className="text-sm text-[#a1a1aa] mt-1">Comprehensive recruitment analytics and insights</p>
          </div>
          <div className="flex gap-3">
            <button className="flex items-center gap-2 px-4 py-2.5 bg-white/5 border border-white/10 text-[#a1a1aa] hover:text-[#fafafa] text-sm rounded-lg hover:bg-white/10 transition-colors">
              <Download size={16} /> Export All
            </button>
          </div>
        </motion.div>

        {/* Date Range */}
        <motion.div variants={itemVariants} className="flex items-center gap-3">
          <Calendar size={16} className="text-[#a1a1aa]" />
          <div className="relative">
            <select value={dateRange} onChange={e => setDateRange(e.target.value)}
              className="appearance-none px-3 py-2 pr-8 text-sm bg-white/5 border border-white/10 rounded-lg text-[#fafafa] focus:outline-none focus:border-[#6366f1]/50 cursor-pointer">
              <option value="last-30-days" className="bg-[#0f0f14]">Last 30 Days</option>
              <option value="last-3-months" className="bg-[#0f0f14]">Last 3 Months</option>
              <option value="last-6-months" className="bg-[#0f0f14]">Last 6 Months</option>
              <option value="this-year" className="bg-[#0f0f14]">This Year</option>
            </select>
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#a1a1aa] pointer-events-none" />
          </div>
        </motion.div>

        {/* Tabs */}
        <motion.div variants={itemVariants} className="flex gap-1 bg-white/[0.02] border border-white/5 rounded-xl p-1.5 overflow-x-auto">
          {tabs.map(tab => (
            <TabButton key={tab} active={activeTab === tab.toLowerCase().replace(/ /g, '-')} onClick={() => setActiveTab(tab.toLowerCase().replace(/ /g, '-'))}>
              {tab}
            </TabButton>
          ))}
        </motion.div>

        {/* Tab Content */}
        <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>

          {/* ── Overview Tab ───────────────────────────────────────────── */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {overviewLoading ? (
                <EmptyState label="Loading overview..." />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricCard icon={<Target size={18} className="text-[#6366f1]" />} label="Total Placements" value={String(ov?.totalPlacements ?? 0)} color="#6366f1" />
                  <MetricCard icon={<Clock size={18} className="text-[#f59e0b]" />} label="Avg Time to Fill" value={ov?.avgTimeToFill != null ? `${ov.avgTimeToFill} days` : '—'} color="#f59e0b" />
                  <MetricCard icon={<TrendingUp size={18} className="text-[#22c55e]" />} label="Pipeline Conversion" value={`${ov?.pipelineConversion ?? 0}%`} color="#22c55e" />
                  <MetricCard icon={<Briefcase size={18} className="text-[#a78bfa]" />} label="Open Requisitions" value={String(ov?.openRequisitions ?? 0)} color="#a78bfa" />
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <GlassCard title="Monthly Placements" icon={<BarChart3 size={16} />} action={<ExportButton />}>
                  {trendsLoading ? <EmptyState label="Loading..." /> : trends.length === 0 ? <EmptyState label="No data for this period yet" /> : (
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={trends} barSize={32}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="placements" name="Placements" fill="#6366f1" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </GlassCard>

                <GlassCard title="Requirements vs Submissions vs Placements" icon={<TrendingUp size={16} />} action={<ExportButton />}>
                  {trendsLoading ? <EmptyState label="Loading..." /> : trends.length === 0 ? <EmptyState label="No data for this period yet" /> : (
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={trends} barSize={16}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="requirements" name="Requirements" fill="#a78bfa" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="submissions" name="Submissions" fill="#6366f1" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="placements" name="Placements" fill="#22c55e" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </GlassCard>
              </div>

              <GlassCard title="Hiring Velocity (Avg Days to Fill)" icon={<TrendingUp size={16} />} action={<ExportButton />}>
                {trendsLoading ? <EmptyState label="Loading..." /> : trends.every(t => t.velocity == null) ? (
                  <EmptyState label="No closed requisitions with fill-time data yet" />
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={trends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomTooltip />} />
                      <Line type="monotone" dataKey="velocity" name="Days to Fill" stroke="#f59e0b" strokeWidth={2.5} dot={{ fill: '#f59e0b', r: 4 }} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </GlassCard>

              {trendsData?.note && (
                <p className="text-xs text-[#52525b] flex items-center gap-1.5"><Info size={12} /> {trendsData.note}</p>
              )}
            </div>
          )}

          {/* ── TA Performance Tab ─────────────────────────────────────── */}
          {activeTab === 'ta-performance' && (
            <div className="space-y-6">
              <GlassCard title="TA Comparison" icon={<Users size={16} />} action={<ExportButton />}>
                {taLoading ? <EmptyState label="Loading..." /> : taRows.length === 0 ? <EmptyState label="No TAs found" /> : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-white/5">
                          {['Rank', 'Name', 'Placements', 'Submissions', 'Conversion %', 'Score'].map(h => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-medium text-[#52525b] uppercase tracking-wider">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {taRows.map((ta) => (
                          <tr key={ta.user_id} className="border-b border-white/[0.03] hover:bg-white/[0.03] transition-colors">
                            <td className="px-4 py-3">
                              <span className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-bold ${
                                ta.rank === 1 ? 'bg-yellow-500/15 text-yellow-400' : ta.rank === 2 ? 'bg-zinc-400/15 text-zinc-400' : ta.rank === 3 ? 'bg-amber-700/15 text-amber-600' : 'bg-white/5 text-[#52525b]'
                              }`}>{ta.rank}</span>
                            </td>
                            <td className="px-4 py-3 text-sm font-medium text-[#fafafa]">{ta.name}</td>
                            <td className="px-4 py-3 text-sm text-[#22c55e] font-medium">{ta.placements}</td>
                            <td className="px-4 py-3 text-sm text-[#a1a1aa]">{ta.submissions}</td>
                            <td className="px-4 py-3 text-sm text-[#6366f1]">{ta.conversionRate}%</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-1.5 bg-white/5 rounded-full overflow-hidden">
                                  <div className="h-full rounded-full bg-[#6366f1]" style={{ width: `${ta.score}%` }} />
                                </div>
                                <span className="text-sm font-medium text-[#fafafa]">{ta.score}</span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </GlassCard>

              {taRows.length > 0 && (
                <GlassCard title="Placements by TA" icon={<BarChart3 size={16} />} action={<ExportButton />}>
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={taRows} barSize={32} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                      <XAxis type="number" tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <YAxis dataKey="name" type="category" tick={{ fill: '#a1a1aa', fontSize: 11 }} axisLine={false} tickLine={false} width={80} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="placements" name="Placements" fill="#6366f1" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </GlassCard>
              )}
            </div>
          )}

          {/* ── Client Activity Tab ────────────────────────────────────── */}
          {activeTab === 'client-activity' && (
            <div className="space-y-6">
              <GlassCard title="Client Hiring Metrics" icon={<Building2 size={16} />} action={<ExportButton />}>
                {clientLoading ? <EmptyState label="Loading..." /> : clientRows.length === 0 ? <EmptyState label="No clients found" /> : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={clientRows} barSize={36}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                      <XAxis dataKey="client" tick={{ fill: '#a1a1aa', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="hires" name="Hires" radius={[4, 4, 0, 0]}>
                        {clientRows.map((entry, i) => (
                          <Cell key={i} fill={entry.active ? '#6366f1' : '#27272a'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </GlassCard>

              {clientRows.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <GlassCard className="p-5">
                    <h3 className="text-sm font-semibold text-[#fafafa] mb-4">Active vs Inactive Clients</h3>
                    <div className="flex items-center gap-8">
                      <ResponsiveContainer width={120} height={120}>
                        <PieChart>
                          <Pie data={[
                            { name: 'Active', value: activeClients.length },
                            { name: 'Inactive', value: inactiveClients.length },
                          ]} cx="50%" cy="50%" innerRadius={35} outerRadius={55} paddingAngle={4} dataKey="value">
                            <Cell fill="#6366f1" />
                            <Cell fill="#27272a" />
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-[#6366f1]" />
                          <span className="text-sm text-[#a1a1aa]">Active: {activeClients.length}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-[#27272a]" />
                          <span className="text-sm text-[#a1a1aa]">Inactive: {inactiveClients.length}</span>
                        </div>
                      </div>
                    </div>
                  </GlassCard>

                  <GlassCard className="p-5">
                    <h3 className="text-sm font-semibold text-[#fafafa] mb-4">Top Hiring Clients</h3>
                    <div className="space-y-3">
                      {activeClients.sort((a, b) => b.hires - a.hires).slice(0, 4).map((c, i) => (
                        <div key={c.client_id} className="flex items-center gap-3">
                          <span className="text-xs text-[#52525b] w-4">{i + 1}.</span>
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm text-[#fafafa]">{c.client}</span>
                              <span className="text-sm font-medium text-[#6366f1]">{c.hires}</span>
                            </div>
                            <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                              <div className="h-full rounded-full bg-[#6366f1]" style={{ width: `${(c.hires / maxHires) * 100}%` }} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </GlassCard>
                </div>
              )}
            </div>
          )}

          {/* ── Pipeline Tab ───────────────────────────────────────────── */}
          {activeTab === 'pipeline' && (
            <div className="space-y-6">
              <GlassCard title="Conversion Funnel" icon={<TrendingUp size={16} />} action={<ExportButton />}>
                {funnelLoading ? <EmptyState label="Loading..." /> : funnelMax === 0 ? <EmptyState label="No candidates in the pipeline yet" /> : (
                  <div className="space-y-3">
                    {funnelRows.map((item, i) => (
                      <div key={item.stage} className="flex items-center gap-3">
                        <span className="text-xs text-[#a1a1aa] w-24 text-right shrink-0">{item.stage}</span>
                        <div className="flex-1 relative h-9">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(item.pct, item.count > 0 ? 8 : 0)}%` }}
                            transition={{ duration: 0.8, delay: i * 0.1 }}
                            className="absolute inset-y-0 left-0 rounded-md flex items-center justify-between px-3"
                            style={{ backgroundColor: funnelColors[i], minWidth: item.count > 0 ? '60px' : '0px' }}
                          >
                            {item.count > 0 && (
                              <>
                                <span className="text-xs font-semibold text-white">{item.count}</span>
                                <span className="text-[10px] text-white/70">{item.pct}%</span>
                              </>
                            )}
                          </motion.div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>

              <GlassCard title="Stage Duration Analysis" icon={<Clock size={16} />}>
                <div className="py-6 text-center space-y-2">
                  <Info size={20} className="mx-auto text-[#52525b]" />
                  <p className="text-sm text-[#a1a1aa]">Not available yet</p>
                  <p className="text-xs text-[#52525b] max-w-md mx-auto">
                    Calculating average time between pipeline stages requires tracking when each transition happens.
                    That data isn't captured in the schema yet — this chart will populate once stage-transition timestamps are added.
                  </p>
                </div>
              </GlassCard>
            </div>
          )}

          {/* ── Agent Efficiency Tab ───────────────────────────────────── */}
          {activeTab === 'agent-efficiency' && (
            <div className="space-y-6">
              <div className="flex justify-end"><DemoBadge /></div>

              <GlassCard title="Agent Actions Over Time" icon={<Bot size={16} />} action={<ExportButton />}>
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={agentActionsTimeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis dataKey="day" tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#a1a1aa', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area type="monotone" dataKey="actions" name="Actions" fill="#a78bfa" fillOpacity={0.15} stroke="#a78bfa" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </GlassCard>

              <GlassCard title="Agent Accuracy & Processing" icon={<Cpu size={16} />} action={<ExportButton />}>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {agentAccuracy.map(agent => (
                    <div key={agent.agent} className="p-4 rounded-xl bg-white/[0.03] border border-white/5">
                      <p className="text-sm font-medium text-[#fafafa] mb-3">{agent.agent}</p>
                      <div className="space-y-2">
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-[#52525b]">Accuracy</span>
                            <span className="text-[#22c55e] font-medium">{agent.accuracy}%</span>
                          </div>
                          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-[#22c55e]" style={{ width: `${agent.accuracy}%` }} />
                          </div>
                        </div>
                        <p className="text-xs text-[#52525b]">{agent.processed} items processed</p>
                      </div>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </div>
          )}
        </motion.div>

        {/* ── AI Report Query Section ────────────────────────────────── */}
        <motion.div variants={itemVariants}>
          <GlassCard className="overflow-hidden">
            <div className="px-5 py-4 border-b border-white/5 bg-gradient-to-r from-[#6366f1]/5 to-[#a78bfa]/5 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-[#a78bfa]" />
                  <h3 className="text-sm font-semibold text-[#fafafa]">AI Report Query</h3>
                </div>
                <p className="text-xs text-[#52525b] mt-1">Ask anything about your recruitment data — powered by Gemini, answers only from real data</p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                {suggestedPrompts.map(prompt => (
                  <button
                    key={prompt}
                    onClick={() => setAiQuery(prompt)}
                    className="px-3 py-1.5 text-xs rounded-full bg-[#6366f1]/5 border border-[#6366f1]/10 text-[#818cf8] hover:bg-[#6366f1]/10 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <div className="flex gap-3">
                <input
                  value={aiQuery}
                  onChange={e => setAiQuery(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAiQuery()}
                  placeholder="Ask anything about your recruitment data..."
                  className="flex-1 px-4 py-3 text-sm bg-white/5 border border-white/10 rounded-lg text-[#fafafa] placeholder:text-[#52525b] focus:outline-none focus:border-[#6366f1]/50 transition-all"
                />
                <button onClick={handleAiQuery} disabled={!aiQuery.trim() || isQuerying} className="px-4 py-3 bg-[#6366f1] hover:bg-[#818cf8] text-white rounded-lg transition-colors disabled:opacity-30">
                  {isQuerying ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </div>

              {aiError && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/10 text-xs text-red-400">
                  <AlertCircle size={14} className="shrink-0" /> {aiError}
                </div>
              )}

              {aiResponse && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 rounded-xl bg-[#a78bfa]/5 border border-[#a78bfa]/10"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Bot size={14} className="text-[#a78bfa]" />
                    <span className="text-xs font-medium text-[#a78bfa]">AI Analysis</span>
                  </div>
                  <p className="text-sm text-[#a1a1aa] leading-relaxed whitespace-pre-line">{aiResponse}</p>
                </motion.div>
              )}
            </div>
          </GlassCard>
        </motion.div>
      </motion.div>
    </div>
  );
}