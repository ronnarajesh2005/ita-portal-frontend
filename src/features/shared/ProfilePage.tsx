import { motion } from 'framer-motion';
import {
  Camera,
  Briefcase,
  FileText,
  Trophy,
  Clock,
  TrendingUp,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { api } from '@/lib/api';

interface ProfileStats {
  clientsAssigned: number;
  jrsCreated: number;
  placements: number;
  avgTimeToFill: number | null;
}

interface ActivityRow {
  log_id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  created_at: string;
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

export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);

  const { data: statsData, isLoading: statsLoading } = useQuery<{ success: boolean; data: ProfileStats }>({
    queryKey: ['profile-stats'],
    queryFn: () => api.get('/dashboard/profile/stats'),
  });

  const { data: activityData, isLoading: activityLoading } = useQuery<{ success: boolean; data: ActivityRow[] }>({
    queryKey: ['profile-recent-activity'],
    queryFn: () => api.get('/dashboard/ta/recent-activity?limit=8'),
  });

  const s = statsData?.data;
  const activity = activityData?.data ?? [];

  const stats = [
    { label: 'Clients Assigned', value: statsLoading ? '—' : String(s?.clientsAssigned ?? 0), icon: Briefcase, color: 'from-indigo-500 to-blue-500' },
    { label: 'JRs Created', value: statsLoading ? '—' : String(s?.jrsCreated ?? 0), icon: FileText, color: 'from-purple-500 to-pink-500' },
    { label: 'Placements', value: statsLoading ? '—' : String(s?.placements ?? 0), icon: Trophy, color: 'from-amber-500 to-orange-500' },
    { label: 'Avg. Time to Fill', value: statsLoading ? '—' : (s?.avgTimeToFill != null ? `${s.avgTimeToFill}d` : '—'), icon: TrendingUp, color: 'from-green-500 to-emerald-500' },
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-100">Profile</h1>
        <p className="text-zinc-500 mt-1">Your account details and activity</p>
      </div>

      {/* Profile header card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-[#27272a] bg-[#0a0a0c]/80 backdrop-blur-sm p-6 mb-6"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
          {/* Avatar */}
          <div className="relative group">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-3xl font-bold shadow-lg shadow-indigo-500/20">
              {user?.name?.charAt(0) ?? 'U'}
            </div>
            <button className="absolute -bottom-1 -right-1 p-1.5 rounded-lg bg-[#18181b] border border-[#27272a] text-zinc-400 hover:text-zinc-200 transition-colors opacity-0 group-hover:opacity-100">
              <Camera className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1">
            <h2 className="text-xl font-bold text-zinc-100">{user?.name}</h2>
            <p className="text-sm text-zinc-500">{user?.email}</p>
            <div className="mt-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 capitalize">
                {user?.role === 'admin' ? 'Administrator' : 'Talent Acquisition'}
              </span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {stats.map((stat, idx) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
            className="rounded-xl border border-[#27272a] bg-[#0a0a0c]/80 backdrop-blur-sm p-4"
          >
            <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${stat.color} flex items-center justify-center mb-3 opacity-80`}>
              <stat.icon className="w-4.5 h-4.5 text-white" />
            </div>
            <p className="text-2xl font-bold text-zinc-100">{stat.value}</p>
            <p className="text-xs text-zinc-500 mt-0.5">{stat.label}</p>
          </motion.div>
        ))}
      </div>

      {/* Activity timeline */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="rounded-2xl border border-[#27272a] bg-[#0a0a0c]/80 backdrop-blur-sm p-6"
      >
        <h3 className="text-lg font-semibold text-zinc-200 mb-5">Recent Activity</h3>

        {activityLoading ? (
          <p className="text-sm text-zinc-500 text-center py-6">Loading...</p>
        ) : activity.length === 0 ? (
          <p className="text-sm text-zinc-500 text-center py-6">No activity recorded yet.</p>
        ) : (
          <div className="space-y-0">
            {activity.map((item, idx) => (
              <div key={item.log_id} className="flex gap-4 relative">
                {/* Timeline line */}
                {idx < activity.length - 1 && (
                  <div className="absolute left-[11px] top-6 w-px h-[calc(100%)] bg-[#27272a]" />
                )}

                {/* Dot */}
                <div className="relative shrink-0 mt-1.5">
                  <div className="w-[9px] h-[9px] rounded-full bg-indigo-500 ring-4 ring-[#0a0a0c]" />
                </div>

                {/* Content */}
                <div className="pb-6 min-w-0">
                  <p className="text-sm text-zinc-300">{activityLabel(item)}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Clock className="w-3 h-3 text-zinc-600" />
                    <p className="text-xs text-zinc-600">{timeAgo(item.created_at)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}