import { useState, useRef, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles, Send, FileText, Edit3, CheckCircle2, Clock,
  Bot, User, Layers, Building2, MapPin, Briefcase, Loader2, AlertCircle,
} from 'lucide-react';
import { api } from '../../../lib/api';

// ── Types (matching backend job_requisitions schema) ────────────────

interface Message {
  id: number;
  role: 'user' | 'ai';
  content: string;
  timestamp: string;
}

interface SkillEntry {
  name: string;
  yearsOfExperience?: number;
  proficiency?: string;
}

interface JR {
  jr_id: number;
  jr_title: string;
  client_id: number;
  client_name?: string;
  created_by_name?: string;
  department?: string | null;
  location?: string | null;
  work_mode?: 'remote' | 'onsite' | 'hybrid' | null;
  employment_type?: 'full_time' | 'part_time' | 'contract' | 'internship' | null;
  experience_level?: 'junior' | 'mid' | 'senior' | 'lead' | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  salary_period?: string | null;
  priority?: 'low' | 'medium' | 'high' | 'urgent' | null;
  openings?: number | null;
  filled_count?: number | null;
  description?: string | null;
  requirements?: string[] | null;
  required_skills?: SkillEntry[] | null;
  preferred_skills?: SkillEntry[] | null;
  benefits?: string[] | null;
  skills?: string | null;
  experience?: string | null;
  status: 'draft' | 'pending_approval' | 'open' | 'on_hold' | 'closed' | 'filled';
  target_date?: string | null;
  published_at?: string | null;
  created_at?: string;
}

interface Client {
  client_id: number;
  client_name: string;
}

interface JRListResponse {
  success: boolean;
  data: JR[];
  pagination?: { total: number; page: number; limit: number; pages: number };
}

interface JRSingleResponse {
  success: boolean;
  data: JR;
}

interface ClientListResponse {
  success: boolean;
  data: Client[];
}

interface AIJRDraft {
  description: string;
  requirements: string[];
  required_skills: SkillEntry[];
  preferred_skills: SkillEntry[];
  benefits: string[];
}

interface AIJRDraftResponse {
  success: boolean;
  data: AIJRDraft;
}

const suggestedPrompts = [
  'Make it more senior-level',
  'Add remote work option',
  'Emphasize leadership skills',
  'Include cloud experience',
  'Reduce experience requirement',
];

const initialMessages: Message[] = [
  { id: 1, role: 'ai', content: 'Hello! I\'m the JR Drafter Agent. Fill out the form and I\'ll draft a complete JR for you using AI. Once a JR exists — whether newly generated or selected from "My JRs" — you can refine it right here in chat, e.g. "add Kubernetes as a requirement".', timestamp: '10:30 AM' },
];

const employmentTypeLabels: Record<string, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  internship: 'Internship',
};

const workModeLabels: Record<string, string> = {
  remote: 'Remote',
  onsite: 'Onsite',
  hybrid: 'Hybrid',
};

