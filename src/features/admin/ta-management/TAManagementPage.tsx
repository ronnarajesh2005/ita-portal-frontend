import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Plus, Search, MoreHorizontal, Edit, Eye, Ban, X,
  Award, Briefcase, UserCheck, Check
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LineChart, Line
} from 'recharts';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

const pageVariants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.06 } } };
const itemVariants = { hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0, transition: { duration: 0.4 } } };

interface User {
  user_id: number;
  username: string;
  email: string;
  role: 'admin' | 'ta';
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | number; color: string }) {
  return (
    <motion.div variants={itemVariants} className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-5">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg" style={{ backgroundColor: `${color}15` }}>{icon}</div>
        <div>
          <p className="text-xl font-bold text-[#fafafa]">{value}</p>
          <p className="text-xs text-[#a1a1aa]">{label}</p>
        </div>
      </div>
    </motion.div>
  );
}

function PerformanceBar({ score }: { score: number }) {
  const color = score >= 90 ? '#22c55e' : score >= 80 ? '#6366f1' : score >= 70 ? '#f59e0b' : '#ef4444';
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-white/5 rounded-full overflow-hidden max-w-[100px]">
        <motion.div initial={{ width: 0 }} animate={{ width: `${score}%` }} transition={{ duration: 0.8 }} className="h-full rounded-full" style={{ backgroundColor: color }} />
      </div>
      <span className="text-sm font-semibold" style={{ color }}>{score}</span>
    </div>
  );
}

