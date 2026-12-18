import { del, list, put } from '@vercel/blob';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

export type RawGameResult = 'player' | 'enemy' | 'draw';
export type GameOutcome = 'win' | 'loss' | 'draw';
export type PlayerAlignment = 'LIGHT' | 'DARK';
export type ClientSource = 'web' | 'android';

export interface RecordGameInput {
  gameId?: string;
  result: RawGameResult;
  playerAlignment: PlayerAlignment;
  playerSealCount: number;
  enemySealCount: number;
  roundEnded: number;
  winCondition?: string;
  gameVersion?: string;
  clientSource?: ClientSource;
}

export interface StoredGameRecord {
  gameId: string;
  result: RawGameResult;
  outcome: GameOutcome;
  playerAlignment: PlayerAlignment;
  playerSealCount: number;
  enemySealCount: number;
  roundEnded: number;
  winCondition: string;
  gameVersion: string;
  clientSource: ClientSource;
  completedAt: string;
}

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

export interface BlobListEntry {
  url: string;
  pathname: string;
  uploadedAt: Date | string;
}

export interface BlobStoreAdapter {
  put: (
    pathname: string,
    body: string,
    options: {
      access: 'private';
      addRandomSuffix: boolean;
      allowOverwrite: boolean;
      contentType: string;
    },
  ) => Promise<{ url: string; pathname: string }>;
  list: (options: {
    prefix?: string;
    cursor?: string;
    limit?: number;
  }) => Promise<{
    blobs: BlobListEntry[];
    hasMore: boolean;
    cursor?: string;
  }>;
  del: (urlOrPathname: string | string[]) => Promise<void>;
}

export const GAMES_BLOB_PREFIX = 'games/';

const GAME_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;
const BLOB_PATHNAME_PATTERN =
  /^games\/([a-zA-Z0-9_-]{8,64})__(win|loss|draw)__(LIGHT|DARK)__([0-7])-([0-7])__r(\d{1,2})\.json$/;
const MAX_LIST_PAGES = 100;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  ...CORS_HEADERS,
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: JSON_HEADERS,
  });
}

function mapResultToOutcome(result: RawGameResult): GameOutcome {
  if (result === 'player') return 'win';
  if (result === 'enemy') return 'loss';
  return 'draw';
}

function mapOutcomeToResult(outcome: GameOutcome): RawGameResult {
  if (outcome === 'win') return 'player';
  if (outcome === 'loss') return 'enemy';
  return 'draw';
}

function toSafeInt(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
    return null;
  }
  return value;
}

function sanitizeText(value: unknown, maxLength: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

export function validateAndNormalizeGameInput(
  body: unknown,
): { ok: true; record: StoredGameRecord } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const data = body as Record<string, unknown>;
  const result = data.result;
  if (result !== 'player' && result !== 'enemy' && result !== 'draw') {
    return { ok: false, error: "Field 'result' must be 'player', 'enemy', or 'draw'." };
  }

  const rawAlignment =
    typeof data.playerAlignment === 'string' ? data.playerAlignment.trim().toUpperCase() : '';
  if (rawAlignment !== 'LIGHT' && rawAlignment !== 'DARK') {
    return { ok: false, error: "Field 'playerAlignment' must be 'LIGHT' or 'DARK'." };
  }

  const playerSealCount = toSafeInt(data.playerSealCount);
  if (playerSealCount === null || playerSealCount < 0 || playerSealCount > 7) {
    return { ok: false, error: "Field 'playerSealCount' must be an integer between 0 and 7." };
  }

  const enemySealCount = toSafeInt(data.enemySealCount);
  if (enemySealCount === null || enemySealCount < 0 || enemySealCount > 7) {
    return { ok: false, error: "Field 'enemySealCount' must be an integer between 0 and 7." };
  }

  const roundEnded = toSafeInt(data.roundEnded);
  if (roundEnded === null || roundEnded < 1 || roundEnded > 99) {
    return { ok: false, error: "Field 'roundEnded' must be an integer between 1 and 99." };
  }

  let gameId: string;
  if (data.gameId === undefined || data.gameId === null || data.gameId === '') {
    gameId = randomUUID();
  } else if (typeof data.gameId === 'string' && GAME_ID_PATTERN.test(data.gameId)) {
    gameId = data.gameId;
  } else {
    return {
      ok: false,
      error: "Field 'gameId' must be 8-64 characters containing only letters, numbers, '_' or '-'.",
    };
  }

  const defaultWinCondition = result === 'draw' ? 'Draw' : 'Majority of Seals';
  const winCondition = sanitizeText(data.winCondition, 80, defaultWinCondition);
  const gameVersion = sanitizeText(data.gameVersion, 32, 'unknown');
  const clientSource: ClientSource = data.clientSource === 'android' ? 'android' : 'web';

  return {
    ok: true,
    record: {
      gameId,
      result,
      outcome: mapResultToOutcome(result),
      playerAlignment: rawAlignment,
      playerSealCount,
      enemySealCount,
      roundEnded,
      winCondition,
      gameVersion,
      clientSource,
      completedAt: new Date().toISOString(),
    },
  };
}

