import { motion } from 'framer-motion';
import {
  Users, Briefcase, Calendar, TrendingUp,
  Bot, Clock, CheckCircle2, Sparkles,
  UserCheck, Info
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '../../../store/authStore';

// ── Types ──────────────────────────────────────────────────

interface OverviewData {
  activeClients: number;
  openJRs: number;
  candidatesInPipeline: number;
  interviewsThisWeek: number;
}

interface PerformanceRow {
  month: string;
  placements: number;
}

interface PipelineRow {
  stage: string;
  count: number;
}

interface UpcomingInterview {
  stage_id: number;
  round_name: string;
  scheduled_at: string;
  stage_status: string;
  candidate_name: string;
  jr_title: string | null;
  client_name: string | null;
}

interface ActivityRow {
  log_id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  created_at: string;
}

// ── Demo-only data (no approval workflow or AI agent system exists yet) ────
const approvalTasks = [
  { id: 1, type: 'Review JR', title: 'Senior Frontend Engineer - TechVista', agent: 'JR Drafter', urgency: 'high', time: '10 min ago' },
  { id: 2, type: 'Review Shortlist', title: '8 candidates for Backend Lead - Nexus', agent: 'Screener', urgency: 'medium', time: '1 hr ago' },
];
const aiInsights = [
  { id: 1, text: 'Candidates stalled in a stage for several days may need a follow-up.', type: 'warning', action: 'View Pipeline' },
  { id: 2, text: 'Your placement activity is trending — check the performance chart above.', type: 'success', action: null },
];

const pieColors = ['#6366f1', '#8b5cf6', '#a78bfa', '#f59e0b', '#22c55e', '#10b981'];

// ── Components ─────────────────────────────────────────────

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.4 } } };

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

function DemoBadge() {
  return (
    <span className="flex items-center gap-1 px-2 py-0.5 text-[9px] font-medium rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
      <Info size={9} /> Demo
    </span>
  );
}

function timeAgo(dateStr: string) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? 's' : ''} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

function activityLabel(row: ActivityRow) {
  const actionMap: Record<string, string> = {
    create: 'Created', update: 'Updated', delete: 'Deleted', cancel: 'Cancelled',
  };
  const verb = actionMap[row.action.toLowerCase()] || row.action;
  return `${verb} ${row.entity_type}${row.entity_id ? ` #${row.entity_id}` : ''}`;
}

// ── Main Page ──────────────────────────────────────────────

