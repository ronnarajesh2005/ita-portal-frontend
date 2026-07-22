import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type LogAction = 'Created' | 'Updated' | 'Deleted';
export type LogStatus = 'Success' | 'Failed';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  user: string;
  userAvatar: string;
  action: LogAction;
  entity: string;
  entityType: string;
  details: string;
  status: LogStatus;
  isAI: boolean;
  metadata?: Record<string, string>;
}

interface RawAuditLog {
  log_id: number;
  timestamp: string;
  user: string;
  user_id: number | null;
  action: LogAction;
  entity_type: string;
  entity_id: number | string | null;
  details: {
    method?: string;
    path?: string;
    requestBody?: Record<string, unknown>;
    message?: string;
  };
  status: LogStatus;
  ip_address: string | null;
}

interface AuditLogResponse {
  success: boolean;
  data: RawAuditLog[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

function getInitials(name: string): string {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return initials || 'SY';
}

function buildDetailsText(entry: RawAuditLog): string {
  if (entry.details?.message) return entry.details.message;
  const entityLabel = entry.entity_type || 'record';
  const idLabel = entry.entity_id ? ` #${entry.entity_id}` : '';
  const method = entry.details?.method || '';
  const path = entry.details?.path || '';
  return `${entry.action} ${entityLabel}${idLabel} (${method} ${path})`.trim();
}

function buildMetadata(entry: RawAuditLog): Record<string, string> | undefined {
  const body = entry.details?.requestBody;
  if (!body || typeof body !== 'object') return undefined;
  const entries = Object.entries(body)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object')
    .slice(0, 6)
    .map(([k, v]) => [k, String(v)] as [string, string]);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function mapLog(entry: RawAuditLog): ActivityLogEntry {
  const isAI = (entry.details as { isAI?: boolean; actor?: string } | undefined)?.isAI === true;
  const actorLabel = (entry.details as { actor?: string } | undefined)?.actor;
  const userName = isAI ? (actorLabel || 'AI Screener') : (entry.user || 'System');
  return {
    id: String(entry.log_id),
    timestamp: entry.timestamp,
    user: userName,
    userAvatar: getInitials(userName),
    action: entry.action,
    entity: entry.entity_id ? `${entry.entity_type} #${entry.entity_id}` : entry.entity_type,
    entityType: entry.entity_type,
    details: buildDetailsText(entry),
    status: entry.status,
    isAI,
    metadata: buildMetadata(entry),
  };
}

export function useActivityLogs(params?: { limit?: number }) {
  const limit = params?.limit ?? 200;

  const query = useQuery<AuditLogResponse>({
    queryKey: ['audit-log', limit],
    queryFn: () => api.get(`/audit-log?limit=${limit}&sort=created_at&order=DESC`),
  });

  const logs = query.data?.data.map(mapLog) ?? [];
  const total = query.data?.pagination.total ?? 0;

  return { ...query, logs, total };
}