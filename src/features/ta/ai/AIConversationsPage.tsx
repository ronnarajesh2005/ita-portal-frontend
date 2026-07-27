import { useState, useRef, useEffect, type MouseEvent } from 'react';
import { motion } from 'framer-motion';
import {
  Bot, Send, User, FileText, Search, GitBranch, BarChart3,
  Sparkles, ChevronRight, Loader2, Trash2
} from 'lucide-react';
import { api } from '../../../lib/api';

// ── Types ──────────────────────────────────────────────────

interface Message {
  id: number;
  role: 'user' | 'ai';
  content: string;
  timestamp: string;
  isError?: boolean;
}

type AgentId = 'jr-drafter' | 'screener' | 'pipeline' | 'report';

interface Conversation {
  id: number;
  agentId: AgentId;
  agent: string;
  agentIcon: typeof FileText;
  agentColor: string;
  topic: string;
  messages: Message[];
  loaded?: boolean; // whether this conversation's messages have been fetched
}

interface QueryResponse {
  success: boolean;
  data: { answer: string; scope: string };
}

interface AssistResponse {
  success: boolean;
  data: { answer: string };
}

// Shapes returned by the /conversations endpoints.
interface ConvRow {
  conversation_id: number;
  agent_id: AgentId;
  agent_name: string;
  topic: string;
  created_at: string;
  updated_at: string;
}
interface MsgRow {
  message_id: number;
  role: 'user' | 'ai';
  content: string;
  is_error: number;
  created_at: string;
}
interface ListResponse { success: boolean; data: ConvRow[]; }
interface ConvWithMessages { success: boolean; data: { conversation: ConvRow; messages: MsgRow[] }; }

// ── Agent Definitions ────────────────────────────────────────
// All four are real Gemini calls grounded in real DB data.

const agents: { id: AgentId; name: string; icon: typeof FileText; color: string; desc: string }[] = [
  { id: 'jr-drafter', name: 'JR Drafter Agent', icon: FileText, color: '#6366f1', desc: 'Create & refine job requisitions' },
  { id: 'screener', name: 'Screener Agent', icon: Search, color: '#a78bfa', desc: 'Q&A over already-screened candidates' },
  { id: 'pipeline', name: 'Pipeline Tracker', icon: GitBranch, color: '#22c55e', desc: 'Q&A over real pipeline & interview data' },
  { id: 'report', name: 'Report Generator', icon: BarChart3, color: '#f59e0b', desc: 'Generate insights & reports' },
];

// agent_id -> definition, so a conversation loaded from the DB (which only
// stores the id) can recover its icon/colour.
const agentById: Record<string, typeof agents[number]> = Object.fromEntries(
  agents.map((a) => [a.id, a])
);

const greetings: Record<AgentId, string> = {
  'jr-drafter': 'Hi! I can help with general JR questions here. For actually drafting or refining a job requisition, head to the JR Workspace — that\'s where changes get saved to the database.',
  'screener': 'Ask me about candidates that have already been screened via the Screener page — e.g. top matches for a role, or who has skill gaps. I answer from real scores, but I don\'t re-score anyone — those numbers come from the rule-based scorer at screening time, not from me.',
  'pipeline': 'Ask me about real pipeline and interview data — who\'s been sitting in a stage a while, or what interviews are coming up. Note: this system has no real SLA/deadline field, so I\'ll talk in terms of actual elapsed time, not breach status.',
  'report': 'Ask me anything about your recruitment data — placements, conversion rates, stalled JRs, client hiring. I\'ll answer using your real numbers, powered by Gemini.',
};

const suggestedByAgent: Record<AgentId, string[]> = {
  'jr-drafter': ['What makes a good JR?', 'How should I describe a senior role?'],
  'screener': ['Who are my top scored candidates?', 'Any candidates with big skill gaps?'],
  'pipeline': ['Who has been in a stage the longest?', 'What interviews are coming up?'],
  'report': ['My placement ratio this month', 'Which JRs have stalled?', 'Client-wise hiring velocity'],
};

const endpointByAgent: Record<AgentId, string> = {
  'jr-drafter': '/ai/assist',
  'screener': '/ai/screener-query',
  'pipeline': '/ai/pipeline-query',
  'report': '/ai/report-query',
};

