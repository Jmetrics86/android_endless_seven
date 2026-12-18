import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aggregateGameRecords,
  createGamesRequestHandler,
  encodeGameBlobPathname,
  parseGameBlobPathname,
  validateAndNormalizeGameInput,
  type BlobListEntry,
  type BlobStoreAdapter,
} from '../../../server/gameRecords';
import { resolveGamesApiUrl } from '../../services/gameRecordsApi';

function createMemoryBlobAdapter(pageSize = 1000): BlobStoreAdapter & {
  store: Map<string, { body: string; url: string; uploadedAt: string }>;
} {
  const store = new Map<string, { body: string; url: string; uploadedAt: string }>();
  let seq = 0;

  return {
    store,
    async put(pathname, body) {
      seq += 1;
      const url = `https://example.private.blob.vercel-storage.com/${pathname}`;
      const uploadedAt = new Date(Date.UTC(2026, 11, 18, 12, 0, seq)).toISOString();
      store.set(pathname, { body, url, uploadedAt });
      return { url, pathname };
    },
    async list({ prefix = '', cursor, limit = 1000 }) {
      const effectiveLimit = Math.min(limit, pageSize);
      const offset = cursor ? Number.parseInt(cursor, 10) : 0;
      const matching: BlobListEntry[] = Array.from(store.entries())
        .filter(([pathname]) => pathname.startsWith(prefix))
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([pathname, entry]) => ({
          url: entry.url,
          pathname,
          uploadedAt: entry.uploadedAt,
        }));
      const slice = matching.slice(offset, offset + effectiveLimit);
      const nextOffset = offset + slice.length;
      const hasMore = nextOffset < matching.length;
      return {
        blobs: slice,
        hasMore,
        cursor: hasMore ? String(nextOffset) : undefined,
      };
    },
    async del(urlOrPathname) {
      const targets = Array.isArray(urlOrPathname) ? urlOrPathname : [urlOrPathname];
      for (const target of targets) {
        for (const [pathname, entry] of store.entries()) {
          if (pathname === target || entry.url === target) {
            store.delete(pathname);
          }
        }
      }
    },
  };
}

