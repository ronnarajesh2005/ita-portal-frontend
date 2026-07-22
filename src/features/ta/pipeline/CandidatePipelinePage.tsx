import { useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search, X, Clock, AlertTriangle, Sparkles,
  Phone, Mail, MapPin, Bot, Send,
  Timer, Loader2, AlertCircle, CalendarPlus
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';

interface Candidate {
  id: string;
  jr_id: number | null;
  name: string;
  role: string;
  client: string;
  matchScore: number;
  stage: string;
  daysInStage: number;
  slaLimit: number;
  email: string;
  phone: string;
  location: string;
  experience: string;
  skills: string[];
  aiRecommendation?: string;
  avatar: string;
  appliedDate: string;
  timeline: { date: string; action: string; by: string }[];
  notes: { date: string; by: string; text: string }[];
  aiAssessment: string;
}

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

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Converts a <input type="datetime-local"> value (e.g. "2026-07-12T16:47")
// into MySQL DATETIME format "2026-07-12 16:47:00" — MySQL rejects the
// ISO 8601 "T"/"Z"/milliseconds that toISOString() produces.
function toMySQLDateTime(localDateTimeValue: string): string {
  // localDateTimeValue is "YYYY-MM-DDTHH:MM" (no seconds, no timezone)
  return localDateTimeValue.replace('T', ' ') + ':00';
}

function mapCandidate(raw: any): Candidate {
  const createdAt = raw.created_at ? new Date(raw.created_at) : new Date();
  const now = new Date();
  const daysInStage = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
  const nameParts = (raw.full_name || '').split(' ');
  const avatar = nameParts.map((p: string) => p[0]).join('').slice(0, 2).toUpperCase();

  return {
    id: String(raw.candidate_id),
    jr_id: raw.jr_id ?? null,
    name: raw.full_name || '',
    role: raw.jr_title || 'Unknown Role',
    client: raw.client_name || 'Unknown Client',
    matchScore: raw.match_score || 75,
    stage: raw.current_stage || 'Applied',
    daysInStage,
    slaLimit: 5,
    email: raw.email || '',
    phone: raw.phone || '',
    location: raw.location || '',
    experience: raw.experience || '',
    skills: Array.isArray(raw.skills) ? raw.skills : raw.skills ? raw.skills.split(',').map((s: string) => s.trim()) : [],
    aiRecommendation: undefined,
    avatar,
    appliedDate: raw.created_at || '',
    timeline: [],
    notes: [],
    aiAssessment: raw.ai_assessment || 'No AI assessment available yet.',
  };
}

const stages = ['Applied', 'Screened', 'Shortlisted', 'Interview R1', 'Interview R2', 'Final Round', 'Offered', 'Placed', 'Rejected'];

const stageColors: Record<string, string> = {
  Applied: '#6366f1',
  Screened: '#818cf8',
  Shortlisted: '#22c55e',
  'Interview R1': '#f59e0b',
  'Interview R2': '#fb923c',
  'Final Round': '#ef4444',
  Offered: '#a78bfa',
  Placed: '#14b8a6',
  Rejected: '#71717a',
};

const stageStatusColors: Record<string, string> = {
  pending: 'text-zinc-500 bg-zinc-500/10 dark:text-zinc-400 dark:bg-zinc-500/15',
  scheduled: 'text-amber-500 bg-amber-500/10 dark:text-amber-400 dark:bg-amber-500/15',
  completed: 'text-emerald-500 bg-emerald-500/10 dark:text-emerald-400 dark:bg-emerald-500/15',
  cancelled: 'text-red-500 bg-red-500/10 dark:text-red-400 dark:bg-red-500/15',
};

function getScoreColor(score: number) {
  if (score >= 85) return 'text-emerald-600 bg-emerald-500/10 dark:text-emerald-400 dark:bg-emerald-500/20';
  if (score >= 70) return 'text-amber-600 bg-amber-500/10 dark:text-amber-400 dark:bg-amber-500/20';
  return 'text-red-600 bg-red-500/10 dark:text-red-400 dark:bg-red-500/20';
}

function getSLAStatus(daysInStage: number, slaLimit: number) {
  if (slaLimit === 0) return 'none';
  if (daysInStage > slaLimit) return 'violated';
  if (daysInStage >= slaLimit - 1) return 'approaching';
  return 'ok';
}

const slaBorder: Record<string, string> = {
  ok: 'border-blue-100 dark:border-[#27272a]',
  approaching: 'border-amber-500/50',
  violated: 'border-red-500/50 shadow-red-500/10 shadow-lg',
  none: 'border-blue-100 dark:border-[#27272a]',
};

export default function CandidatePipelinePage() {
  const { token } = useAuthStore();
  const queryClient = useQueryClient();

  const [selectedClient, setSelectedClient] = useState('All Clients');
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerCandidate, setDrawerCandidate] = useState<Candidate | null>(null);
  const [newNote, setNewNote] = useState('');
  const [draggedCard, setDraggedCard] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [candidateStages, setCandidateStages] = useState<Record<string, string | undefined>>({});
  const [stagesInitialized, setStagesInitialized] = useState(false);

  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [scheduleRoundName, setScheduleRoundName] = useState('');
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const { data: rawCandidates = [], isLoading } = useQuery({
    queryKey: ['candidates'],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/candidates`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      return data.success ? data.data : [];
    },
  });

  const candidates: Candidate[] = useMemo(() => {
    const mapped = rawCandidates.map(mapCandidate);
    if (!stagesInitialized && mapped.length > 0) {
      const initial: Record<string, string> = {};
      mapped.forEach((c: Candidate) => { initial[c.id] = c.stage; });
      setCandidateStages(initial);
      setStagesInitialized(true);
    }
    return mapped;
  }, [rawCandidates]);

  const clientOptions = useMemo(() => {
    const clients = [...new Set(candidates.map(c => c.client))];
    return ['All Clients', ...clients];
  }, [candidates]);

  const moveStageMutation = useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: string }) => {
      const res = await fetch(`${BASE_URL}/candidates/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ current_stage: stage }),
      });
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['candidates'] }),
  });

  const rejectMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${BASE_URL}/candidates/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ current_stage: 'Rejected', status: 'rejected' }),
      });
      return res.json();
    },
    onSuccess: () => {
      setDrawerCandidate(null);
      queryClient.invalidateQueries({ queryKey: ['candidates'] });
    },
  });

  // Interview history for the currently open candidate
  const { data: rawStages = [], isLoading: stagesLoading } = useQuery({
    queryKey: ['interview-stages', drawerCandidate?.id],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/interview-stages?candidate_id=${drawerCandidate!.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      return data.success ? data.data : [];
    },
    enabled: !!drawerCandidate,
  });

  const interviewStages: InterviewStage[] = rawStages;

  const scheduleMutation = useMutation({
    mutationFn: async () => {
      if (!drawerCandidate) throw new Error('No candidate selected');
      if (!drawerCandidate.jr_id) throw new Error('This candidate has no linked job requisition — cannot schedule an interview.');
      if (!scheduleRoundName.trim()) throw new Error('Round name is required.');

      const res = await fetch(`${BASE_URL}/interview-stages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          candidate_id: Number(drawerCandidate.id),
          jr_id: drawerCandidate.jr_id,
          round_name: scheduleRoundName.trim(),
          stage_status: 'scheduled',
          scheduled_at: scheduleDateTime ? toMySQLDateTime(scheduleDateTime) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to schedule interview');
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['interview-stages', drawerCandidate?.id] });
      setShowScheduleForm(false);
      setScheduleRoundName('');
      setScheduleDateTime('');
      setScheduleError(null);
    },
    onError: (err: unknown) => {
      setScheduleError(err instanceof Error ? err.message : 'Failed to schedule interview');
    },
  });

  const filteredCandidates = useMemo(() => {
    return candidates.filter(c => {
      if (searchQuery && !c.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (selectedClient !== 'All Clients' && c.client !== selectedClient) return false;
      return true;
    });
  }, [candidates, searchQuery, selectedClient]);

  const getCandidatesForStage = useCallback((stage: string) => {
    return filteredCandidates.filter(c => (candidateStages[c.id] ?? c.stage) === stage);
  }, [filteredCandidates, candidateStages]);

  const handleDragStart = (e: React.DragEvent, candidateId: string) => {
    setDraggedCard(candidateId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', candidateId);
  };

  const handleDragOver = (e: React.DragEvent, stage: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverStage(stage);
  };

  const handleDragLeave = () => setDragOverStage(null);

  const handleDrop = (e: React.DragEvent, stage: string) => {
    e.preventDefault();
    const candidateId = e.dataTransfer.getData('text/plain');
    if (candidateId && stage) {
      setCandidateStages(prev => ({ ...prev, [candidateId]: stage }));
      moveStageMutation.mutate({ id: candidateId, stage });
    }
    setDraggedCard(null);
    setDragOverStage(null);
  };

  const handleDragEnd = () => {
    setDraggedCard(null);
    setDragOverStage(null);
  };

  const handleMoveStage = () => {
    if (!drawerCandidate) return;
    const currentStageIndex = stages.indexOf(candidateStages[drawerCandidate.id] ?? drawerCandidate.stage);
    const nextStage = stages[Math.min(currentStageIndex + 1, stages.length - 2)] ?? drawerCandidate.stage;
    setCandidateStages(prev => ({ ...prev, [drawerCandidate.id]: nextStage }));
    moveStageMutation.mutate({ id: drawerCandidate.id, stage: nextStage });
    setDrawerCandidate({ ...drawerCandidate, stage: nextStage });
  };

  const openDrawer = (c: Candidate) => {
    setDrawerCandidate(c);
    setShowScheduleForm(false);
    setScheduleRoundName('');
    setScheduleDateTime('');
    setScheduleError(null);
  };

  const closeDrawer = () => {
    setDrawerCandidate(null);
    setShowScheduleForm(false);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white dark:bg-[#09090b] flex items-center justify-center">
        <p className="text-slate-500 dark:text-[#a1a1aa] text-sm">Loading pipeline...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-[#09090b] dark:text-[#fafafa] transition-colors">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="px-4 md:px-8 pt-6 pb-4">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl md:text-2xl font-bold">Candidate Pipeline</h1>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-[#a1a1aa] flex items-center gap-1">
              <Bot size={14} className="text-purple-500 dark:text-purple-400" /> Pipeline Tracker Agent Active
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#a1a1aa]" />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-[#27272a] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-[#fafafa] placeholder-slate-400 dark:placeholder-[#a1a1aa] focus:outline-none focus:border-indigo-500/50 w-56"
              placeholder="Search candidates..."
            />
          </div>
          <select
            value={selectedClient}
            onChange={e => setSelectedClient(e.target.value)}
            className="bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-[#27272a] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-[#fafafa] focus:outline-none focus:border-indigo-500/50"
          >
            {clientOptions.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
      </motion.div>

      <div className="px-4 md:px-8 pb-8 overflow-x-auto">
        <div className="flex gap-3 min-w-max">
          {stages.map((stage, stageIndex) => {
            const stageCandidates = getCandidatesForStage(stage);
            const isOver = dragOverStage === stage;
            return (
              <motion.div
                key={stage}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: stageIndex * 0.05 }}
                className={`w-[240px] shrink-0 rounded-xl bg-blue-50/40 dark:bg-white/[0.02] border transition-colors ${isOver ? 'border-indigo-500/50 bg-indigo-500/5' : 'border-blue-100 dark:border-[#27272a]'}`}
                onDragOver={e => handleDragOver(e, stage)}
                onDragLeave={handleDragLeave}
                onDrop={e => handleDrop(e, stage)}
              >
                <div className="p-3 border-b border-blue-100 dark:border-[#27272a] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: stageColors[stage] }} />
                    <span className="text-xs font-semibold">{stage}</span>
                  </div>
                  <span className="text-[10px] bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-[#a1a1aa] px-2 py-0.5 rounded-full font-medium">
                    {stageCandidates.length}
                  </span>
                </div>

                <div className="p-2 space-y-2 min-h-[200px] max-h-[calc(100vh-220px)] overflow-y-auto">
                  {stageCandidates.map(c => {
                    const sla = getSLAStatus(c.daysInStage, c.slaLimit);
                    const isDragging = draggedCard === c.id;
                    return (
                      <div
                        key={c.id}
                        draggable
                        onDragStart={e => handleDragStart(e, c.id)}
                        onDragEnd={handleDragEnd}
                        onClick={() => openDrawer(c)}
                        className={`p-3 rounded-lg border cursor-pointer transition-all hover:bg-blue-50/60 dark:hover:bg-white/[0.04] group ${slaBorder[sla]} ${isDragging ? 'opacity-40 scale-95' : ''} ${sla === 'violated' ? 'ring-1 ring-red-500/30' : ''}`}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-indigo-500/20 flex items-center justify-center text-[10px] font-bold text-indigo-500 dark:text-indigo-400 shrink-0">
                              {c.avatar}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{c.name}</p>
                              <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa] truncate">{c.role}</p>
                            </div>
                          </div>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${getScoreColor(c.matchScore)}`}>
                            {c.matchScore}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-[#a1a1aa]">
                          <span className="flex items-center gap-1">
                            <Clock size={10} /> {c.daysInStage}d in stage
                          </span>
                          {sla === 'violated' && (
                            <span className="flex items-center gap-0.5 text-red-500 dark:text-red-400">
                              <AlertTriangle size={10} /> SLA
                            </span>
                          )}
                          {sla === 'approaching' && (
                            <span className="flex items-center gap-0.5 text-amber-500 dark:text-amber-400">
                              <Timer size={10} /> {c.slaLimit - c.daysInStage}d left
                            </span>
                          )}
                        </div>
                        {c.aiRecommendation && (
                          <div className="mt-2 text-[9px] px-2 py-1 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-300 flex items-center gap-1">
                            <Sparkles size={9} className="shrink-0" /> {c.aiRecommendation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {stageCandidates.length === 0 && (
                    <div className="text-center py-8 text-slate-400 dark:text-[#a1a1aa]">
                      <p className="text-[10px]">No candidates</p>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {drawerCandidate && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black z-40"
              onClick={closeDrawer}
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white dark:bg-[#0f0f14] border-l border-blue-100 dark:border-[#27272a] z-50 flex flex-col overflow-hidden"
            >
              <div className="p-5 border-b border-blue-100 dark:border-[#27272a] shrink-0">
                <div className="flex items-center justify-between mb-3">
                  <button onClick={closeDrawer} className="text-slate-400 hover:text-slate-900 dark:text-[#a1a1aa] dark:hover:text-[#fafafa] transition-colors">
                    <X size={18} />
                  </button>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${getScoreColor(drawerCandidate.matchScore)}`}>
                    {drawerCandidate.matchScore}% Match
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-indigo-500/20 flex items-center justify-center text-lg font-bold text-indigo-500 dark:text-indigo-400">
                    {drawerCandidate.avatar}
                  </div>
                  <div>
                    <h2 className="text-lg font-bold">{drawerCandidate.name}</h2>
                    <p className="text-xs text-slate-500 dark:text-[#a1a1aa]">{drawerCandidate.role} · {drawerCandidate.client}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 mt-3 text-[10px] text-slate-500 dark:text-[#a1a1aa]">
                  <span className="flex items-center gap-1"><Mail size={10} />{drawerCandidate.email}</span>
                  <span className="flex items-center gap-1"><Phone size={10} />{drawerCandidate.phone}</span>
                  <span className="flex items-center gap-1"><MapPin size={10} />{drawerCandidate.location}</span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                <div className="p-4 rounded-xl border border-purple-500/20 bg-purple-500/5 relative overflow-hidden">
                  <div className="absolute -top-10 -right-10 w-24 h-24 bg-purple-500/10 rounded-full blur-2xl pointer-events-none" />
                  <h3 className="text-xs font-semibold flex items-center gap-2 mb-2">
                    <Sparkles size={12} className="text-purple-500 dark:text-purple-400" /> AI Assessment
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#a1a1aa] leading-relaxed">{drawerCandidate.aiAssessment}</p>
                </div>

                <div>
                  <h3 className="text-xs font-semibold mb-2">Skills</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {drawerCandidate.skills.length > 0 ? drawerCandidate.skills.map(s => (
                      <span key={s} className="text-[10px] bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 px-2 py-1 rounded-md">{s}</span>
                    )) : <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">No skills listed.</p>}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold mb-2">Activity Timeline</h3>
                  {drawerCandidate.timeline.length > 0 ? (
                    <div className="space-y-0">
                      {drawerCandidate.timeline.map((t, i) => (
                        <div key={i} className="flex items-start gap-3 pb-3 border-l-2 border-blue-100 dark:border-[#27272a] pl-4 ml-1 relative">
                          <div className="absolute -left-[5px] top-1 w-2 h-2 rounded-full bg-indigo-400" />
                          <div>
                            <p className="text-xs">{t.action}</p>
                            <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">{t.date} · {t.by}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">No timeline events yet.</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-semibold">Interview History</h3>
                    {stagesLoading && <Loader2 size={12} className="animate-spin text-slate-400 dark:text-[#a1a1aa]" />}
                  </div>

                  {!stagesLoading && interviewStages.length > 0 && (
                    <div className="space-y-2">
                      {interviewStages.map((iv) => (
                        <div key={iv.stage_id} className="p-3 rounded-lg bg-blue-50/60 dark:bg-white/[0.03] border border-blue-100 dark:border-[#27272a]">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-medium">{iv.round_name}</span>
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded capitalize ${stageStatusColors[iv.stage_status] || stageStatusColors.pending}`}>
                              {iv.stage_status}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">
                            {iv.scheduled_at ? new Date(iv.scheduled_at).toLocaleString() : 'No date set'}
                          </p>
                          {iv.feedback && <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa] mt-1 italic">"{iv.feedback}"</p>}
                        </div>
                      ))}
                    </div>
                  )}
                  {!stagesLoading && interviewStages.length === 0 && (
                    <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">No interviews scheduled yet.</p>
                  )}

                  {/* Inline schedule form */}
                  <AnimatePresence>
                    {showScheduleForm && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-3 p-3 rounded-lg bg-indigo-500/5 border border-indigo-500/20 space-y-2 overflow-hidden"
                      >
                        <input
                          value={scheduleRoundName}
                          onChange={(e) => setScheduleRoundName(e.target.value)}
                          placeholder="Round name (e.g. Technical Round 1)"
                          className="w-full bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-[#27272a] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-[#fafafa] placeholder-slate-400 dark:placeholder-[#a1a1aa] focus:outline-none focus:border-indigo-500/50"
                        />
                        <input
                          type="datetime-local"
                          value={scheduleDateTime}
                          onChange={(e) => setScheduleDateTime(e.target.value)}
                          className="w-full bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-[#27272a] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-[#fafafa] focus:outline-none focus:border-indigo-500/50 [color-scheme:light] dark:[color-scheme:dark]"
                        />
                        {scheduleError && (
                          <div className="flex items-center gap-1.5 text-[10px] text-red-500 dark:text-red-400">
                            <AlertCircle size={11} /> {scheduleError}
                          </div>
                        )}
                        <div className="flex gap-2">
                          <button
                            onClick={() => scheduleMutation.mutate()}
                            disabled={scheduleMutation.isPending}
                            className="flex-1 flex items-center justify-center gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
                          >
                            {scheduleMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <CalendarPlus size={12} />}
                            {scheduleMutation.isPending ? 'Scheduling...' : 'Confirm'}
                          </button>
                          <button
                            onClick={() => { setShowScheduleForm(false); setScheduleError(null); }}
                            className="px-3 py-2 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-[#27272a] text-slate-500 dark:text-[#a1a1aa] text-xs hover:text-slate-900 dark:hover:text-[#fafafa] transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div>
                  <h3 className="text-xs font-semibold mb-2">Notes</h3>
                  {drawerCandidate.notes.map((n, i) => (
                    <div key={i} className="p-3 rounded-lg bg-blue-50/60 dark:bg-white/[0.03] border border-blue-100 dark:border-[#27272a] mb-2">
                      <p className="text-xs">{n.text}</p>
                      <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa] mt-1">{n.by} · {n.date}</p>
                    </div>
                  ))}
                  <div className="flex gap-2 mt-2">
                    <input
                      value={newNote}
                      onChange={e => setNewNote(e.target.value)}
                      className="flex-1 bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-[#27272a] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-[#fafafa] placeholder-slate-400 dark:placeholder-[#a1a1aa] focus:outline-none focus:border-indigo-500/50"
                      placeholder="Add a note..."
                    />
                    <button className="p-2 rounded-lg bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/30 transition-colors">
                      <Send size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-blue-100 dark:border-[#27272a] flex flex-wrap gap-2 shrink-0">
                <button
                  onClick={() => setShowScheduleForm((v) => !v)}
                  className="flex items-center gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg transition-colors"
                >
                  <CalendarPlus size={12} /> Schedule Interview
                </button>
                <button
                  onClick={handleMoveStage}
                  disabled={moveStageMutation.isPending}
                  className="flex items-center gap-1.5 text-xs bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-[#27272a] text-slate-500 dark:text-[#a1a1aa] hover:text-slate-900 dark:hover:text-[#fafafa] px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
                >
                  {moveStageMutation.isPending ? 'Moving...' : 'Move Stage →'}
                </button>
                <button
                  onClick={() => rejectMutation.mutate(drawerCandidate.id)}
                  disabled={rejectMutation.isPending}
                  className="flex items-center gap-1.5 text-xs bg-red-500/10 dark:bg-red-500/20 border border-red-500/30 text-red-500 dark:text-red-400 hover:bg-red-500/20 dark:hover:bg-red-500/30 px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
                >
                  {rejectMutation.isPending ? 'Rejecting...' : '✕ Reject'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}