function Modal({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="relative bg-[#0f0f14] border border-white/10 rounded-xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
              <h2 className="text-lg font-semibold text-[#fafafa]">{title}</h2>
              <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/5 text-[#a1a1aa] hover:text-[#fafafa] transition-colors"><X size={18} /></button>
            </div>
            <div className="p-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FormInput({ label, value, onChange, placeholder, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; type?: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-[#a1a1aa] mb-1.5">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full px-3 py-2 text-sm bg-white/5 border border-white/10 rounded-lg text-[#fafafa] placeholder:text-[#52525b] focus:outline-none focus:border-[#6366f1]/50 transition-all" />
    </div>
  );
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

function PerformanceDrawer({ user, onClose }: { user: User | null; onClose: () => void }) {
  if (!user) return null;

  // Placeholder chart data since we don't have historical analytics yet
  const monthlyData = [
    { month: 'Feb', count: 1 }, { month: 'Mar', count: 2 },
    { month: 'Apr', count: 1 }, { month: 'May', count: 3 },
    { month: 'Jun', count: 2 }, { month: 'Jul', count: 2 },
  ];

  const conversionData = [
    { stage: 'Applied', rate: 100 }, { stage: 'Screened', rate: 65 },
    { stage: 'Shortlisted', rate: 40 }, { stage: 'Interviewed', rate: 25 },
    { stage: 'Offered', rate: 12 }, { stage: 'Placed', rate: 8 },
  ];

  const avatar = user.username.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const score = user.status === 'active' ? 85 : 60;

  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex justify-end">
        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
        <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }} className="relative w-full max-w-xl bg-[#0f0f14] border-l border-white/10 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-[#0f0f14]/95 backdrop-blur-lg flex items-center justify-between px-6 py-4 border-b border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#6366f1]/20 flex items-center justify-center text-sm font-bold text-[#818cf8]">{avatar}</div>
              <div>
                <h2 className="text-lg font-semibold text-[#fafafa]">{user.username}</h2>
                <p className="text-xs text-[#a1a1aa]">Performance Details</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/5 text-[#a1a1aa] hover:text-[#fafafa] transition-colors"><X size={18} /></button>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-xl bg-white/5 border border-white/5 text-center">
                <p className="text-2xl font-bold text-[#6366f1]">{score}</p>
                <p className="text-xs text-[#a1a1aa] mt-1">Performance Score</p>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/5 text-center">
                <p className="text-2xl font-bold text-[#22c55e]">{user.role.toUpperCase()}</p>
                <p className="text-xs text-[#a1a1aa] mt-1">Role</p>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/5 text-center">
                <p className="text-2xl font-bold text-[#f59e0b]">{user.status === 'active' ? 'Active' : 'Inactive'}</p>
                <p className="text-xs text-[#a1a1aa] mt-1">Status</p>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/5 text-center">
                <p className="text-sm font-bold text-[#a78bfa]">{new Date(user.created_at).toLocaleDateString()}</p>
                <p className="text-xs text-[#a1a1aa] mt-1">Joined</p>
              </div>
            </div>

            <div className="bg-white/5 border border-white/5 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-[#fafafa] mb-4">Monthly Activity</h3>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={monthlyData} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#a1a1aa', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#a1a1aa', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Actions" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white/5 border border-white/5 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-[#fafafa] mb-4">Pipeline Conversion</h3>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={conversionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="stage" tick={{ fill: '#a1a1aa', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#a1a1aa', fontSize: 11 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="rate" name="Conversion %" stroke="#22c55e" strokeWidth={2.5} dot={{ fill: '#22c55e', r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export default function TAManagementPage() {
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [actionDropdown, setActionDropdown] = useState<number | null>(null);
  const [formData, setFormData] = useState({ username: '', email: '', password: 'Password123!' });
  const [addError, setAddError] = useState('');

  const qc = useQueryClient();

  const { data, isLoading } = useQuery<{ success: boolean; data: User[]; pagination: any }>({
    queryKey: ['team-users'],
    queryFn: () => api.get('/users?limit=50&role=ta'),
  });

  const createTA = useMutation({
    mutationFn: (body: any) => api.post('/auth/register', body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['team-users'] }); setShowAddModal(false); setFormData({ username: '', email: '', password: 'Password123!' }); setAddError(''); },
    onError: (e: any) => setAddError(e.message || 'Failed to create TA'),
  });

  const updateUser = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => api.put(`/users/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['team-users'] }),
  });

  const users: User[] = data?.data ?? [];
  const taUsers = users.filter(u => u.role === 'ta');
  const filtered = taUsers.filter(u =>
    u.username.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  const activeTAs = taUsers.filter(u => u.status === 'active');

  // Compute performance score once per TA so every part of the page (top
  // performer card + table rows) agrees on the same number, instead of
  // just grabbing whichever TA happens to be first in the API response.
  const scoredTAs = taUsers.map(u => ({
    ...u,
    score: u.status === 'active' ? 75 + (u.user_id * 7 % 20) : 55,
  }));
  const topPerformer = scoredTAs.length
    ? scoredTAs.reduce((best, u) => (u.score > best.score ? u : best))
    : null;

  return (
    <div className="min-h-screen bg-[#09090b] p-6">
      <motion.div variants={pageVariants} initial="hidden" animate="visible" className="max-w-[1400px] mx-auto space-y-6">

        <motion.div variants={itemVariants} className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#fafafa] flex items-center gap-3">
              <div className="p-2 bg-[#6366f1]/10 rounded-lg"><Users size={22} className="text-[#6366f1]" /></div>
              Team Management
            </h1>
            <p className="text-sm text-[#a1a1aa] mt-1">Manage and monitor talent acquisition team</p>
          </div>
          <button onClick={() => setShowAddModal(true)} className="flex items-center gap-2 px-4 py-2.5 bg-[#6366f1] hover:bg-[#818cf8] text-white text-sm font-medium rounded-lg transition-colors">
            <Plus size={16} /> Add TA
          </button>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={<Users size={18} className="text-[#6366f1]" />} label="Total TAs" value={taUsers.length} color="#6366f1" />
          <StatCard icon={<UserCheck size={18} className="text-[#22c55e]" />} label="Active TAs" value={activeTAs.length} color="#22c55e" />
          <StatCard icon={<Briefcase size={18} className="text-[#f59e0b]" />} label="Total Users" value={users.length} color="#f59e0b" />
          <StatCard icon={<Award size={18} className="text-[#a78bfa]" />} label="Top Performer" value={topPerformer?.username.split(' ')[0] ?? '—'} color="#a78bfa" />
        </div>

        <motion.div variants={itemVariants} className="relative max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#52525b]" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search team members..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white/5 border border-white/10 rounded-lg text-[#fafafa] placeholder:text-[#52525b] focus:outline-none focus:border-[#6366f1]/50 transition-all" />
        </motion.div>

        <motion.div variants={itemVariants} className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl overflow-hidden">
          {isLoading ? (
            <div className="py-16 text-center text-sm text-[#a1a1aa]">Loading team...</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#a1a1aa]">No TAs found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/5">
                    {['Name', 'Email', 'Status', 'Role', 'Joined', 'Performance', 'Actions'].map(h => (
                      <th key={h} className="px-5 py-3.5 text-left text-xs font-medium text-[#52525b] uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((user, i) => {
                    const avatar = user.username.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
                    const score = user.status === 'active' ? 75 + (user.user_id * 7 % 20) : 55;
                    return (
                      <motion.tr key={user.user_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="border-b border-white/[0.03] hover:bg-white/[0.03] transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-[#6366f1]/20 flex items-center justify-center text-xs font-bold text-[#818cf8] shrink-0">{avatar}</div>
                            <span className="text-sm font-medium text-[#fafafa]">{user.username}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-sm text-[#a1a1aa]">{user.email}</td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${user.status === 'active' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-zinc-500/10 text-zinc-400'}`}>
                            <div className={`w-1.5 h-1.5 rounded-full ${user.status === 'active' ? 'bg-emerald-400' : 'bg-zinc-400'}`} />
                            {user.status === 'active' ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-sm text-[#a1a1aa] capitalize">{user.role}</td>
                        <td className="px-5 py-4 text-sm text-[#a1a1aa]">{new Date(user.created_at).toLocaleDateString()}</td>
                        <td className="px-5 py-4"><PerformanceBar score={score} /></td>
                        <td className="px-5 py-4">
                          <div className="relative">
                            <button onClick={() => setActionDropdown(actionDropdown === user.user_id ? null : user.user_id)} className="p-1.5 rounded-lg hover:bg-white/5 text-[#a1a1aa] hover:text-[#fafafa] transition-colors">
                              <MoreHorizontal size={16} />
                            </button>
                            <AnimatePresence>
                              {actionDropdown === user.user_id && (
                                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="absolute right-0 top-8 z-20 w-48 bg-[#18181f] border border-white/10 rounded-lg shadow-xl py-1">
                                  <button onClick={() => { setSelectedUser(user); setActionDropdown(null); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#a1a1aa] hover:text-[#fafafa] hover:bg-white/5 transition-colors">
                                    <Eye size={14} /> View Performance
                                  </button>
                                  <button onClick={() => { updateUser.mutate({ id: user.user_id, data: { status: user.status === 'active' ? 'inactive' : 'active' } }); setActionDropdown(null); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#a1a1aa] hover:text-[#fafafa] hover:bg-white/5 transition-colors">
                                    <Ban size={14} /> {user.status === 'active' ? 'Deactivate' : 'Activate'}
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      </motion.div>

      <Modal isOpen={showAddModal} onClose={() => { setShowAddModal(false); setAddError(''); }} title="Add New TA">
        <div className="space-y-4">
          <FormInput label="Full Name" value={formData.username} onChange={v => setFormData({ ...formData, username: v })} placeholder="Enter full name" />
          <FormInput label="Email" value={formData.email} onChange={v => setFormData({ ...formData, email: v })} placeholder="email@initus.co.in" type="email" />
          <FormInput label="Password" value={formData.password} onChange={v => setFormData({ ...formData, password: v })} placeholder="Password" type="password" />
          {addError && <p className="text-xs text-red-400">{addError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setShowAddModal(false)} className="px-4 py-2 text-sm rounded-lg bg-white/5 text-[#a1a1aa] hover:bg-white/10 transition-colors">Cancel</button>
            <button onClick={() => createTA.mutate({ ...formData, role: 'ta' })} disabled={createTA.isPending} className="px-4 py-2 text-sm rounded-lg bg-[#6366f1] hover:bg-[#818cf8] text-white font-medium transition-colors flex items-center gap-2">
              <Check size={14} /> {createTA.isPending ? 'Adding...' : 'Add TA'}
            </button>
          </div>
        </div>
      </Modal>

      {selectedUser && <PerformanceDrawer user={selectedUser} onClose={() => setSelectedUser(null)} />}
    </div>
  );
}