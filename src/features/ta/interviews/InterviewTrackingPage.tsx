import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Calendar, Clock, User, Plus, ChevronRight, X,
  MessageSquare, Loader2, AlertCircle, CalendarDays, Ban
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';

// ── Types ──────────────────────────────────────────────────

interface InterviewStage {
  stage_id: number;
  candidate_id: number;
  jr_id: number;
  round_name: string;
  stage_status: 'pending' | 'scheduled' | 'completed' | 'cancelled';
  scheduled_at: string | null;
  feedback: string | null;
  candidate_name?: string;
  jr_title?: string;
}

interface Candidate {
  candidate_id: number;
  full_name: string;
  jr_id?: number | null;
}

interface JobRequisition {
  jr_id: number;
  jr_title: string;
  client_name?: string;
}

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function toMySQLDateTime(localDateTimeValue: string): string {
  return localDateTimeValue.replace('T', ' ') + ':00';
}

function initials(name: string) {
  return name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
}

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.4 } } };

const statusStyles: Record<string, string> = {
  pending: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400',
  scheduled: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  completed: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
  cancelled: 'bg-red-500/10 text-red-600 dark:text-red-400',
};

// ── Main Page ──────────────────────────────────────────────

export default function InterviewTrackingPage() {
  const { token } = useAuthStore();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'upcoming' | 'completed' | 'calendar'>('upcoming');
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    candidate_id: '',
    jr_id: '',
    round_name: '',
    scheduled_at: '',
    feedback: '',
  });

  const [reschedulingId, setReschedulingId] = useState<number | null>(null);
  const [rescheduleValue, setRescheduleValue] = useState('');

  const [feedbackTargetId, setFeedbackTargetId] = useState<number | null>(null);
  const [feedbackValue, setFeedbackValue] = useState('');

  const [cancelTargetId, setCancelTargetId] = useState<number | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // ── Data fetching ──────────────────────────────────────
  const { data: stages = [], isLoading: stagesLoading, error: stagesError } = useQuery({
    queryKey: ['interview-stages-all'],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/interview-stages?limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Failed to load interviews');
      return data.data as InterviewStage[];
    },
  });

  const { data: candidates = [] } = useQuery({
    queryKey: ['candidates-for-schedule'],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/candidates?limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      return data.success ? (data.data as Candidate[]) : [];
    },
  });

  const { data: jrs = [] } = useQuery({
    queryKey: ['jrs-for-schedule'],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/job-requisitions?limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      return data.success ? (data.data as JobRequisition[]) : [];
    },
  });

  const jrClientMap = useMemo(() => {
    const map: Record<number, string> = {};
    jrs.forEach((jr) => { if (jr.client_name) map[jr.jr_id] = jr.client_name; });
    return map;
  }, [jrs]);

  const upcomingInterviews = useMemo(
    () => stages.filter((s) => s.stage_status === 'pending' || s.stage_status === 'scheduled'),
    [stages]
  );
  const completedInterviews = useMemo(
    () => stages.filter((s) => s.stage_status === 'completed' || s.stage_status === 'cancelled'),
    [stages]
  );
  const upcomingSorted = useMemo(
    () => [...upcomingInterviews].sort((a, b) => (a.scheduled_at || '').localeCompare(b.scheduled_at || '')),
    [upcomingInterviews]
  );

  // ── Mutations ──────────────────────────────────────────
  const scheduleMutation = useMutation({
    mutationFn: async () => {
      if (!scheduleForm.candidate_id || !scheduleForm.jr_id) throw new Error('Candidate and job requisition are required.');
      if (!scheduleForm.round_name.trim()) throw new Error('Round name is required.');

      const res = await fetch(`${BASE_URL}/interview-stages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          candidate_id: Number(scheduleForm.candidate_id),
          jr_id: Number(scheduleForm.jr_id),
          round_name: scheduleForm.round_name.trim(),
          stage_status: 'scheduled',
          scheduled_at: scheduleForm.scheduled_at ? toMySQLDateTime(scheduleForm.scheduled_at) : undefined,
          feedback: scheduleForm.feedback || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to schedule interview');
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['interview-stages-all'] });
      setShowScheduleModal(false);
      setScheduleForm({ candidate_id: '', jr_id: '', round_name: '', scheduled_at: '', feedback: '' });
      setScheduleError(null);
    },
    onError: (err: unknown) => setScheduleError(err instanceof Error ? err.message : 'Failed to schedule interview'),
  });

  const rescheduleMutation = useMutation({
    mutationFn: async ({ id, scheduled_at }: { id: number; scheduled_at: string }) => {
      const res = await fetch(`${BASE_URL}/interview-stages/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ scheduled_at: toMySQLDateTime(scheduled_at) }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to reschedule');
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['interview-stages-all'] });
      setReschedulingId(null);
      setRescheduleValue('');
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: async ({ id, feedback }: { id: number; feedback: string }) => {
      const res = await fetch(`${BASE_URL}/interview-stages/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ feedback, stage_status: 'completed' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to save feedback');
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['interview-stages-all'] });
      setFeedbackTargetId(null);
      setFeedbackValue('');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${BASE_URL}/interview-stages/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        // Surface the exact status so a 403 (permissions) is distinguishable
        // from a 404 or 500 at a glance, instead of failing silently.
        throw new Error(data.message || `Failed to cancel (status ${res.status})`);
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['interview-stages-all'] });
      setCancelTargetId(null);
      setCancelError(null);
    },
    onError: (err: unknown) => {
      setCancelError(err instanceof Error ? err.message : 'Failed to cancel interview');
      setCancelTargetId(null);
    },
  });

  const tabs = [
    { id: 'upcoming' as const, label: 'Upcoming', count: upcomingInterviews.length },
    { id: 'completed' as const, label: 'Completed', count: completedInterviews.length },
    { id: 'calendar' as const, label: 'By Date', count: null },
  ];

  if (stagesLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-5 h-5 animate-spin text-slate-400 dark:text-zinc-500" />
        <span className="ml-2 text-sm text-slate-500 dark:text-zinc-500">Loading interviews...</span>
      </div>
    );
  }

  if (stagesError) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-2">
        <AlertCircle className="w-6 h-6 text-red-500 dark:text-red-400" />
        <p className="text-sm text-red-500 dark:text-red-400">{(stagesError as Error).message}</p>
      </div>
    );
  }

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      {/* Header */}
      <motion.div variants={item} className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">Interview Tracking</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-500 mt-1">Manage and track all interview rounds</p>
        </div>
        <button onClick={() => setShowScheduleModal(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-sm font-semibold hover:from-indigo-500 hover:to-purple-500 transition-all">
          <Plus className="w-4 h-4" /> Schedule Interview
        </button>
      </motion.div>

      {cancelError && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20">
          <span className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" /> {cancelError}
          </span>
          <button onClick={() => setCancelError(null)} className="text-red-400/70 hover:text-red-500 dark:hover:text-red-400">
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      {/* Tabs */}
      <motion.div variants={item} className="flex gap-1 p-1 rounded-xl bg-blue-50 dark:bg-white/[0.03] border border-blue-100 dark:border-white/[0.06] w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === tab.id ? 'bg-white dark:bg-white/[0.08] text-slate-800 dark:text-zinc-200 shadow-sm dark:shadow-none' : 'text-slate-500 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-400'}`}
          >
            {tab.label}
            {tab.count !== null && (
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === tab.id ? 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400' : 'bg-slate-200/60 dark:bg-white/5 text-slate-500 dark:text-zinc-600'}`}>{tab.count}</span>
            )}
          </button>
        ))}
      </motion.div>

      {/* Upcoming */}
      {activeTab === 'upcoming' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {upcomingSorted.length === 0 && (
            <p className="text-sm text-slate-400 dark:text-zinc-500 col-span-2 text-center py-10">No upcoming interviews scheduled.</p>
          )}
          {upcomingSorted.map((interview) => (
            <motion.div key={interview.stage_id} variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5 hover:border-blue-200 dark:hover:border-white/[0.12] transition-all group">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                    <span className="text-xs font-bold text-white">{initials(interview.candidate_name || '?')}</span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-zinc-200">{interview.candidate_name || 'Unknown candidate'}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-500">{interview.jr_title || 'Unknown role'}{jrClientMap[interview.jr_id] ? ` · ${jrClientMap[interview.jr_id]}` : ''}</p>
                  </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  {interview.round_name}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-zinc-400 mb-3">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {interview.scheduled_at ? new Date(interview.scheduled_at).toLocaleDateString() : 'No date set'}
                </span>
                {interview.scheduled_at && (
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(interview.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>

              {reschedulingId === interview.stage_id ? (
                <div className="pt-3 border-t border-blue-100 dark:border-white/[0.04] space-y-2">
                  <input
                    type="datetime-local"
                    value={rescheduleValue}
                    onChange={(e) => setRescheduleValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none [color-scheme:light] dark:[color-scheme:dark]"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => rescheduleValue && rescheduleMutation.mutate({ id: interview.stage_id, scheduled_at: rescheduleValue })}
                      disabled={rescheduleMutation.isPending || !rescheduleValue}
                      className="flex-1 text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-1.5 rounded-lg transition-all disabled:opacity-50"
                    >
                      {rescheduleMutation.isPending ? 'Saving...' : 'Save'}
                    </button>
                    <button onClick={() => setReschedulingId(null)} className="text-xs text-slate-500 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-300 px-2 py-1.5 rounded hover:bg-blue-50 dark:hover:bg-white/5">Cancel</button>
                  </div>
                </div>
              ) : feedbackTargetId === interview.stage_id ? (
                <div className="pt-3 border-t border-blue-100 dark:border-white/[0.04] space-y-2">
                  <textarea
                    value={feedbackValue}
                    onChange={(e) => setFeedbackValue(e.target.value)}
                    rows={2}
                    placeholder="Interview feedback..."
                    className="w-full px-3 py-2 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 placeholder-slate-400 dark:placeholder-zinc-600 focus:border-indigo-500 focus:outline-none resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => feedbackValue.trim() && feedbackMutation.mutate({ id: interview.stage_id, feedback: feedbackValue.trim() })}
                      disabled={feedbackMutation.isPending || !feedbackValue.trim()}
                      className="flex-1 text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-1.5 rounded-lg transition-all disabled:opacity-50"
                    >
                      {feedbackMutation.isPending ? 'Saving...' : 'Save & Mark Completed'}
                    </button>
                    <button onClick={() => setFeedbackTargetId(null)} className="text-xs text-slate-500 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-300 px-2 py-1.5 rounded hover:bg-blue-50 dark:hover:bg-white/5">Cancel</button>
                  </div>
                </div>
              ) : cancelTargetId === interview.stage_id ? (
                <div className="pt-3 border-t border-blue-100 dark:border-white/[0.04] space-y-2">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">Cancel this interview? This can't be undone.</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => cancelMutation.mutate(interview.stage_id)}
                      disabled={cancelMutation.isPending}
                      className="flex-1 text-xs bg-red-600 hover:bg-red-500 text-white px-2 py-1.5 rounded-lg transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      {cancelMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {cancelMutation.isPending ? 'Cancelling...' : 'Yes, cancel it'}
                    </button>
                    <button onClick={() => setCancelTargetId(null)} className="text-xs text-slate-500 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-300 px-2 py-1.5 rounded hover:bg-blue-50 dark:hover:bg-white/5">Never mind</button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between pt-3 border-t border-blue-100 dark:border-white/[0.04]">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium capitalize ${statusStyles[interview.stage_status]}`}>
                    {interview.stage_status}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => { setReschedulingId(interview.stage_id); setRescheduleValue(''); }}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-300 px-2 py-1 rounded hover:bg-blue-50 dark:hover:bg-white/5 transition-all"
                    >
                      Reschedule
                    </button>
                    <button
                      onClick={() => { setFeedbackTargetId(interview.stage_id); setFeedbackValue(interview.feedback || ''); }}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-300 px-2 py-1 rounded hover:bg-blue-50 dark:hover:bg-white/5 transition-all"
                    >
                      Add Feedback
                    </button>
                    <button
                      onClick={() => { setCancelError(null); setCancelTargetId(interview.stage_id); }}
                      className="text-xs text-red-500/70 hover:text-red-500 dark:text-red-400/70 dark:hover:text-red-400 px-2 py-1 rounded hover:bg-red-50 dark:hover:bg-red-500/5 transition-all"
                      title="Cancel interview"
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {/* Completed */}
      {activeTab === 'completed' && (
        <div className="space-y-3">
          {completedInterviews.length === 0 && (
            <p className="text-sm text-slate-400 dark:text-zinc-500 text-center py-10">No completed or cancelled interviews yet.</p>
          )}
          {completedInterviews.map((interview) => (
            <motion.div key={interview.stage_id} variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5 hover:border-blue-200 dark:hover:border-white/[0.12] transition-all">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-white">{initials(interview.candidate_name || '?')}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between mb-1">
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-zinc-200">{interview.candidate_name || 'Unknown candidate'}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-500">
                        {interview.jr_title || 'Unknown role'}{jrClientMap[interview.jr_id] ? ` · ${jrClientMap[interview.jr_id]}` : ''} · {interview.round_name}
                        {interview.scheduled_at ? ` · ${new Date(interview.scheduled_at).toLocaleDateString()}` : ''}
                      </p>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium capitalize ${statusStyles[interview.stage_status]}`}>
                      {interview.stage_status}
                    </span>
                  </div>
                  {interview.feedback ? (
                    <div className="mt-3 p-3 rounded-lg bg-blue-50/60 dark:bg-white/[0.02] border border-blue-100 dark:border-white/[0.04]">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <MessageSquare className="w-3 h-3 text-slate-400 dark:text-zinc-500" />
                        <span className="text-[10px] text-slate-500 dark:text-zinc-500 font-medium">Feedback</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{interview.feedback}</p>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400 dark:text-zinc-600 mt-2">No feedback recorded.</p>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* By Date (simplified calendar substitute) */}
      {activeTab === 'calendar' && (
        <motion.div variants={item} className="rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl p-5">
          <div className="flex items-center gap-2 mb-4 text-xs text-slate-500 dark:text-zinc-500">
            <CalendarDays className="w-4 h-4" />
            Grouped by scheduled date · full calendar grid not built yet
          </div>
          {upcomingSorted.filter((s) => s.scheduled_at).length === 0 && (
            <p className="text-sm text-slate-400 dark:text-zinc-500 text-center py-10">No dated interviews to show.</p>
          )}
          <div className="space-y-4">
            {Object.entries(
              upcomingSorted
                .filter((s) => s.scheduled_at)
                .reduce((acc: Record<string, InterviewStage[]>, s) => {
                  const day = new Date(s.scheduled_at!).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
                  acc[day] = acc[day] || [];
                  acc[day].push(s);
                  return acc;
                }, {})
            ).map(([day, items]) => (
              <div key={day}>
                <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-2">{day}</p>
                <div className="space-y-1.5">
                  {items.map((s) => (
                    <div key={s.stage_id} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-blue-50/60 dark:bg-white/[0.02] border border-blue-100 dark:border-white/[0.04] text-xs">
                      <span className="text-slate-500 dark:text-zinc-500 w-16 shrink-0">{new Date(s.scheduled_at!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <span className="text-slate-800 dark:text-zinc-200 font-medium">{s.candidate_name}</span>
                      <ChevronRight className="w-3 h-3 text-slate-300 dark:text-zinc-600" />
                      <span className="text-slate-500 dark:text-zinc-500">{s.round_name}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowScheduleModal(false)}>
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-blue-100 dark:border-white/10 bg-white dark:bg-[#0f0f14] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-slate-800 dark:text-zinc-200">Schedule Interview</h2>
              <button onClick={() => setShowScheduleModal(false)} className="p-1 rounded-lg hover:bg-blue-50 dark:hover:bg-white/5"><X className="w-5 h-5 text-slate-400 dark:text-zinc-500" /></button>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 dark:text-zinc-500 mb-1 block">Candidate</label>
                  <select
                    value={scheduleForm.candidate_id}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, candidate_id: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-sm text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Select candidate</option>
                    {candidates.map((c) => (
                      <option key={c.candidate_id} value={c.candidate_id}>{c.full_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 dark:text-zinc-500 mb-1 block">Job Requisition</label>
                  <select
                    value={scheduleForm.jr_id}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, jr_id: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-sm text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Select JR</option>
                    {jrs.map((jr) => (
                      <option key={jr.jr_id} value={jr.jr_id}>{jr.jr_title}{jr.client_name ? ` - ${jr.client_name}` : ''}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 dark:text-zinc-500 mb-1 block">Round Name</label>
                  <input
                    value={scheduleForm.round_name}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, round_name: e.target.value })}
                    placeholder="e.g. Technical Round 1"
                    className="w-full px-3 py-2.5 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-sm text-slate-900 dark:text-zinc-200 placeholder-slate-400 dark:placeholder-zinc-600 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500 dark:text-zinc-500 mb-1 block">Date & Time</label>
                  <input
                    type="datetime-local"
                    value={scheduleForm.scheduled_at}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, scheduled_at: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-sm text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-500 dark:text-zinc-500 mb-1 block">Notes (optional)</label>
                <textarea
                  value={scheduleForm.feedback}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, feedback: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2.5 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-sm text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none resize-none"
                  placeholder="Optional notes..."
                />
              </div>
              {scheduleError && (
                <div className="flex items-center gap-1.5 text-xs text-red-500 dark:text-red-400">
                  <AlertCircle className="w-3.5 h-3.5" /> {scheduleError}
                </div>
              )}
              <button
                onClick={() => scheduleMutation.mutate()}
                disabled={scheduleMutation.isPending}
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-sm font-semibold hover:from-indigo-500 hover:to-purple-500 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {scheduleMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                {scheduleMutation.isPending ? 'Scheduling...' : 'Schedule Interview'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}