export function encodeGameBlobPathname(
  record: Pick<
    StoredGameRecord,
    'gameId' | 'outcome' | 'playerAlignment' | 'playerSealCount' | 'enemySealCount' | 'roundEnded'
  >,
): string {
  return `${GAMES_BLOB_PREFIX}${record.gameId}__${record.outcome}__${record.playerAlignment}__${record.playerSealCount}-${record.enemySealCount}__r${record.roundEnded}.json`;
}

export function parseGameBlobPathname(
  pathname: string,
  uploadedAt: Date | string,
): RecentGameRecord | null {
  const match = BLOB_PATHNAME_PATTERN.exec(pathname);
  if (!match) return null;

  const [, gameId, outcomeRaw, alignmentRaw, playerSealsRaw, enemySealsRaw, roundRaw] = match;
  const outcome = outcomeRaw as GameOutcome;
  const playerAlignment = alignmentRaw as PlayerAlignment;
  const playerSealCount = Number.parseInt(playerSealsRaw, 10);
  const enemySealCount = Number.parseInt(enemySealsRaw, 10);
  const roundEnded = Number.parseInt(roundRaw, 10);

  const date = uploadedAt instanceof Date ? uploadedAt : new Date(uploadedAt);
  const completedAt = Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();

  return {
    gameId,
    result: mapOutcomeToResult(outcome),
    outcome,
    playerAlignment,
    playerSealCount,
    enemySealCount,
    roundEnded,
    completedAt,
  };
}

export function aggregateGameRecords(
  blobs: Array<{ pathname: string; uploadedAt: Date | string }>,
  recentLimit = 10,
): GlobalGameStats {
  const clampedLimit = Math.min(50, Math.max(1, Number.isFinite(recentLimit) ? Math.floor(recentLimit) : 10));
  const byId = new Map<string, RecentGameRecord>();

  for (const blob of blobs) {
    const parsed = parseGameBlobPathname(blob.pathname, blob.uploadedAt);
    if (!parsed) continue;
    const existing = byId.get(parsed.gameId);
    if (!existing || parsed.completedAt >= existing.completedAt) {
      byId.set(parsed.gameId, parsed);
    }
  }

  const byAlignment: Record<PlayerAlignment, AlignmentRecordCounts> = {
    LIGHT: { wins: 0, losses: 0, draws: 0, totalGames: 0 },
    DARK: { wins: 0, losses: 0, draws: 0, totalGames: 0 },
  };

  let wins = 0;
  let losses = 0;
  let draws = 0;

  const records = Array.from(byId.values());
  for (const rec of records) {
    const bucket = byAlignment[rec.playerAlignment];
    bucket.totalGames += 1;
    if (rec.outcome === 'win') {
      wins += 1;
      bucket.wins += 1;
    } else if (rec.outcome === 'loss') {
      losses += 1;
      bucket.losses += 1;
    } else {
      draws += 1;
      bucket.draws += 1;
    }
  }

  const totalGames = wins + losses + draws;
  const winRate = totalGames === 0 ? 0 : Math.round((wins / totalGames) * 1000) / 10;

  const recentGames = records
    .sort((a, b) => (a.completedAt < b.completedAt ? 1 : a.completedAt > b.completedAt ? -1 : 0))
    .slice(0, clampedLimit);

  return {
    wins,
    losses,
    draws,
    totalGames,
    winRate,
    byAlignment,
    recentGames,
    updatedAt: new Date().toISOString(),
  };
}