// ── Status Badge Component ─────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    draft: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400',
    pending_approval: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    open: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    on_hold: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
    closed: 'bg-red-500/10 text-red-600 dark:text-red-400',
    filled: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
  };
  return (
    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium capitalize ${styles[status] || styles.draft}`}>
      {status?.replace('_', ' ')}
    </span>
  );
}

// ── Main Page ──────────────────────────────────────────────

export default function JRWorkspacePage() {
  const [activeTab, setActiveTab] = useState<'new' | 'list'>('new');
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const [jrs, setJrs] = useState<JR[]>([]);
  const [jrsLoading, setJrsLoading] = useState(false);
  const [jrsError, setJrsError] = useState<string | null>(null);

  const [clients, setClients] = useState<Client[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);

  const [selectedJR, setSelectedJR] = useState<JR | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [isApproving, setIsApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Brief form state — mapped to real backend field names
  const [brief, setBrief] = useState({
    client_id: '',
    jr_title: '',
    department: '',
    location: '',
    work_mode: 'hybrid' as 'remote' | 'onsite' | 'hybrid',
    employment_type: 'full_time' as 'full_time' | 'part_time' | 'contract' | 'internship',
    experience_level: 'mid' as 'junior' | 'mid' | 'senior' | 'lead',
    experience: '',
    skills: '',
    description: '',
  });

  const fetchJRs = useCallback(async () => {
    setJrsLoading(true);
    setJrsError(null);
    try {
      const res = await api.get<JRListResponse>('/job-requisitions');
      setJrs(res.data || []);
    } catch (err) {
      setJrsError(err instanceof Error ? err.message : 'Failed to load job requisitions');
    } finally {
      setJrsLoading(false);
    }
  }, []);

  const fetchClients = useCallback(async () => {
    setClientsLoading(true);
    try {
      const res = await api.get<ClientListResponse>('/clients');
      setClients(res.data || []);
      if (res.data?.length && !brief.client_id) {
        setBrief((b) => ({ ...b, client_id: String(res.data[0].client_id) }));
      }
    } catch {
      // non-fatal — client dropdown will just be empty
    } finally {
      setClientsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchJRs();
    fetchClients();
  }, [fetchJRs, fetchClients]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!inputValue.trim()) return;
    const instruction = inputValue;
    const userMsg: Message = { id: Date.now(), role: 'user', content: instruction, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');

    // Refinement requires an existing JR to update — guide the user if none is selected yet.
    if (!selectedJR) {
      setIsTyping(true);
      setTimeout(() => {
        const aiMsg: Message = {
          id: Date.now() + 1,
          role: 'ai',
          content: 'Generate a JR first using the form above (or select one from "My JRs"), then I can refine it from here.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, aiMsg]);
        setIsTyping(false);
      }, 300);
      return;
    }

    setIsTyping(true);
    try {
      const refineRes = await api.post<AIJRDraftResponse>('/ai/refine-jr', {
        jr_id: selectedJR.jr_id,
        instruction,
      });
      const updatedDraft = refineRes.data;

      const putRes = await api.put<JRSingleResponse>(`/job-requisitions/${selectedJR.jr_id}`, {
        description: updatedDraft.description,
        requirements: updatedDraft.requirements,
        required_skills: updatedDraft.required_skills,
        preferred_skills: updatedDraft.preferred_skills,
        benefits: updatedDraft.benefits,
      });
      const updated = putRes.data;

      setSelectedJR(updated);
      setJrs((prev) => prev.map((jr) => (jr.jr_id === updated.jr_id ? updated : jr)));

      const aiMsg: Message = {
        id: Date.now() + 1,
        role: 'ai',
        content: `Updated the JR based on "${instruction}" and saved the change — check the preview panel.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to refine the JR';
      const aiMsg: Message = {
        id: Date.now() + 1,
        role: 'ai',
        content: `Something went wrong refining the JR: ${message}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleGenerate = async () => {
    if (!brief.jr_title.trim() || !brief.client_id) {
      setGenerateError('Title and client are required.');
      return;
    }
    setGenerateError(null);
    setIsGenerating(true);

    const clientName = clients.find((c) => String(c.client_id) === brief.client_id)?.client_name;

    const userMsg: Message = {
      id: Date.now(),
      role: 'user',
      content: `Generate a JR for "${brief.jr_title}" at ${clientName || 'selected client'}. ${brief.description}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    try {
      const draftRes = await api.post<AIJRDraftResponse>('/ai/draft-jr', {
        jr_title: brief.jr_title,
        client_name: clientName,
        department: brief.department || undefined,
        location: brief.location || undefined,
        work_mode: brief.work_mode,
        employment_type: brief.employment_type,
        experience_level: brief.experience_level,
        experience: brief.experience || undefined,
        skills: brief.skills || undefined,
        description: brief.description || undefined,
      });
      const draft = draftRes.data;

      const payload = {
        jr_title: brief.jr_title,
        client_id: Number(brief.client_id),
        department: brief.department || undefined,
        location: brief.location || undefined,
        work_mode: brief.work_mode,
        employment_type: brief.employment_type,
        experience_level: brief.experience_level,
        experience: brief.experience || undefined,
        skills: brief.skills || undefined,
        description: draft.description,
        requirements: draft.requirements,
        required_skills: draft.required_skills,
        preferred_skills: draft.preferred_skills,
        benefits: draft.benefits,
        status: 'draft' as const,
      };

      const res = await api.post<JRSingleResponse>('/job-requisitions', payload);
      const created = res.data;

      setJrs((prev) => [created, ...prev]);
      setSelectedJR(created);
      setShowPreview(true);

      const aiMsg: Message = {
        id: Date.now() + 1,
        role: 'ai',
        content: `I've drafted and created the "${created.jr_title}" job requisition${created.client_name ? ` for ${created.client_name}` : ''} using AI. You can review it in the preview panel, ask me to refine it right here in chat, or approve it when ready.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate job requisition';
      setGenerateError(message);
      const aiMsg: Message = {
        id: Date.now() + 1,
        role: 'ai',
        content: `Something went wrong drafting the JR: ${message}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } finally {
      setIsTyping(false);
      setIsGenerating(false);
    }
  };

  const handleSelectJR = (jr: JR) => {
    setSelectedJR(jr);
    setShowPreview(true);
    setApproveError(null);
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        role: 'ai',
        content: `Now viewing "${jr.jr_title}". Ask me to refine it, or approve it in the preview panel when ready.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const handleApprove = async () => {
    if (!selectedJR) return;
    setIsApproving(true);
    setApproveError(null);
    try {
      const res = await api.put<JRSingleResponse>(`/job-requisitions/${selectedJR.jr_id}`, {
        status: 'pending_approval',
      });
      const updated = res.data;
      setSelectedJR(updated);
      setJrs((prev) => prev.map((jr) => (jr.jr_id === updated.jr_id ? updated : jr)));

      const aiMsg: Message = {
        id: Date.now(),
        role: 'ai',
        content: `"${updated.jr_title}" has been moved to pending approval.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setApproveError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setIsApproving(false);
    }
  };

  const skillTags = selectedJR?.skills
    ? selectedJR.skills.split(',').map((s) => s.trim()).filter(Boolean)
    : (selectedJR?.required_skills || []).map((s) => s.name);

  const responsibilities = selectedJR?.requirements || [];
  const preferredQualifications = (selectedJR?.preferred_skills || []).map((s) => s.name)
    .concat(selectedJR?.benefits || []);

  const canApprove = selectedJR?.status === 'draft';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-4 h-[calc(100vh-7rem)]">
      {/* ── Left Panel: Brief/List + Chat (chat is now ALWAYS visible, regardless of tab) ──────────────── */}
      <div className="w-[420px] shrink-0 flex flex-col rounded-xl border border-blue-100 dark:border-white/[0.06] bg-blue-50/30 dark:bg-white/[0.03] backdrop-blur-xl overflow-hidden">
        {/* Agent Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-blue-100 dark:border-white/[0.06] shrink-0">
          <div className="relative">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-400 border-2 border-white dark:border-[#0f0f14] rounded-full" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">JR Drafter Agent</h3>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400">Active · Powered by Gemini</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-blue-100 dark:border-white/[0.06] shrink-0">
          {(['new', 'list'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors relative ${activeTab === tab ? 'text-slate-800 dark:text-zinc-200' : 'text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-400'}`}
            >
              {tab === 'new' ? 'New JR' : 'My JRs'}
              {activeTab === tab && (
                <motion.div layoutId="jr-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500" />
              )}
            </button>
          ))}
        </div>

        {/* Tab-switched content — capped height so chat below always has room */}
        <div className="shrink-0 max-h-[38vh] overflow-y-auto border-b border-blue-100 dark:border-white/[0.06]">
          {activeTab === 'new' ? (
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Client</label>
                  <select
                    value={brief.client_id}
                    onChange={(e) => setBrief({ ...brief, client_id: e.target.value })}
                    disabled={clientsLoading}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                  >
                    {clientsLoading && <option>Loading...</option>}
                    {!clientsLoading && clients.length === 0 && <option value="">No clients found</option>}
                    {clients.map((c) => (
                      <option key={c.client_id} value={c.client_id}>{c.client_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Role Title</label>
                  <input value={brief.jr_title} onChange={(e) => setBrief({ ...brief, jr_title: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Department</label>
                  <input value={brief.department} onChange={(e) => setBrief({ ...brief, department: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Location</label>
                  <input value={brief.location} onChange={(e) => setBrief({ ...brief, location: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Work Mode</label>
                  <select value={brief.work_mode} onChange={(e) => setBrief({ ...brief, work_mode: e.target.value as typeof brief.work_mode })} className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none">
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                    <option value="onsite">Onsite</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Employment Type</label>
                  <select value={brief.employment_type} onChange={(e) => setBrief({ ...brief, employment_type: e.target.value as typeof brief.employment_type })} className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none">
                    <option value="full_time">Full-time</option>
                    <option value="part_time">Part-time</option>
                    <option value="contract">Contract</option>
                    <option value="internship">Internship</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Experience Level</label>
                  <select value={brief.experience_level} onChange={(e) => setBrief({ ...brief, experience_level: e.target.value as typeof brief.experience_level })} className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none">
                    <option value="junior">Junior</option>
                    <option value="mid">Mid</option>
                    <option value="senior">Senior</option>
                    <option value="lead">Lead</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Experience (free text)</label>
                  <input value={brief.experience} onChange={(e) => setBrief({ ...brief, experience: e.target.value })} placeholder="e.g. 5-8 years" className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-zinc-600" />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Key Skills</label>
                <input value={brief.skills} onChange={(e) => setBrief({ ...brief, skills: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-zinc-600" placeholder="Comma-separated skills" />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-1 block">Brief Description</label>
                <textarea value={brief.description} onChange={(e) => setBrief({ ...brief, description: e.target.value })} rows={2} className="w-full px-3 py-2 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 focus:border-indigo-500 focus:outline-none resize-none" />
              </div>
              {generateError && (
                <div className="flex items-center gap-1.5 text-[10px] text-red-500 dark:text-red-400">
                  <AlertCircle className="w-3 h-3" /> {generateError}
                </div>
              )}
              <button
                onClick={handleGenerate}
                disabled={isGenerating}
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-semibold hover:from-indigo-500 hover:to-purple-500 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {isGenerating ? 'Generating...' : 'Generate JR'}
              </button>
            </div>
          ) : (
            <div className="p-4 space-y-2">
              {jrsLoading && (
                <div className="flex items-center justify-center py-10 text-slate-500 dark:text-zinc-500 text-xs gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading job requisitions...
                </div>
              )}
              {!jrsLoading && jrsError && (
                <div className="flex flex-col items-center justify-center py-10 gap-2 text-center px-4">
                  <AlertCircle className="w-5 h-5 text-red-500 dark:text-red-400" />
                  <p className="text-xs text-red-500 dark:text-red-400">{jrsError}</p>
                  <button onClick={fetchJRs} className="text-[10px] px-3 py-1 rounded-full border border-blue-100 dark:border-white/10 text-slate-500 dark:text-zinc-400 hover:bg-blue-50 dark:hover:bg-white/5">Retry</button>
                </div>
              )}
              {!jrsLoading && !jrsError && jrs.length === 0 && (
                <div className="flex flex-col items-center justify-center py-10 text-center px-4">
                  <FileText className="w-6 h-6 text-slate-300 dark:text-zinc-600 mb-2" />
                  <p className="text-xs text-slate-500 dark:text-zinc-500">No job requisitions yet. Create one in the "New JR" tab.</p>
                </div>
              )}
              {!jrsLoading && !jrsError && jrs.map((jr) => (
                <div
                  key={jr.jr_id}
                  onClick={() => handleSelectJR(jr)}
                  className={`p-3 rounded-lg border cursor-pointer transition-all ${selectedJR?.jr_id === jr.jr_id ? 'border-indigo-500/30 bg-indigo-500/5' : 'border-blue-100 dark:border-white/[0.04] bg-white dark:bg-white/[0.02] hover:bg-blue-50 dark:hover:bg-white/[0.04]'}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 dark:text-zinc-200 truncate">{jr.jr_title}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-500 mt-0.5">{jr.client_name || `Client #${jr.client_id}`}</p>
                    </div>
                    <StatusBadge status={jr.status} />
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-[10px] text-slate-400 dark:text-zinc-600 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {jr.created_at ? new Date(jr.created_at).toLocaleDateString() : '—'}
                    </span>
                    {jr.priority && (
                      <span className="text-[10px] text-slate-400 dark:text-zinc-600 flex items-center gap-1 capitalize">
                        <Layers className="w-3 h-3" />{jr.priority}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 dark:text-zinc-600 flex items-center gap-1">
                      <User className="w-3 h-3" />{jr.filled_count ?? 0}/{jr.openings ?? 1} filled
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Chat Area — always visible now, regardless of activeTab */}
        <div className="flex-1 flex flex-col min-h-0">
          {selectedJR && (
            <div className="px-4 py-2 border-b border-blue-100 dark:border-white/[0.06] shrink-0">
              <p className="text-[10px] text-slate-500 dark:text-zinc-500">
                Chatting about: <span className="text-indigo-600 dark:text-indigo-400 font-medium">{selectedJR.jr_title}</span>
              </p>
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg) => (
              <motion.div key={msg.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : ''}`}>
                {msg.role === 'ai' && (
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5 text-white" />
                  </div>
                )}
                <div className={`max-w-[85%] px-3 py-2.5 rounded-xl text-xs leading-relaxed ${msg.role === 'ai' ? 'bg-blue-50/60 dark:bg-white/[0.04] border border-purple-200 dark:border-purple-500/10 text-slate-700 dark:text-zinc-300' : 'bg-indigo-600 text-white'}`}>
                  {msg.content}
                  <p className={`text-[9px] mt-1 ${msg.role === 'ai' ? 'text-slate-400 dark:text-zinc-600' : 'text-indigo-200'}`}>{msg.timestamp}</p>
                </div>
                {msg.role === 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-slate-300 dark:bg-zinc-700 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300" />
                  </div>
                )}
              </motion.div>
            ))}
            {isTyping && (
              <div className="flex gap-2">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0">
                  <Bot className="w-3.5 h-3.5 text-white" />
                </div>
                <div className="px-3 py-3 rounded-xl bg-blue-50/60 dark:bg-white/[0.04] border border-purple-200 dark:border-purple-500/10">
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:0ms]" />
                    <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Prompts */}
          <div className="px-4 pb-2 flex gap-2 flex-wrap shrink-0">
            {suggestedPrompts.slice(0, 3).map((prompt) => (
              <button key={prompt} onClick={() => { setInputValue(prompt); }} className="text-[10px] px-2.5 py-1 rounded-full border border-purple-300 dark:border-purple-500/20 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-500/10 transition-colors">
                {prompt}
              </button>
            ))}
          </div>

          {/* Input */}
          <div className="p-3 border-t border-blue-100 dark:border-white/[0.06]">
            <div className="flex gap-2">
              <input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Refine the JR..."
                className="flex-1 px-3 py-2.5 rounded-lg bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
              <button onClick={handleSend} disabled={!inputValue.trim()} className="px-3 py-2.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-30 disabled:cursor-not-allowed transition-all">
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Right Panel: JR Preview ──────────────── */}
      <div className="flex-1 rounded-xl border border-blue-100 dark:border-white/[0.06] bg-blue-50/30 dark:bg-white/[0.03] backdrop-blur-xl overflow-hidden flex flex-col">
        {showPreview && selectedJR ? (
          <>
            {/* Toolbar */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-blue-100 dark:border-white/[0.06]">
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
                <span className="text-sm font-semibold text-slate-800 dark:text-zinc-200">{selectedJR.jr_title}</span>
                <StatusBadge status={selectedJR.status} />
              </div>
              <div className="flex items-center gap-2">
                {approveError && (
                  <span className="text-[10px] text-red-500 dark:text-red-400 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{approveError}</span>
                )}
                <button onClick={() => setIsEditing(!isEditing)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${isEditing ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20' : 'bg-white dark:bg-white/5 text-slate-500 dark:text-zinc-400 border border-blue-100 dark:border-white/10 hover:bg-blue-50 dark:hover:bg-white/10'}`}>
                  <Edit3 className="w-3.5 h-3.5" /> {isEditing ? 'Editing' : 'Edit'}
                </button>
                <button
                  onClick={handleApprove}
                  disabled={!canApprove || isApproving}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-green-600 text-white text-xs font-semibold hover:from-emerald-500 hover:to-green-500 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isApproving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  {canApprove ? 'Approve' : 'Approved'}
                </button>
              </div>
            </div>

            {/* JR Content */}
            <div className="flex-1 overflow-y-auto p-8 max-w-3xl mx-auto w-full">
              <div className="space-y-8">
                {/* Header */}
                <div>
                  <h1 className="text-3xl font-bold text-slate-900 dark:text-zinc-100 mb-2">{selectedJR.jr_title}</h1>
                  <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500 dark:text-zinc-400">
                    {selectedJR.client_name && <span className="flex items-center gap-1.5"><Building2 className="w-4 h-4" /> {selectedJR.client_name}</span>}
                    {selectedJR.department && <span className="flex items-center gap-1.5"><Briefcase className="w-4 h-4" /> {selectedJR.department}</span>}
                    {selectedJR.location && <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4" /> {selectedJR.location}{selectedJR.work_mode ? ` (${workModeLabels[selectedJR.work_mode]})` : ''}</span>}
                    {selectedJR.employment_type && <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {employmentTypeLabels[selectedJR.employment_type]}</span>}
                  </div>
                </div>

                <hr className="border-blue-100 dark:border-white/[0.06]" />

                {/* Description */}
                {selectedJR.description && (
                  <div>
                    <h2 className="text-lg font-semibold text-slate-800 dark:text-zinc-200 mb-3">Role Description</h2>
                    <div className={`text-sm text-slate-600 dark:text-zinc-400 leading-relaxed whitespace-pre-line ${isEditing ? 'bg-white dark:bg-white/[0.03] border border-blue-100 dark:border-white/10 rounded-lg p-4' : ''}`} contentEditable={isEditing} suppressContentEditableWarning>
                      {selectedJR.description}
                    </div>
                  </div>
                )}

                {/* Responsibilities */}
                {responsibilities.length > 0 && (
                  <div>
                    <h2 className="text-lg font-semibold text-slate-800 dark:text-zinc-200 mb-3">Key Responsibilities</h2>
                    <ul className="space-y-2">
                      {responsibilities.map((r, i) => (
                        <li key={i} className="flex items-start gap-3 text-sm text-slate-600 dark:text-zinc-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-2 shrink-0" />
                          <span className={isEditing ? 'bg-white dark:bg-white/[0.03] border border-blue-100 dark:border-white/10 rounded px-2 py-1 flex-1' : ''} contentEditable={isEditing} suppressContentEditableWarning>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Skills */}
                {skillTags.length > 0 && (
                  <div>
                    <h2 className="text-lg font-semibold text-slate-800 dark:text-zinc-200 mb-3">Required Skills</h2>
                    <div className="flex flex-wrap gap-2">
                      {skillTags.map((skill) => (
                        <span key={skill} className="px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-medium border border-indigo-500/20">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Experience */}
                {(selectedJR.experience || selectedJR.experience_level) && (
                  <div>
                    <h2 className="text-lg font-semibold text-slate-800 dark:text-zinc-200 mb-3">Experience Requirements</h2>
                    <p className={`text-sm text-slate-600 dark:text-zinc-400 leading-relaxed capitalize ${isEditing ? 'bg-white dark:bg-white/[0.03] border border-blue-100 dark:border-white/10 rounded-lg p-4' : ''}`} contentEditable={isEditing} suppressContentEditableWarning>
                      {selectedJR.experience_level ? `${selectedJR.experience_level} level` : ''}{selectedJR.experience_level && selectedJR.experience ? ' — ' : ''}{selectedJR.experience}
                    </p>
                  </div>
                )}

                {/* Preferred */}
                {preferredQualifications.length > 0 && (
                  <div>
                    <h2 className="text-lg font-semibold text-slate-800 dark:text-zinc-200 mb-3">Preferred Qualifications</h2>
                    <ul className="space-y-2">
                      {preferredQualifications.map((q, i) => (
                        <li key={i} className="flex items-start gap-3 text-sm text-slate-600 dark:text-zinc-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-500 mt-2 shrink-0" />
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Meta */}
                <div className="p-4 rounded-xl border border-purple-200 dark:border-purple-500/10 bg-purple-50/60 dark:bg-purple-500/[0.03]">
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400" />
                    <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">JR Details</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-zinc-400">
                    <span>Priority: <span className="capitalize text-slate-800 dark:text-zinc-300">{selectedJR.priority || '—'}</span></span>
                    <span>Openings: <span className="text-slate-800 dark:text-zinc-300">{selectedJR.filled_count ?? 0}/{selectedJR.openings ?? 1}</span></span>
                    <span>Created by: <span className="text-slate-800 dark:text-zinc-300">{selectedJR.created_by_name || '—'}</span></span>
                    <span>Target date: <span className="text-slate-800 dark:text-zinc-300">{selectedJR.target_date || '—'}</span></span>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* Empty State */
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-white dark:bg-white/[0.03] border border-blue-100 dark:border-white/[0.06] flex items-center justify-center mx-auto mb-4">
                <FileText className="w-8 h-8 text-slate-400 dark:text-zinc-600" />
              </div>
              <h3 className="text-lg font-semibold text-slate-700 dark:text-zinc-300">Create your first JR</h3>
              <p className="text-sm text-slate-500 dark:text-zinc-500 mt-1 max-w-sm">Fill out the brief on the left or select an existing JR from "My JRs" to preview it here.</p>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}