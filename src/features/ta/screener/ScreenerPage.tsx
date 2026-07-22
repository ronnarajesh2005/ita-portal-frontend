import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, FileText, X, ChevronDown, ChevronUp, Eye, UserPlus, XCircle,
  Sparkles, Bot, Check, ArrowUpDown, Target, BarChart3, Award,
  GraduationCap, Loader2, AlertTriangle
} from 'lucide-react';
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  ResponsiveContainer, Legend, Tooltip
} from 'recharts';
import {
  useJRList, useScreenedCandidates, useAnalyzeCVs, useUpdateCandidateStatus,
  type CandidateRecord,
} from '@/hooks/useScreener';

// ── Derived display types ────────────────────────────────────────────────────

type DisplayStatus = 'New' | 'Shortlisted' | 'Rejected' | 'Review';

function deriveStatus(c: CandidateRecord): DisplayStatus {
  if (c.status === 'rejected') return 'Rejected';
  if (c.pipeline_stage === 'shortlisted' || c.status === 'hired') return 'Shortlisted';
  const score = c.score?.matchScore ?? 0;
  if (score >= 85) return 'Shortlisted';
  if (score >= 70) return 'Review';
  return 'New';
}

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '??';
}

function getScoreColor(score: number) {
  if (score >= 85) return '#22c55e';
  if (score >= 70) return '#f59e0b';
  return '#ef4444';
}

function getScoreTextClass(score: number) {
  if (score >= 85) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 70) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

const statusColors: Record<string, string> = {
  New: 'bg-blue-500/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400',
  Shortlisted: 'bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400',
  Rejected: 'bg-red-500/15 text-red-600 dark:bg-red-500/20 dark:text-red-400',
  Review: 'bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400',
};

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white dark:bg-[#18181f] border border-blue-100 dark:border-[#27272a] rounded-lg px-3 py-2 text-xs shadow-xl">
      {payload.map((p: any, i: number) => (
        <p key={i} style={{ color: p.color }}>{p.name}: <span className="text-slate-900 dark:text-[#fafafa] font-medium">{p.value}%</span></p>
      ))}
    </div>
  );
};

// ── Component ────────────────────────────────────────────────────────────────