export async function listAllGameBlobs(
  adapter: BlobStoreAdapter,
  prefix = GAMES_BLOB_PREFIX,
): Promise<BlobListEntry[]> {
  const results: BlobListEntry[] = [];
  let cursor: string | undefined;

  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const response = await adapter.list({
      prefix,
      cursor,
      limit: 1000,
    });
    results.push(...response.blobs);
    if (!response.hasMore || !response.cursor) {
      break;
    }
    cursor = response.cursor;
  }

  return results;
}

function isAuthorizedAdminDelete(request: Request): boolean {
  const adminToken = process.env.STATS_ADMIN_TOKEN?.trim();
  if (!adminToken) return false;

  const authHeader = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return false;

  const providedHash = createHash('sha256').update(match[1]).digest();
  const expectedHash = createHash('sha256').update(adminToken).digest();
  return timingSafeEqual(providedHash, expectedHash);
}

const defaultBlobAdapter: BlobStoreAdapter = {
  put: (pathname, body, options) => put(pathname, body, options),
  list: (options) => list(options),
  del: (urlOrPathname) => del(urlOrPathname),
};

export function createGamesRequestHandler(adapter: BlobStoreAdapter = defaultBlobAdapter) {
  return async function handleGamesRequest(request: Request): Promise<Response> {
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    try {
      const url = new URL(request.url);

      if (method === 'GET') {
        const limitParam = url.searchParams.get('limit');
        const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : 10;
        const limit = Number.isFinite(parsedLimit) ? parsedLimit : 10;
        const blobs = await listAllGameBlobs(adapter);
        const stats = aggregateGameRecords(blobs, limit);
        return jsonResponse(stats, 200);
      }

      if (method === 'POST') {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
        }

        const validation = validateAndNormalizeGameInput(body);
        if ('error' in validation) {
          return jsonResponse({ error: validation.error }, 400);
        }

        const { record } = validation;
        const pathname = encodeGameBlobPathname(record);

        await adapter.put(pathname, JSON.stringify(record), {
          access: 'private',
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: 'application/json',
        });

        const existingBlobs = await listAllGameBlobs(adapter);
        const mergedBlobs = [
          ...existingBlobs,
          { pathname, uploadedAt: record.completedAt },
        ];
        const stats = aggregateGameRecords(mergedBlobs, 10);

        return jsonResponse({ ok: true, record, stats }, 201);
      }

      if (method === 'DELETE') {
        if (!isAuthorizedAdminDelete(request)) {
          return jsonResponse({ error: 'Method not allowed' }, 405);
        }

        const gameId = url.searchParams.get('gameId') ?? '';
        if (!GAME_ID_PATTERN.test(gameId)) {
          return jsonResponse({ error: "Query parameter 'gameId' is invalid." }, 400);
        }

        const matching = await listAllGameBlobs(adapter, `${GAMES_BLOB_PREFIX}${gameId}__`);
        if (matching.length > 0) {
          await adapter.del(matching.map((b) => b.url));
        }

        return jsonResponse({ ok: true, deletedCount: matching.length }, 200);
      }

      return jsonResponse({ error: 'Method not allowed' }, 405);
    } catch (err) {
      console.error('[api/games] error:', err instanceof Error ? err.message : 'unknown');
      return jsonResponse({ error: 'Internal server error' }, 500);
    }
  };
}
