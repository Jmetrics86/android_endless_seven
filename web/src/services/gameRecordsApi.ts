export type RawGameResult = 'player' | 'enemy' | 'draw';
export type GameOutcome = 'win' | 'loss' | 'draw';
export type PlayerAlignment = 'LIGHT' | 'DARK';

export interface AlignmentRecordCounts {
  wins: number;
  losses: number;
  draws: number;
  totalGames: number;
}

export interface RecentGameRecord {
  gameId: string;
  result: RawGameResult;
  outcome: GameOutcome;
  playerAlignment: PlayerAlignment;
  playerSealCount: number;
  enemySealCount: number;
  roundEnded: number;
  completedAt: string;
}

export interface GlobalGameStats {
  wins: number;
  losses: number;
  draws: number;
  totalGames: number;
  winRate: number;
  byAlignment: Record<PlayerAlignment, AlignmentRecordCounts>;
  recentGames: RecentGameRecord[];
  updatedAt: string;
}

export interface RecordGamePayload {
  gameId: string;
  result: RawGameResult;
  playerAlignment: PlayerAlignment;
  playerSealCount: number;
  enemySealCount: number;
  roundEnded: number;
  winCondition: string;
  gameVersion?: string;
  clientSource?: 'web' | 'android';
}

export interface RecordGameResponse {
  ok: boolean;
  stats: GlobalGameStats;
}

export function resolveGamesApiUrl(): string | null {
  const configuredBase =
    typeof import.meta !== 'undefined'
      ? (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL?.trim()
      : undefined;

  if (configuredBase) {
    return `${configuredBase.replace(/\/$/, '')}/api/games`;
  }

  if (
    typeof window !== 'undefined' &&
    typeof window.location !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:')
  ) {
    return '/api/games';
  }

  return null;
}

export function generateMatchId(): string {
  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `es7-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function fetchGlobalGameStats(limit = 10): Promise<GlobalGameStats | null> {
  const apiUrl = resolveGamesApiUrl();
  if (!apiUrl || typeof fetch !== 'function') return null;

  try {
    const separator = apiUrl.includes('?') ? '&' : '?';
    const response = await fetch(`${apiUrl}${separator}limit=${limit}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<GlobalGameStats>;
    if (typeof data.totalGames !== 'number') return null;
    return data as GlobalGameStats;
  } catch {
    return null;
  }
}

export async function recordCompletedGame(
  payload: RecordGamePayload,
): Promise<RecordGameResponse | null> {
  const apiUrl = resolveGamesApiUrl();
  if (!apiUrl || typeof fetch !== 'function') return null;

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      keepalive: true,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<RecordGameResponse>;
    if (!data.ok || !data.stats || typeof data.stats.totalGames !== 'number') return null;
    return data as RecordGameResponse;
  } catch {
    return null;
  }
}
