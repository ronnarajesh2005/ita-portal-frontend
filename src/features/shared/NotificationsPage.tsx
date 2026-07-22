import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  GitBranch,
  Video,
  Briefcase,
  CheckCheck,
  Trash2,
  Circle,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../../lib/api';

type TabId = 'all' | 'unread' | 'interview' | 'pipeline' | 'jr_assignment';
type NotificationType = 'pipeline' | 'interview' | 'jr_assignment' | 'system';

interface Notification {
  notification_id: number;
  user_id: number;
  type: NotificationType;
  title: string;
  message: string;
  is_read: boolean | number;
  related_entity_type: string | null;
  related_entity_id: number | null;
  created_at: string;
}

interface NotificationsResponse {
  success: boolean;
  data: Notification[];
  unread_count: number;
  pagination: { total: number; page: number; limit: number; pages: number };
}

const tabs: { id: TabId; label: string; icon: typeof Bell }[] = [
  { id: 'all', label: 'All', icon: Bell },
  { id: 'unread', label: 'Unread', icon: Circle },
  { id: 'interview', label: 'Interviews', icon: Video },
  { id: 'pipeline', label: 'Pipeline', icon: GitBranch },
  { id: 'jr_assignment', label: 'Assignments', icon: Briefcase },
];

const typeIconMap: Record<NotificationType, typeof Bell> = {
  interview: Video,
  pipeline: GitBranch,
  jr_assignment: Briefcase,
  system: Bell,
};

const typeColorMap: Record<NotificationType, string> = {
  interview: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  pipeline: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  jr_assignment: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  system: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
};

function timeAgo(dateStr: string) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

export default function NotificationsPage() {
  const [activeTab, setActiveTab] = useState<TabId>('all');
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery<NotificationsResponse>({
    queryKey: ['notifications', 'page'],
    queryFn: () => api.get('/notifications?limit=50'),
  });

  const notifications = data?.data ?? [];
  const unreadCount = data?.unread_count ?? 0;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
  };

  const markReadMutation = useMutation({
    mutationFn: (id: number) => api.patch(`/notifications/${id}/read`, {}),
    onSuccess: invalidate,
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.patch('/notifications/mark-all-read', {}),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/notifications/${id}`),
    onSuccess: invalidate,
  });

  // No bulk-delete endpoint exists on the backend — "Clear all" fires one
  // DELETE per currently-visible notification. Real, just N requests
  // instead of one; fine at this scale.
  const clearAllMutation = useMutation({
    mutationFn: async () => {
      await Promise.all(notifications.map((n) => api.delete(`/notifications/${n.notification_id}`)));
    },
    onSuccess: invalidate,
  });

  const filtered = notifications.filter((n) => {
    if (activeTab === 'unread') return !n.is_read;
    if (activeTab === 'all') return true;
    return n.type === activeTab;
  });

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">Notifications</h1>
          <p className="text-slate-500 dark:text-zinc-500 mt-1">
            {isLoading
              ? 'Loading...'
              : unreadCount > 0
              ? `You have ${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}`
              : 'All caught up!'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => markAllReadMutation.mutate()}
            disabled={markAllReadMutation.isPending || unreadCount === 0}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-500 hover:text-slate-800 hover:bg-blue-50 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-[#18181b] transition-colors disabled:opacity-40"
          >
            {markAllReadMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}
            Mark all read
          </button>
          <button
            onClick={() => clearAllMutation.mutate()}
            disabled={clearAllMutation.isPending || notifications.length === 0}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-500 hover:text-red-500 hover:bg-red-50 dark:text-zinc-400 dark:hover:text-red-400 dark:hover:bg-red-400/5 transition-colors disabled:opacity-40"
          >
            {clearAllMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            Clear all
          </button>
        </div>
      </div>

      {isError && (
        <div className="mb-4 flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 dark:bg-red-500/5 dark:border-red-500/10 text-sm text-red-600 dark:text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error instanceof Error ? error.message : 'Failed to load notifications'}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-blue-50 border border-blue-100 dark:bg-[#18181b] dark:border-[#27272a] mb-6 w-fit overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'text-slate-900 dark:text-zinc-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-300'
            }`}
          >
            {activeTab === tab.id && (
              <motion.div
                layoutId="notif-tab"
                className="absolute inset-0 bg-white shadow-sm dark:bg-[#27272a] dark:shadow-none rounded-lg"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </span>
          </button>
        ))}
      </div>

      {/* Notifications list */}
      <div className="space-y-2">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400 dark:text-zinc-600" />
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {filtered.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="rounded-2xl border border-blue-100 bg-blue-50/50 dark:border-[#27272a] dark:bg-[#0a0a0c]/80 p-12 text-center"
              >
                <Bell className="w-10 h-10 text-slate-300 dark:text-zinc-700 mx-auto mb-3" />
                <p className="text-slate-500 dark:text-zinc-500">No notifications</p>
              </motion.div>
            ) : (
              filtered.map((notification) => {
                const Icon = typeIconMap[notification.type] || Bell;
                const isRead = !!notification.is_read;
                return (
                  <motion.div
                    key={notification.notification_id}
                    layout
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    onClick={() => !isRead && markReadMutation.mutate(notification.notification_id)}
                    className={`rounded-xl border bg-white dark:bg-[#0a0a0c]/80 p-4 cursor-pointer transition-colors hover:bg-blue-50/60 dark:hover:bg-[#18181b] ${
                      isRead
                        ? 'border-blue-100 dark:border-[#27272a]'
                        : 'border-indigo-200 bg-indigo-50/40 dark:border-indigo-500/20 dark:bg-indigo-500/[0.02]'
                    }`}
                  >
                    <div className="flex gap-4">
                      <div
                        className={`shrink-0 w-10 h-10 rounded-xl border flex items-center justify-center ${typeColorMap[notification.type]}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <h4
                              className={`text-sm font-medium ${
                                isRead ? 'text-slate-500 dark:text-zinc-400' : 'text-slate-900 dark:text-zinc-200'
                              }`}
                            >
                              {notification.title}
                            </h4>
                            {!isRead && (
                              <div className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs text-slate-400 dark:text-zinc-600 whitespace-nowrap">
                              {timeAgo(notification.created_at)}
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteMutation.mutate(notification.notification_id);
                              }}
                              className="text-slate-400 hover:text-red-500 dark:text-zinc-600 dark:hover:text-red-400 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-zinc-500 mt-1 line-clamp-2">
                          {notification.message}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}