export default function TADashboardPage() {
  const user = useAuthStore((s) => s.user);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.name?.split(' ')[0] ?? 'there';

  const { data: overview, isLoading: overviewLoading } = useQuery<{ success: boolean; data: OverviewData }>({
    queryKey: ['ta-dashboard-overview'],
    queryFn: () => api.get('/dashboard/ta/overview'),
  });

  const { data: perfData, isLoading: perfLoading } = useQuery<{ success: boolean; data: PerformanceRow[]; note?: string }>({
    queryKey: ['ta-dashboard-performance'],
    queryFn: () => api.get('/dashboard/ta/performance'),
  });

  const { data: pipelineData, isLoading: pipelineLoading } = useQuery<{ success: boolean; data: PipelineRow[] }>({
    queryKey: ['ta-dashboard-pipeline'],
    queryFn: () => api.get('/dashboard/ta/pipeline'),
  });

  const { data: upcomingData, isLoading: upcomingLoading } = useQuery<{ success: boolean; data: UpcomingInterview[] }>({
    queryKey: ['ta-dashboard-upcoming'],
    queryFn: () => api.get('/dashboard/ta/upcoming-interviews?limit=4'),
  });

  const { data: activityData, isLoading: activityLoading } = useQuery<{ success: boolean; data: ActivityRow[] }>({
    queryKey: ['ta-dashboard-activity'],
    queryFn: () => api.get('/dashboard/ta/recent-activity?limit=5'),
  });

  const ov = overview?.data;
  const performance = perfData?.data ?? [];
  const pipeline = pipelineData?.data ?? [];
  const upcoming = upcomingData?.data ?? [];
  const activity = activityData?.data ?? [];

  const metrics = [
    { label: 'My Active Clients', value: ov?.activeClients ?? 0, icon: Users, color: '#6366f1' },
    { label: 'Open JRs', value: ov?.openJRs ?? 0, icon: Briefcase, color: '#a78bfa' },
    { label: 'Candidates in Pipeline', value: ov?.candidatesInPipeline ?? 0, icon: UserCheck, color: '#3b82f6' },
    { label: 'Interviews This Week', value: ov?.interviewsThisWeek ?? 0, icon: Calendar, color: '#f59e0b' },
  ];

  const funnelPieData = pipeline
    .filter(p => p.count > 0)
    .map((p, i) => ({ name: p.stage, value: p.count, fill: pieColors[i % pieColors.length] }));

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      {/* Welcome */}
      <motion.div variants={item} className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">{greeting}, {firstName} 👋</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-500 mt-1">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
          </p>
        </div>
      </motion.div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <motion.div key={m.label} variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5 hover:border-blue-200 dark:hover:border-white/[0.12] transition-all group">
              <div className="flex items-start justify-between mb-3">
                <div className="p-2.5 rounded-lg" style={{ backgroundColor: `${m.color}15` }}>
                  <Icon className="w-5 h-5" style={{ color: m.color }} />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mb-1">{overviewLoading ? '—' : m.value}</p>
              <p className="text-xs text-slate-500 dark:text-zinc-500">{m.label}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Pipeline Snapshot + Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200 mb-4">Pipeline Snapshot</h3>
          {pipelineLoading ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-zinc-600">Loading...</div>
          ) : pipeline.every(p => p.count === 0) ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-zinc-600">No candidates assigned yet</div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pipeline} layout="vertical" barSize={16}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} className="dark:stroke-[#27272a]" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis dataKey="stage" type="category" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={80} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Candidates" radius={[0, 6, 6, 0]}>
                    {pipeline.map((_, i) => (
                      <Cell key={i} fill={pieColors[i % pieColors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.div>

        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200 mb-4">My Performance</h3>
          {perfLoading ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-zinc-600">Loading...</div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={performance}>
                  <defs>
                    <linearGradient id="gradPerf" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} className="dark:stroke-[#27272a]" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="placements" name="Placements" stroke="#6366f1" fill="url(#gradPerf)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          {perfData?.note && <p className="text-[10px] text-slate-400 dark:text-zinc-600 mt-2 flex items-center gap-1"><Info size={10} /> {perfData.note}</p>}
        </motion.div>
      </div>

      {/* Tasks + AI Insights + Interviews */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Tasks Requiring Approval — demo */}
        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
              Pending Approvals
            </h3>
            <DemoBadge />
          </div>
          <div className="space-y-2">
            {approvalTasks.map((task) => (
              <div key={task.id} className="p-3 rounded-lg border border-blue-100 dark:border-white/[0.04] bg-blue-50/40 dark:bg-white/[0.02] cursor-default">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${task.urgency === 'high' ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'}`}>
                    {task.type}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-zinc-300">{task.title}</p>
                <div className="flex items-center gap-2 mt-2">
                  <Bot className="w-3 h-3 text-purple-500 dark:text-purple-400" />
                  <span className="text-[10px] text-purple-600 dark:text-purple-400">{task.agent}</span>
                  <span className="text-[10px] text-slate-400 dark:text-zinc-600">· {task.time}</span>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* AI Insights — demo */}
        <motion.div variants={item} className="rounded-xl border border-purple-200 dark:border-purple-500/10 bg-purple-50/40 dark:bg-purple-500/[0.02] backdrop-blur-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400" />
              AI Insights
            </h3>
            <DemoBadge />
          </div>
          <div className="space-y-2">
            {aiInsights.map((insight) => (
              <div key={insight.id} className="p-3 rounded-lg border border-purple-200 dark:border-purple-500/10 bg-white dark:bg-purple-500/[0.03]">
                <div className="flex items-start gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${insight.type === 'warning' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                  <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">{insight.text}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Upcoming Interviews — real */}
        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              Upcoming Interviews
            </h3>
          </div>
          <div className="space-y-2">
            {upcomingLoading ? (
              <p className="text-xs text-slate-400 dark:text-zinc-600 text-center py-6">Loading...</p>
            ) : upcoming.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-zinc-600 text-center py-6">No upcoming interviews scheduled</p>
            ) : upcoming.map((interview) => (
              <div key={interview.stage_id} className="p-3 rounded-lg border border-blue-100 dark:border-white/[0.04] bg-blue-50/40 dark:bg-white/[0.02] hover:bg-blue-50 dark:hover:bg-white/[0.04] transition-colors">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-zinc-200">{interview.candidate_name}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-500 mt-0.5">
                      {interview.jr_title || 'Unknown role'}{interview.client_name ? ` · ${interview.client_name}` : ''}
                    </p>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium">{interview.round_name}</span>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <Clock className="w-3 h-3 text-slate-400 dark:text-zinc-500" />
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                    {new Date(interview.scheduled_at).toLocaleDateString()} · {new Date(interview.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Recent Activity + Candidate Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200 mb-4">Recent Activity</h3>
          <div className="space-y-3">
            {activityLoading ? (
              <p className="text-xs text-slate-400 dark:text-zinc-600 text-center py-6">Loading...</p>
            ) : activity.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-zinc-600 text-center py-6">No activity recorded yet</p>
            ) : activity.map((act) => (
              <div key={act.log_id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-blue-50/60 dark:hover:bg-white/[0.03] transition-colors">
                <div className="p-1.5 rounded-lg shrink-0 mt-0.5 bg-indigo-500/10">
                  <TrendingUp className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                </div>
                <div>
                  <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">{activityLabel(act)}</p>
                  <p className="text-[10px] text-slate-400 dark:text-zinc-600 mt-1">{timeAgo(act.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200 mb-4">Candidate Funnel</h3>
          {pipelineLoading ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400 dark:text-zinc-600">Loading...</div>
          ) : funnelPieData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400 dark:text-zinc-600">No candidates in the pipeline yet</div>
          ) : (
            <>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={funnelPieData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={3} dataKey="value" stroke="none">
                      {funnelPieData.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-3 justify-center mt-2">
                {funnelPieData.map((f) => (
                  <div key={f.name} className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: f.fill }} />
                    <span className="text-[10px] text-slate-500 dark:text-zinc-500">{f.name} ({f.value})</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}