// ── Helpers ────────────────────────────────────────────────

const fmtTime = (iso?: string) =>
  (iso ? new Date(iso) : new Date()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const toMessage = (m: MsgRow): Message => ({
  id: m.message_id,
  role: m.role,
  content: m.content,
  timestamp: fmtTime(m.created_at),
  isError: !!m.is_error,
});

const toConversation = (row: ConvRow, messages: Message[] = [], loaded = false): Conversation => {
  const def = agentById[row.agent_id] ?? agents[0]!;
  return {
    id: row.conversation_id,
    agentId: row.agent_id,
    agent: row.agent_name,
    agentIcon: def.icon,
    agentColor: def.color,
    topic: row.topic,
    messages,
    loaded,
  };
};

// ── Main Page ──────────────────────────────────────────────

export default function AIConversationsPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  // Flips to true if any save/load call fails, so we tell the user their
  // history isn't persisting rather than silently pretending it is.
  const [persistError, setPersistError] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  // Client-side ids for optimistic messages shown before a reload replaces
  // them with real DB ids. Negative so they never collide with server ids.
  const tmpIdRef = useRef(-1);
  const tmpId = () => tmpIdRef.current--;

  // Load this user's saved conversations on mount.
  useEffect(() => {
    (async () => {
      try {
        const res = await api.get<ListResponse>('/conversations');
        setConversations(res.data.map((r) => toConversation(r)));
      } catch {
        setPersistError(true);
      }
    })();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedConv?.messages]);

  const updateConv = (updated: Conversation) => {
    setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setSelectedConv(updated);
  };

  // Best-effort persist: never blocks the UI, but records that saving broke.
  const persist = (call: () => Promise<unknown>) => {
    call().catch(() => setPersistError(true));
  };

  // Delete a conversation (and its messages). Removes it optimistically;
  // only calls the server for persisted (positive-id) conversations.
  const removeConversation = async (conv: Conversation, e: MouseEvent) => {
    e.stopPropagation(); // don't also select the row
    setConversations((prev) => prev.filter((c) => c.id !== conv.id));
    if (selectedConv?.id === conv.id) setSelectedConv(null);
    if (conv.id > 0) {
      try {
        await api.delete(`/conversations/${conv.id}`);
      } catch {
        setPersistError(true);
      }
    }
  };

  // Open an existing conversation, lazily fetching its messages once.
  const selectConversation = async (conv: Conversation) => {
    setSelectedConv(conv);
    if (conv.loaded) return;
    try {
      const res = await api.get<ConvWithMessages>(`/conversations/${conv.id}/messages`);
      updateConv({ ...conv, messages: res.data.messages.map(toMessage), loaded: true });
    } catch {
      setPersistError(true);
    }
  };

  const startConversation = async (agentDef: typeof agents[number]) => {
    try {
      const res = await api.post<ConvWithMessages>('/conversations', {
        agent_id: agentDef.id,
        agent_name: agentDef.name,
        greeting: greetings[agentDef.id],
      });
      const conv = toConversation(res.data.conversation, res.data.messages.map(toMessage), true);
      setConversations((prev) => [conv, ...prev]);
      setSelectedConv(conv);
    } catch {
      // Server/DB unavailable — still let the user chat, but locally only.
      // persistError makes the UI say so honestly.
      setPersistError(true);
      const conv: Conversation = {
        id: tmpId(),
        agentId: agentDef.id,
        agent: agentDef.name,
        agentIcon: agentDef.icon,
        agentColor: agentDef.color,
        topic: 'New conversation',
        loaded: true,
        messages: [
          { id: tmpId(), role: 'ai', content: greetings[agentDef.id], timestamp: fmtTime() },
        ],
      };
      setConversations((prev) => [conv, ...prev]);
      setSelectedConv(conv);
    }
  };

  const handleSend = async () => {
    if (!inputValue.trim() || !selectedConv) return;
    const content = inputValue;
    setInputValue('');
    const convId = selectedConv.id;

    const userMsg: Message = {
      id: tmpId(),
      role: 'user',
      content,
      timestamp: fmtTime(),
    };
    let working: Conversation = {
      ...selectedConv,
      topic: selectedConv.messages.length <= 1 ? content.slice(0, 40) : selectedConv.topic,
      messages: [...selectedConv.messages, userMsg],
    };
    updateConv(working);
    setIsTyping(true);

    // Persist the user's message (fire-and-forget).
    persist(() => api.post(`/conversations/${convId}/messages`, { role: 'user', content }));

    const endpoint = endpointByAgent[selectedConv.agentId];

    try {
      let answer: string;
      if (selectedConv.agentId === 'jr-drafter') {
        const res = await api.post<AssistResponse>(endpoint, { message: content, agent: 'JR Drafter' });
        answer = res.data.answer;
      } else {
        const res = await api.post<QueryResponse>(endpoint, { question: content });
        answer = res.data.answer;
      }

      const aiMsg: Message = {
        id: tmpId(),
        role: 'ai',
        content: answer,
        timestamp: fmtTime(),
      };
      working = { ...working, messages: [...working.messages, aiMsg] };
      updateConv(working);
      persist(() => api.post(`/conversations/${convId}/messages`, { role: 'ai', content: answer }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      const errContent = `Error: ${message}`;
      const aiMsg: Message = {
        id: tmpId(),
        role: 'ai',
        content: errContent,
        timestamp: fmtTime(),
        isError: true,
      };
      working = { ...working, messages: [...working.messages, aiMsg] };
      updateConv(working);
      persist(() => api.post(`/conversations/${convId}/messages`, { role: 'ai', content: errContent, is_error: true }));
    } finally {
      setIsTyping(false);
    }
  };

  const filteredConversations = conversations.filter((c) =>
    c.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.agent.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const quickActions = selectedConv ? suggestedByAgent[selectedConv.agentId] : [];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-4 h-[calc(100vh-7rem)]">
      {/* ── Left Panel: Conversation List ── */}
      <div className="w-80 shrink-0 flex flex-col rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl overflow-hidden">
        <div className="p-4 border-b border-blue-100 dark:border-white/[0.06]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">Conversations</h2>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-zinc-600" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          {persistError ? (
            <p className="text-[9px] text-amber-500 dark:text-amber-400 mt-2">Heads up: chat history isn't being saved right now — the server or database may be unavailable.</p>
          ) : (
            <p className="text-[9px] text-slate-400 dark:text-zinc-600 mt-2">Conversations are saved to your account and restored when you come back.</p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Existing Conversations */}
          {filteredConversations.length > 0 && (
            <div className="p-2">
              {filteredConversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => selectConversation(conv)}
                  className={`group mb-1 p-3 rounded-lg cursor-pointer transition-all flex items-start gap-2 ${selectedConv?.id === conv.id ? 'bg-blue-50 dark:bg-white/[0.06] border border-blue-100 dark:border-white/[0.1]' : 'hover:bg-blue-50/60 dark:hover:bg-white/[0.03] border border-transparent'}`}
                >
                  <conv.agentIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: conv.agentColor }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: conv.agentColor }}>{conv.agent}</p>
                    <p className="text-xs text-slate-700 dark:text-zinc-300 truncate mt-0.5">{conv.topic}</p>
                  </div>
                  <button
                    onClick={(e) => removeConversation(conv, e)}
                    className="opacity-0 group-hover:opacity-100 shrink-0 p-1 rounded text-slate-400 dark:text-zinc-600 hover:text-red-500 dark:hover:text-red-400 transition-all"
                    title="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Start New Section */}
          <div className="p-4 border-t border-blue-100 dark:border-white/[0.06] mt-2">
            <p className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider mb-3">Start New Conversation</p>
            <div className="space-y-2">
              {agents.map((agent) => (
                <button key={agent.id} onClick={() => startConversation(agent)} className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-blue-50 dark:hover:bg-white/[0.04] transition-colors group">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${agent.color}15` }}>
                    <agent.icon className="w-4 h-4" style={{ color: agent.color }} />
                  </div>
                  <div className="text-left flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-700 dark:text-zinc-300">{agent.name}</p>
                    <p className="text-[10px] text-slate-400 dark:text-zinc-600 truncate">{agent.desc}</p>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-zinc-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Right Panel: Chat ── */}
      <div className="flex-1 rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] backdrop-blur-xl overflow-hidden flex flex-col">
        {selectedConv ? (
          <>
            {/* Chat Header */}
            <div className="flex items-center gap-3 px-5 py-4 border-b border-blue-100 dark:border-white/[0.06]">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${selectedConv.agentColor}15` }}>
                <selectedConv.agentIcon className="w-5 h-5" style={{ color: selectedConv.agentColor }} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">{selectedConv.agent}</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-500">{selectedConv.topic}</p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: selectedConv.agentColor }} />
                  <span className="relative inline-flex rounded-full h-2 w-2" style={{ backgroundColor: selectedConv.agentColor }} />
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400">Powered by Gemini</span>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {selectedConv.messages.map((msg) => (
                <motion.div key={msg.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}>
                  {msg.role === 'ai' && (
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-1" style={{ backgroundColor: `${selectedConv.agentColor}15` }}>
                      <Bot className="w-4 h-4" style={{ color: selectedConv.agentColor }} />
                    </div>
                  )}
                  <div className={`max-w-[75%] px-4 py-3 rounded-xl text-sm leading-relaxed ${msg.isError ? 'bg-red-50 dark:bg-red-500/5 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400' : msg.role === 'ai' ? 'bg-blue-50/60 dark:bg-white/[0.04] border border-blue-100 dark:border-white/[0.06] text-slate-700 dark:text-zinc-300' : 'bg-indigo-600 text-white'}`}
                    style={msg.role === 'ai' && !msg.isError ? { borderColor: `${selectedConv.agentColor}20` } : undefined}
                  >
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                    <p className={`text-[9px] mt-2 ${msg.role === 'ai' ? 'text-slate-400 dark:text-zinc-600' : 'text-indigo-200'}`}>{msg.timestamp}</p>
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-lg bg-slate-300 dark:bg-zinc-700 flex items-center justify-center shrink-0 mt-1">
                      <User className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                    </div>
                  )}
                </motion.div>
              ))}
              {isTyping && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: `${selectedConv.agentColor}15` }}>
                    <Bot className="w-4 h-4" style={{ color: selectedConv.agentColor }} />
                  </div>
                  <div className="px-4 py-3 rounded-xl bg-blue-50/60 dark:bg-white/[0.04] border flex items-center gap-2" style={{ borderColor: `${selectedConv.agentColor}20` }}>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: selectedConv.agentColor }} />
                    <span className="text-xs text-slate-500 dark:text-zinc-400">Thinking...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick Actions */}
            {quickActions.length > 0 && (
              <div className="px-5 pb-2 flex gap-2 flex-wrap">
                {quickActions.map((action) => (
                  <button key={action} onClick={() => setInputValue(action)} className="text-[10px] px-2.5 py-1 rounded-full border text-slate-500 dark:text-zinc-400 hover:bg-blue-50 dark:hover:bg-white/5 transition-colors" style={{ borderColor: `${selectedConv.agentColor}30` }}>
                    {action}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div className="p-4 border-t border-blue-100 dark:border-white/[0.06]">
              <div className="flex gap-2">
                <input
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !isTyping && handleSend()}
                  placeholder={`Message ${selectedConv.agent}...`}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-blue-50 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-sm text-slate-900 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
                <button onClick={handleSend} disabled={!inputValue.trim() || isTyping} className="px-4 py-2.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-30 transition-all">
                  {isTyping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </>
        ) : (
          /* Empty State */
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center max-w-sm">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-purple-200 dark:border-purple-500/10 flex items-center justify-center mx-auto mb-4">
                <Sparkles className="w-8 h-8 text-purple-500 dark:text-purple-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-700 dark:text-zinc-300">Start a Conversation</h3>
              <p className="text-sm text-slate-500 dark:text-zinc-500 mt-2">Pick an agent below to start — all four are real AI, powered by Gemini and grounded in your real data.</p>
              <div className="grid grid-cols-2 gap-3 mt-6">
                {agents.map((agent) => (
                  <button key={agent.id} onClick={() => startConversation(agent)} className="p-4 rounded-xl border border-blue-100 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] hover:bg-blue-50 dark:hover:bg-white/[0.06] transition-all text-center">
                    <agent.icon className="w-6 h-6 mx-auto mb-2" style={{ color: agent.color }} />
                    <p className="text-xs font-medium text-slate-700 dark:text-zinc-300">{agent.name}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
