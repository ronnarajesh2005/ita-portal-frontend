import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot, Send, User, FileText, Search, GitBranch, BarChart3,
  Sparkles, ChevronRight, Loader2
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
}

interface QueryResponse {
  success: boolean;
  data: { answer: string; scope: string };
}

interface AssistResponse {
  success: boolean;
  data: { answer: string };
}

// ── Agent Definitions ────────────────────────────────────────
// All four are real Gemini calls grounded in real DB data.

const agents: { id: AgentId; name: string; icon: typeof FileText; color: string; desc: string }[] = [
  { id: 'jr-drafter', name: 'JR Drafter Agent', icon: FileText, color: '#6366f1', desc: 'Create & refine job requisitions' },
  { id: 'screener', name: 'Screener Agent', icon: Search, color: '#a78bfa', desc: 'Q&A over already-screened candidates' },
  { id: 'pipeline', name: 'Pipeline Tracker', icon: GitBranch, color: '#22c55e', desc: 'Q&A over real pipeline & interview data' },
  { id: 'report', name: 'Report Generator', icon: BarChart3, color: '#f59e0b', desc: 'Generate insights & reports' },
];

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

let nextConvId = 1;
let nextMsgId = 1;

// ── Main Page ──────────────────────────────────────────────

export default function AIConversationsPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedConv?.messages]);

  const startConversation = (agentDef: typeof agents[number]) => {
    const conv: Conversation = {
      id: nextConvId++,
      agentId: agentDef.id,
      agent: agentDef.name,
      agentIcon: agentDef.icon,
      agentColor: agentDef.color,
      topic: 'New conversation',
      messages: [
        {
          id: nextMsgId++,
          role: 'ai',
          content: greetings[agentDef.id],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ],
    };
    setConversations((prev) => [conv, ...prev]);
    setSelectedConv(conv);
  };

  const updateConv = (updated: Conversation) => {
    setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setSelectedConv(updated);
  };

  const handleSend = async () => {
    if (!inputValue.trim() || !selectedConv) return;
    const content = inputValue;
    setInputValue('');

    const userMsg: Message = {
      id: nextMsgId++,
      role: 'user',
      content,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    let working: Conversation = {
      ...selectedConv,
      topic: selectedConv.messages.length <= 1 ? content.slice(0, 40) : selectedConv.topic,
      messages: [...selectedConv.messages, userMsg],
    };
    updateConv(working);
    setIsTyping(true);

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
        id: nextMsgId++,
        role: 'ai',
        content: answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      working = { ...working, messages: [...working.messages, aiMsg] };
      updateConv(working);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      const aiMsg: Message = {
        id: nextMsgId++,
        role: 'ai',
        content: `Error: ${message}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
      };
      working = { ...working, messages: [...working.messages, aiMsg] };
      updateConv(working);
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
          <p className="text-[9px] text-slate-400 dark:text-zinc-600 mt-2">Conversations aren't saved between sessions yet — no chat history table exists.</p>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Existing Conversations */}
          {filteredConversations.length > 0 && (
            <div className="p-2">
              {filteredConversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => setSelectedConv(conv)}
                  className={`mb-1 p-3 rounded-lg cursor-pointer transition-all flex items-start gap-2 ${selectedConv?.id === conv.id ? 'bg-blue-50 dark:bg-white/[0.06] border border-blue-100 dark:border-white/[0.1]' : 'hover:bg-blue-50/60 dark:hover:bg-white/[0.03] border border-transparent'}`}
                >
                  <conv.agentIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: conv.agentColor }} />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: conv.agentColor }}>{conv.agent}</p>
                    <p className="text-xs text-slate-700 dark:text-zinc-300 truncate mt-0.5">{conv.topic}</p>
                  </div>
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