export default function ScreenerPage() {
  const [activeTab, setActiveTab] = useState<'upload' | 'shortlists' | 'comparison'>('upload');
  const [selectedJR, setSelectedJR] = useState<string>('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'matchScore'>('matchScore');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [comparedIds, setComparedIds] = useState<number[]>([]);
  const [rejectTarget, setRejectTarget] = useState<{ id: number; name: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: jrListData, isLoading: jrLoading } = useJRList();
  const jrOptions = jrListData?.data ?? [];
  const activeJR = selectedJR || (jrOptions[0]?.jr_id ? String(jrOptions[0].jr_id) : '');

  const { candidates, isLoading: candidatesLoading, isError: candidatesError } = useScreenedCandidates(activeJR || undefined);
  const analyzeMutation = useAnalyzeCVs();
  const updateStatus = useUpdateCandidateStatus();

  // Rejected candidates are removed from the main screening list once
  // confirmed — they still exist in the DB with status='rejected', just
  // not shown here anymore. Shortlists/Comparison tabs are unaffected.
  const visibleCandidates = candidates.filter(c => c.status !== 'rejected');

  const sortedCandidates = [...visibleCandidates].sort((a, b) => {
    const mul = sortDir === 'asc' ? 1 : -1;
    return ((a.score?.matchScore ?? 0) - (b.score?.matchScore ?? 0)) * mul;
  });

  const comparedData = comparedIds.map(id => candidates.find(c => c.candidate_id === id)).filter(Boolean) as CandidateRecord[];
  const radarColors = ['#6366f1', '#22c55e', '#f59e0b'];

  const radarData = [
    { dimension: 'Skills', ...Object.fromEntries(comparedData.map(c => [c.full_name, c.score?.skillMatch ?? 0])) },
    { dimension: 'Experience', ...Object.fromEntries(comparedData.map(c => [c.full_name, c.score?.experienceFit ?? 0])) },
    { dimension: 'Match', ...Object.fromEntries(comparedData.map(c => [c.full_name, c.score?.matchScore ?? 0])) },
  ];

  const toggleSort = () => setSortDir(d => d === 'asc' ? 'desc' : 'asc');

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    const valid = Array.from(files).filter(f => /\.(pdf|docx|txt)$/i.test(f.name));
    setPendingFiles(prev => [...prev, ...valid].slice(0, 10));
  };

  const handleScreen = () => {
    if (!activeJR || pendingFiles.length === 0) return;
    analyzeMutation.mutate({ jrId: activeJR, files: pendingFiles }, {
      onSuccess: () => setPendingFiles([]),
    });
  };

  const toggleCompare = (id: number) => {
    setComparedIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const confirmReject = () => {
    if (!rejectTarget) return;
    updateStatus.mutate(
      { candidateId: rejectTarget.id, status: 'rejected' },
      { onSuccess: () => setRejectTarget(null) }
    );
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#09090b] text-slate-900 dark:text-[#fafafa] px-4 md:px-8 py-6 transition-colors">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-xl bg-purple-500/20 relative">
            <Bot size={20} className="text-purple-500 dark:text-purple-400" />
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-white dark:border-[#09090b]" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2">Screener Agent <Sparkles size={16} className="text-purple-500 dark:text-purple-400" /></h1>
            <p className="text-xs text-slate-500 dark:text-[#a1a1aa]">AI-powered CV analysis and candidate matching</p>
          </div>
        </div>
        <div className="flex bg-blue-50 dark:bg-white/5 rounded-lg p-0.5 w-fit">
          {[
            { key: 'upload', label: 'Upload & Screen' },
            { key: 'shortlists', label: 'Shortlists' },
            { key: 'comparison', label: 'Comparison' },
          ].map(t => (
            <button key={t.key} onClick={() => setActiveTab(t.key as any)} className={`text-xs font-medium px-4 py-2 rounded-md transition-all ${activeTab === t.key ? 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400' : 'text-slate-500 hover:text-slate-800 dark:text-[#a1a1aa] dark:hover:text-[#fafafa]'}`}>
              {t.label}
            </button>
          ))}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {/* ════════ Upload & Screen Tab ════════ */}
        {activeTab === 'upload' && (
          <motion.div key="upload" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            {/* JR Selector */}
            <div className="mb-4">
              <label className="text-[10px] text-slate-500 dark:text-[#a1a1aa] uppercase tracking-wider mb-1 block">Screen Against JR</label>
              <select
                value={activeJR}
                onChange={e => setSelectedJR(e.target.value)}
                disabled={jrLoading || jrOptions.length === 0}
                className="bg-white dark:bg-white/5 border border-blue-100 dark:border-[#27272a] rounded-lg px-3 py-2.5 text-sm text-slate-900 dark:text-[#fafafa] focus:outline-none focus:border-indigo-500/50 w-full max-w-md disabled:opacity-50"
              >
                {jrOptions.length === 0 && <option value="">{jrLoading ? 'Loading open JRs…' : 'No open job requisitions'}</option>}
                {jrOptions.map(o => <option key={o.jr_id} value={String(o.jr_id)}>{o.jr_title}</option>)}
              </select>
            </div>

            {/* Upload Zone */}
            <div
              onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={e => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files); }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-12 text-center mb-4 transition-colors cursor-pointer ${isDragging ? 'border-indigo-500/60 bg-indigo-500/5' : 'border-blue-200 dark:border-[#27272a] hover:border-indigo-500/30'}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt"
                className="hidden"
                onChange={e => handleFiles(e.target.files)}
              />
              <Upload size={40} className="mx-auto text-slate-400 dark:text-[#a1a1aa] mb-3" />
              <p className="text-sm font-medium mb-1">Drop CVs here or click to browse</p>
              <p className="text-xs text-slate-500 dark:text-[#a1a1aa]">Accepted: PDF, DOCX, TXT · Max 10 files</p>
            </div>

            {/* Pending Files */}
            {pendingFiles.length > 0 && (
              <div className="mb-4 p-4 bg-blue-50/40 dark:bg-white/[0.02] border border-blue-100 dark:border-[#27272a] rounded-xl">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-semibold">{pendingFiles.length} file(s) ready to screen</p>
                  <button
                    onClick={handleScreen}
                    disabled={!activeJR || analyzeMutation.isPending}
                    className="flex items-center gap-2 text-xs font-medium bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 px-3 py-1.5 rounded-lg hover:bg-indigo-500/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {analyzeMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    {analyzeMutation.isPending ? 'Screening…' : 'Screen Candidates'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {pendingFiles.map((f, i) => (
                    <span key={`${f.name}-${i}`} className="flex items-center gap-1.5 text-[10px] bg-white dark:bg-white/5 border border-blue-100 dark:border-[#27272a] px-2 py-1 rounded-lg">
                      <FileText size={10} className="text-indigo-500 dark:text-indigo-400" /> {f.name}
                      <X size={10} className="cursor-pointer hover:text-red-500 dark:hover:text-red-400" onClick={() => setPendingFiles(prev => prev.filter((_, idx) => idx !== i))} />
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Analyze errors */}
            {analyzeMutation.isSuccess && analyzeMutation.data.errors?.length > 0 && (
              <div className="mb-4 flex items-start gap-2 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                <AlertTriangle size={14} className="text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-700 dark:text-amber-300">
                  {analyzeMutation.data.errors.map(e => <p key={e.fileName}>{e.fileName}: {e.error}</p>)}
                </div>
              </div>
            )}
            {analyzeMutation.isError && (
              <div className="mb-4 flex items-start gap-2 bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                <AlertTriangle size={14} className="text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-700 dark:text-red-300">{analyzeMutation.error instanceof Error ? analyzeMutation.error.message : 'Screening failed'}</p>
              </div>
            )}

            {/* Results Table */}
            <div className="bg-white dark:bg-white/[0.02] border border-blue-100 dark:border-[#27272a] rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#27272a]">
                <p className="text-xs font-semibold">{candidatesLoading ? 'Loading…' : `${visibleCandidates.length} screened candidate(s) for this JR`}</p>
                {!candidatesLoading && <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1"><Check size={10} /> Live from candidates table</span>}
              </div>

              {candidatesError ? (
                <div className="py-16 text-center text-xs text-red-500 dark:text-red-400">Couldn't load candidates for this JR.</div>
              ) : candidatesLoading ? (
                <div className="py-16 text-center"><Loader2 size={24} className="mx-auto text-indigo-500 dark:text-indigo-400 animate-spin" /></div>
              ) : visibleCandidates.length === 0 ? (
                <div className="py-16 text-center">
                  <Bot size={32} className="mx-auto text-slate-200 dark:text-[#27272a] mb-3" />
                  <p className="text-xs text-slate-500 dark:text-[#a1a1aa]">No candidates screened yet for this JR</p>
                  <p className="text-[10px] text-slate-400 dark:text-[#52525b] mt-1">Upload CVs above to run the AI screener</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_0.8fr_0.8fr] gap-2 px-4 py-3 border-b border-blue-100 dark:border-[#27272a] text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#a1a1aa] font-medium">
                    <span>Candidate</span>
                    <button onClick={toggleSort} className="flex items-center gap-1 hover:text-slate-800 dark:hover:text-[#fafafa]">Match Score <ArrowUpDown size={10} /></button>
                    <span>Experience Fit</span>
                    <span>Skill Match</span>
                    <span>Status</span>
                    <span>Actions</span>
                  </div>
                  {sortedCandidates.map(c => {
                    const status = deriveStatus(c);
                    const matchScore = c.score?.matchScore ?? 0;
                    const experienceFit = c.score?.experienceFit ?? 0;
                    const skillMatch = c.score?.skillMatch ?? 0;
                    const isExpanded = expandedRow === String(c.candidate_id);
                    return (
                      <div key={c.candidate_id}>
                        <div
                          onClick={() => setExpandedRow(isExpanded ? null : String(c.candidate_id))}
                          className="grid grid-cols-[2fr_1fr_1fr_1fr_0.8fr_0.8fr] gap-2 px-4 py-3 border-b border-blue-100 dark:border-[#27272a] hover:bg-blue-50/60 dark:hover:bg-white/[0.03] cursor-pointer transition-colors items-center"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-indigo-500/20 flex items-center justify-center text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">{initials(c.full_name)}</div>
                            <div className="min-w-0">
                              <p className="text-xs font-medium truncate">{c.full_name}</p>
                              <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa] truncate">{c.current_title || 'Title unknown'}{c.current_company ? ` at ${c.current_company}` : ''}</p>
                            </div>
                            {isExpanded ? <ChevronUp size={12} className="shrink-0 text-slate-400 dark:text-[#a1a1aa]" /> : <ChevronDown size={12} className="shrink-0 text-slate-400 dark:text-[#a1a1aa]" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${matchScore}%`, backgroundColor: getScoreColor(matchScore) }} />
                              </div>
                              <span className={`text-xs font-bold ${getScoreTextClass(matchScore)}`}>{matchScore}%</span>
                            </div>
                          </div>
                          <div className={`text-xs ${getScoreTextClass(experienceFit)}`}>{experienceFit}%</div>
                          <div className={`text-xs ${getScoreTextClass(skillMatch)}`}>{skillMatch}%</div>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium w-fit ${statusColors[status]}`}>{status}</span>
                          <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                            <button
                              onClick={() => updateStatus.mutate({ candidateId: c.candidate_id, pipeline_stage: 'shortlisted' })}
                              className="p-1 rounded hover:bg-emerald-500/20 text-slate-400 dark:text-[#a1a1aa] hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors" title="Shortlist"
                            ><UserPlus size={12} /></button>
                            <button
                              onClick={() => setRejectTarget({ id: c.candidate_id, name: c.full_name })}
                              className="p-1 rounded hover:bg-red-500/20 text-slate-400 dark:text-[#a1a1aa] hover:text-red-600 dark:hover:text-red-400 transition-colors" title="Reject"
                            ><XCircle size={12} /></button>
                            <button className="p-1 rounded hover:bg-indigo-500/20 text-slate-400 dark:text-[#a1a1aa] hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors" title="View Detail"><Eye size={12} /></button>
                          </div>
                        </div>
                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                              <div className="px-6 py-4 bg-blue-50/40 dark:bg-white/[0.02] border-b border-blue-100 dark:border-[#27272a]">
                                <div className="flex items-start gap-2 mb-3">
                                  <Sparkles size={12} className="text-purple-500 dark:text-purple-400 mt-0.5 shrink-0" />
                                  <div>
                                    <p className="text-[10px] uppercase tracking-wider text-purple-600 dark:text-purple-400 font-semibold mb-1">AI Reasoning</p>
                                    <p className="text-xs text-slate-600 dark:text-[#a1a1aa] leading-relaxed">{c.notes || 'No reasoning recorded.'}</p>
                                  </div>
                                </div>
                                {(c.skill_gaps?.length ?? 0) > 0 && (
                                  <div className="flex flex-wrap gap-1.5 mb-2">
                                    <span className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">Skill gaps:</span>
                                    {c.skill_gaps!.map(s => (
                                      <span key={s} className="text-[10px] bg-red-500/15 text-red-600 dark:text-red-300 px-2 py-0.5 rounded">{s}</span>
                                    ))}
                                  </div>
                                )}
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  <span className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">Skills:</span>
                                  {(c.skills ?? []).map(s => (
                                    <span key={s} className="text-[10px] bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 px-2 py-0.5 rounded">{s}</span>
                                  ))}
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa] mt-2 flex items-center gap-1">
                                  <GraduationCap size={10} /> {c.education || 'Education unknown'} · {c.total_years_experience ?? '?'} yrs experience
                                </p>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </motion.div>
        )}

        {/* ════════ Shortlists Tab ════════ */}
        {activeTab === 'shortlists' && (
          <motion.div key="shortlists" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <h2 className="text-sm font-semibold mb-4">Shortlisted Candidates</h2>
            {candidatesLoading ? (
              <div className="py-16 text-center"><Loader2 size={24} className="mx-auto text-indigo-500 dark:text-indigo-400 animate-spin" /></div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {candidates.filter(c => deriveStatus(c) === 'Shortlisted').map(c => {
                  const matchScore = c.score?.matchScore ?? 0;
                  return (
                    <motion.div key={c.candidate_id} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-white/5 backdrop-blur-xl border border-blue-100 dark:border-white/10 rounded-xl p-4 hover:bg-blue-50/40 dark:hover:bg-white/[0.07] transition-colors group">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center text-sm font-bold text-indigo-600 dark:text-indigo-400">{initials(c.full_name)}</div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{c.full_name}</p>
                          <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">{c.total_years_experience ?? '?'} yrs experience</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mb-3">
                        <span className={`text-lg font-bold ${getScoreTextClass(matchScore)}`}>{matchScore}%</span>
                        <span className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">match</span>
                      </div>
                      <div className="flex flex-wrap gap-1 mb-3">
                        {(c.skills ?? []).slice(0, 4).map(s => (
                          <span key={s} className="text-[9px] bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 px-1.5 py-0.5 rounded">{s}</span>
                        ))}
                        {(c.skills?.length ?? 0) > 4 && <span className="text-[9px] text-slate-400 dark:text-[#a1a1aa]">+{(c.skills!.length - 4)}</span>}
                      </div>
                      <div className="mb-3">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-[#a1a1aa] mb-1">
                          <span>Match Score</span>
                          <span style={{ color: getScoreColor(matchScore) }}>{matchScore}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all" style={{ width: `${matchScore}%`, backgroundColor: getScoreColor(matchScore) }} />
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
                {candidates.filter(c => deriveStatus(c) === 'Shortlisted').length === 0 && (
                  <p className="text-xs text-slate-400 dark:text-[#a1a1aa] col-span-full text-center py-10">No shortlisted candidates for this JR yet.</p>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* ════════ Comparison Tab ════════ */}
        {activeTab === 'comparison' && (
          <motion.div key="comparison" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <h2 className="text-sm font-semibold">Candidate Comparison</h2>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] text-slate-500 dark:text-[#a1a1aa]">Pick up to 3:</span>
                {candidates.map(c => (
                  <button
                    key={c.candidate_id}
                    onClick={() => toggleCompare(c.candidate_id)}
                    className={`text-[10px] px-2 py-1 rounded-lg flex items-center gap-1 transition-colors ${comparedIds.includes(c.candidate_id) ? 'bg-indigo-500/30 text-indigo-700 dark:text-indigo-300' : 'bg-blue-50 dark:bg-white/5 text-slate-500 dark:text-[#a1a1aa] hover:bg-blue-100 dark:hover:bg-white/10'}`}
                  >
                    {c.full_name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {comparedData.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-[#a1a1aa] text-center py-16">Select candidates above to compare them.</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-white/5 backdrop-blur-xl border border-blue-100 dark:border-white/10 rounded-xl p-5">
                  <h3 className="text-xs font-semibold mb-4 flex items-center gap-2"><Target size={14} className="text-indigo-500 dark:text-indigo-400" /> Comparison Radar</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <RadarChart data={radarData}>
                      <PolarGrid stroke="#e2e8f0" className="dark:stroke-[#27272a]" />
                      <PolarAngleAxis dataKey="dimension" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <PolarRadiusAxis tick={{ fill: '#94a3b8', fontSize: 9 }} domain={[0, 100]} />
                      {comparedData.map((c, i) => (
                        <Radar key={c.candidate_id} name={c.full_name} dataKey={c.full_name} stroke={radarColors[i]} fill={radarColors[i]} fillOpacity={0.15} strokeWidth={2} />
                      ))}
                      <Legend formatter={v => <span className="text-xs text-slate-500 dark:text-[#a1a1aa]">{v}</span>} />
                      <Tooltip content={<CustomTooltip />} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                <div className="bg-white dark:bg-white/5 backdrop-blur-xl border border-blue-100 dark:border-white/10 rounded-xl p-5">
                  <h3 className="text-xs font-semibold mb-4 flex items-center gap-2"><BarChart3 size={14} className="text-emerald-500 dark:text-emerald-400" /> Detailed Breakdown</h3>
                  <div className="space-y-4">
                    {[
                      { label: 'Match Score', get: (c: CandidateRecord) => c.score?.matchScore ?? 0 },
                      { label: 'Skills Match', get: (c: CandidateRecord) => c.score?.skillMatch ?? 0 },
                      { label: 'Experience Fit', get: (c: CandidateRecord) => c.score?.experienceFit ?? 0 },
                    ].map(dim => (
                      <div key={dim.label}>
                        <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa] uppercase tracking-wider mb-2">{dim.label}</p>
                        {comparedData.map((c, i) => {
                          const val = dim.get(c);
                          const isMax = val === Math.max(...comparedData.map(dim.get));
                          return (
                            <div key={c.candidate_id} className="flex items-center gap-2 mb-1.5">
                              <span className="text-[10px] w-20 truncate" style={{ color: radarColors[i] }}>{c.full_name.split(' ')[0]}</span>
                              <div className="flex-1 h-2 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                                <motion.div initial={{ width: 0 }} animate={{ width: `${val}%` }} transition={{ duration: 0.8 }} className="h-full rounded-full" style={{ backgroundColor: radarColors[i] }} />
                              </div>
                              <span className={`text-xs font-bold w-10 text-right ${isMax ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-[#a1a1aa]'}`}>
                                {val}%{isMax && <Award size={8} className="inline ml-0.5" />}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ))}

                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-[#a1a1aa] uppercase tracking-wider mb-2">Education</p>
                      {comparedData.map((c, i) => (
                        <div key={c.candidate_id} className="flex items-center gap-2 mb-1.5">
                          <span className="text-[10px] w-20 truncate" style={{ color: radarColors[i] }}>{c.full_name.split(' ')[0]}</span>
                          <span className="text-xs text-slate-500 dark:text-[#a1a1aa]">{c.education || 'Unknown'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Reject Confirmation Modal ────────────────────────────────── */}
      <AnimatePresence>
        {rejectTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4"
            onClick={() => !updateStatus.isPending && setRejectTarget(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={e => e.stopPropagation()}
              className="bg-white dark:bg-[#0f0f14] border border-blue-100 dark:border-[#27272a] rounded-xl p-6 max-w-sm w-full"
            >
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle size={16} className="text-red-500 dark:text-red-400" />
                <h3 className="text-sm font-semibold">Reject candidate?</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#a1a1aa] mb-5">
                Are you sure you want to reject <span className="text-slate-900 dark:text-[#fafafa] font-medium">{rejectTarget.name}</span>? This updates their status in the database and removes them from this list.
              </p>
              {updateStatus.isError && (
                <p className="text-[10px] text-red-500 dark:text-red-400 mb-3">{updateStatus.error instanceof Error ? updateStatus.error.message : 'Failed to reject candidate'}</p>
              )}
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setRejectTarget(null)}
                  disabled={updateStatus.isPending}
                  className="px-3 py-1.5 text-xs rounded-lg bg-blue-50 dark:bg-white/5 text-slate-500 dark:text-[#a1a1aa] hover:bg-blue-100 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmReject}
                  disabled={updateStatus.isPending}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-red-500/15 dark:bg-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-500/25 dark:hover:bg-red-500/30 transition-colors disabled:opacity-50"
                >
                  {updateStatus.isPending ? <Loader2 size={12} className="animate-spin" /> : <XCircle size={12} />}
                  {updateStatus.isPending ? 'Rejecting…' : 'Reject'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}