describe('gameRecords backend & API', () => {
  const originalAdminToken = process.env.STATS_ADMIN_TOKEN;

  afterEach(() => {
    if (originalAdminToken === undefined) {
      delete process.env.STATS_ADMIN_TOKEN;
    } else {
      process.env.STATS_ADMIN_TOKEN = originalAdminToken;
    }
    vi.restoreAllMocks();
  });

  it('validates and normalizes valid win, loss, and draw inputs', () => {
    const win = validateAndNormalizeGameInput({
      gameId: 'match-win-0001',
      result: 'player',
      playerAlignment: 'light',
      playerSealCount: 4,
      enemySealCount: 3,
      roundEnded: 5,
      winCondition: 'Majority of Seals',
      gameVersion: '0.0.42',
      clientSource: 'web',
    });
    expect(win.ok).toBe(true);
    if (win.ok) {
      expect(win.record.outcome).toBe('win');
      expect(win.record.playerAlignment).toBe('LIGHT');
      expect(win.record.gameId).toBe('match-win-0001');
    }

    const loss = validateAndNormalizeGameInput({
      result: 'enemy',
      playerAlignment: 'DARK',
      playerSealCount: 2,
      enemySealCount: 5,
      roundEnded: 3,
    });
    expect(loss.ok).toBe(true);
    if (loss.ok) {
      expect(loss.record.outcome).toBe('loss');
      expect(loss.record.gameId.length).toBeGreaterThanOrEqual(8);
      expect(loss.record.clientSource).toBe('web');
    }

    const draw = validateAndNormalizeGameInput({
      gameId: 'match-draw-0003',
      result: 'draw',
      playerAlignment: 'dark',
      playerSealCount: 3,
      enemySealCount: 3,
      roundEnded: 7,
    });
    expect(draw.ok).toBe(true);
    if (draw.ok) {
      expect(draw.record.outcome).toBe('draw');
      expect(draw.record.winCondition).toBe('Draw');
    }
  });

  it('rejects malformed payloads and out-of-range fields', () => {
    expect(validateAndNormalizeGameInput(null).ok).toBe(false);
    expect(validateAndNormalizeGameInput([]).ok).toBe(false);
    expect(
      validateAndNormalizeGameInput({
        result: 'tie',
        playerAlignment: 'LIGHT',
        playerSealCount: 4,
        enemySealCount: 3,
        roundEnded: 2,
      }).ok,
    ).toBe(false);
    expect(
      validateAndNormalizeGameInput({
        result: 'player',
        playerAlignment: 'NEUTRAL',
        playerSealCount: 4,
        enemySealCount: 3,
        roundEnded: 2,
      }).ok,
    ).toBe(false);
    expect(
      validateAndNormalizeGameInput({
        result: 'player',
        playerAlignment: 'LIGHT',
        playerSealCount: 8,
        enemySealCount: 0,
        roundEnded: 2,
      }).ok,
    ).toBe(false);
    expect(
      validateAndNormalizeGameInput({
        result: 'player',
        playerAlignment: 'LIGHT',
        playerSealCount: 4,
        enemySealCount: -1,
        roundEnded: 2,
      }).ok,
    ).toBe(false);
    expect(
      validateAndNormalizeGameInput({
        result: 'player',
        playerAlignment: 'LIGHT',
        playerSealCount: 4,
        enemySealCount: 3,
        roundEnded: 0,
      }).ok,
    ).toBe(false);
    expect(
      validateAndNormalizeGameInput({
        gameId: 'bad id!',
        result: 'player',
        playerAlignment: 'LIGHT',
        playerSealCount: 4,
        enemySealCount: 3,
        roundEnded: 2,
      }).ok,
    ).toBe(false);
  });

  it('round-trips encoded Blob pathnames and rejects invalid paths', () => {
    const pathname = encodeGameBlobPathname({
      gameId: 'abc_123-XYZ',
      outcome: 'win',
      playerAlignment: 'LIGHT',
      playerSealCount: 5,
      enemySealCount: 2,
      roundEnded: 4,
    });
    expect(pathname).toBe('games/abc_123-XYZ__win__LIGHT__5-2__r4.json');

    const parsed = parseGameBlobPathname(pathname, '2026-12-18T12:00:00.000Z');
    expect(parsed).toEqual({
      gameId: 'abc_123-XYZ',
      result: 'player',
      outcome: 'win',
      playerAlignment: 'LIGHT',
      playerSealCount: 5,
      enemySealCount: 2,
      roundEnded: 4,
      completedAt: '2026-12-18T12:00:00.000Z',
    });

    expect(parseGameBlobPathname('games/invalid.json', new Date())).toBeNull();
    expect(parseGameBlobPathname('other/abc_123-XYZ__win__LIGHT__5-2__r4.json', new Date())).toBeNull();
  });

  it('handles GET, POST, idempotent duplicate POST, pagination, OPTIONS, and DELETE auth', async () => {
    const adapter = createMemoryBlobAdapter(2);
    const handler = createGamesRequestHandler(adapter);

    const optRes = await handler(new Request('https://example.com/api/games', { method: 'OPTIONS' }));
    expect(optRes.status).toBe(204);
    expect(optRes.headers.get('access-control-allow-origin')).toBe('*');

    const emptyRes = await handler(new Request('https://example.com/api/games'));
    expect(emptyRes.status).toBe(200);
    const emptyBody = await emptyRes.json();
    expect(emptyBody).toMatchObject({ wins: 0, losses: 0, draws: 0, totalGames: 0, winRate: 0 });

    const invalidJsonRes = await handler(
      new Request('https://example.com/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{not-json',
      }),
    );
    expect(invalidJsonRes.status).toBe(400);

    const postWin = await handler(
      new Request('https://example.com/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: 'match-win-0001',
          result: 'player',
          playerAlignment: 'LIGHT',
          playerSealCount: 4,
          enemySealCount: 3,
          roundEnded: 5,
        }),
      }),
    );
    expect(postWin.status).toBe(201);

    const postLoss = await handler(
      new Request('https://example.com/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: 'match-loss-0002',
          result: 'enemy',
          playerAlignment: 'DARK',
          playerSealCount: 2,
          enemySealCount: 5,
          roundEnded: 4,
        }),
      }),
    );
    expect(postLoss.status).toBe(201);

    const postDraw = await handler(
      new Request('https://example.com/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: 'match-draw-0003',
          result: 'draw',
          playerAlignment: 'LIGHT',
          playerSealCount: 3,
          enemySealCount: 3,
          roundEnded: 6,
        }),
      }),
    );
    expect(postDraw.status).toBe(201);

    // Idempotent duplicate POST should not double-count
    const dupWin = await handler(
      new Request('https://example.com/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: 'match-win-0001',
          result: 'player',
          playerAlignment: 'LIGHT',
          playerSealCount: 4,
          enemySealCount: 3,
          roundEnded: 5,
        }),
      }),
    );
    expect(dupWin.status).toBe(201);
    const dupBody = await dupWin.json();
    expect(dupBody.stats.totalGames).toBe(3);

    // GET aggregates across paginated list (pageSize=2 with 3 entries)
    const statsRes = await handler(new Request('https://example.com/api/games?limit=2'));
    expect(statsRes.status).toBe(200);
    const stats = await statsRes.json();
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(1);
    expect(stats.draws).toBe(1);
    expect(stats.totalGames).toBe(3);
    expect(stats.winRate).toBe(33.3);
    expect(stats.byAlignment.LIGHT).toEqual({ wins: 1, losses: 0, draws: 1, totalGames: 2 });
    expect(stats.byAlignment.DARK).toEqual({ wins: 0, losses: 1, draws: 0, totalGames: 1 });
    expect(stats.recentGames).toHaveLength(2);
    expect(stats.recentGames[0].gameId).toBe('match-win-0001');

    // DELETE without env var returns 405
    delete process.env.STATS_ADMIN_TOKEN;
    const delNoEnv = await handler(
      new Request('https://example.com/api/games?gameId=match-win-0001', { method: 'DELETE' }),
    );
    expect(delNoEnv.status).toBe(405);

    // DELETE with wrong token returns 405
    process.env.STATS_ADMIN_TOKEN = 'super-secret-token';
    const delWrong = await handler(
      new Request('https://example.com/api/games?gameId=match-win-0001', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer wrong-token' },
      }),
    );
    expect(delWrong.status).toBe(405);

    // DELETE with valid token deletes record
    const delOk = await handler(
      new Request('https://example.com/api/games?gameId=match-win-0001', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer super-secret-token' },
      }),
    );
    expect(delOk.status).toBe(200);
    expect(await delOk.json()).toEqual({ ok: true, deletedCount: 1 });

    const afterDel = await (await handler(new Request('https://example.com/api/games'))).json();
    expect(afterDel.totalGames).toBe(2);
    expect(afterDel.wins).toBe(0);
  });

  it('deduplicates records sharing gameId in aggregateGameRecords keeping latest timestamp', () => {
    const stats = aggregateGameRecords([
      {
        pathname: 'games/match-dup-0001__loss__LIGHT__2-5__r4.json',
        uploadedAt: '2026-12-18T10:00:00.000Z',
      },
      {
        pathname: 'games/match-dup-0001__win__LIGHT__4-3__r4.json',
        uploadedAt: '2026-12-18T10:05:00.000Z',
      },
    ]);
    expect(stats.totalGames).toBe(1);
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(0);
  });

  it('returns null from resolveGamesApiUrl in Node/Vitest environment', () => {
    expect(resolveGamesApiUrl()).toBeNull();
  });
});
