import type { PrismaClient } from "@prisma/client";
import data from "./demo-data.json";
import { DEMO_USER_ID, DEMO_USERNAME } from "./mode";

// Answers the subset of Prisma queries this app makes, over plain arrays.
// An unsupported filter throws, so a gap shows up as an error and not as
// quietly wrong numbers.
type Row = Record<string, unknown>;
type Args = {
  where?: Row; select?: Row; include?: Row; orderBy?: Row | Row[]; distinct?: string[];
  skip?: number; take?: number; data?: Row | Row[]; create?: Row; update?: Row; skipDuplicates?: boolean;
};
type Relation = { table: string; many: boolean; on: [local: string, foreign: string] };

const RELATIONS: Record<string, Record<string, Relation>> = {
  user: { games: { table: "game", many: true, on: ["id", "userId"] } },
  game: {
    user: { table: "user", many: false, on: ["userId", "id"] },
    eval: { table: "gameEval", many: false, on: ["id", "gameId"] },
    flags: { table: "flaggedMove", many: true, on: ["id", "gameId"] },
    vanityEvaluationJob: { table: "vanityEvaluationJob", many: false, on: ["id", "gameId"] },
  },
  flaggedMove: { game: { table: "game", many: false, on: ["gameId", "id"] } },
  resolvedSparPosition: { game: { table: "game", many: false, on: ["gameId", "id"] } },
  bigshotPhaseProfile: { bigshot: { table: "bigshot", many: false, on: ["bigshotId", "id"] } },
};
const UNIQUE: Record<string, string[]> = {
  resolvedSparPosition: ["userId", "gameId", "ply"],
  dailyPuzzleState: ["userId", "gameId", "ply"],
};
const DEFAULTS: Record<string, () => Row> = {
  gameEval: () => ({ evaluatedAt: new Date() }),
  weaknessProfileRow: () => ({ gamesEvaluated: 0, gamesFetched: 0, confidence: "low", builtAt: new Date() }),
  biasProfile: () => ({ rankBias: {}, fileBias: {}, diagonalBias: {}, squareBias: {}, evaluatedGameIds: [], sampleSize: 0, confidence: "low", builtAt: new Date() }),
  playerProfile: () => ({ gamesAnalyzed: 0, premoveRate: 0, updatedAt: new Date() }),
  resolvedSparPosition: () => ({ resolvedAt: new Date() }),
  dailyPuzzleState: () => ({ status: "active", skipCount: 0, lastSkippedAt: null, solvedAt: null, createdAt: new Date() }),
};

const isPlain = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);
const comparable = (value: unknown) => value instanceof Date ? value.getTime() : value;

class MemoryDb {
  private nextId = 1;
  constructor(private readonly tables: Record<string, Row[]>) {}

  private related(table: string, name: string, row: Row): Row[] | Row | null | undefined {
    const relation = RELATIONS[table]?.[name];
    if (!relation) return undefined;
    const [local, foreign] = relation.on;
    const rows = (this.tables[relation.table] ?? []).filter((candidate) => candidate[foreign] === row[local]);
    return relation.many ? rows : rows[0] ?? null;
  }

  private matchesValue(actual: unknown, filter: unknown): boolean {
    if (!isPlain(filter)) return comparable(actual ?? null) === comparable(filter);
    const fold = (value: unknown) => filter.mode === "insensitive" && typeof value === "string" ? value.toLowerCase() : comparable(value ?? null);
    return Object.entries(filter).every(([operator, expected]) => {
      const left = fold(actual);
      switch (operator) {
        case "mode": return true;
        case "equals": return left === fold(expected);
        case "not": return !this.matchesValue(actual, expected);
        case "in": return (expected as unknown[]).some((item) => fold(item) === left);
        case "notIn": return !(expected as unknown[]).some((item) => fold(item) === left);
        case "lt": return left !== null && (left as number) < (comparable(expected) as number);
        case "lte": return left !== null && (left as number) <= (comparable(expected) as number);
        case "gt": return left !== null && (left as number) > (comparable(expected) as number);
        case "gte": return left !== null && (left as number) >= (comparable(expected) as number);
        default: throw new Error(`Demo database: filter "${operator}" is not supported.`);
      }
    });
  }

  private matches(table: string, row: Row, where: Row = {}): boolean {
    return Object.entries(where).every(([key, filter]) => {
      if (filter === undefined) return true;
      if (key === "AND" || key === "OR" || key === "NOT") {
        const parts = Array.isArray(filter) ? filter as Row[] : [filter as Row];
        if (key === "OR") return parts.some((part) => this.matches(table, row, part));
        return parts.every((part) => this.matches(table, row, part) === (key === "AND"));
      }
      const relation = RELATIONS[table]?.[key];
      if (relation) {
        const value = this.related(table, key, row);
        const test = (candidate: Row, inner: unknown) => this.matches(relation.table, candidate, inner as Row);
        if (Array.isArray(value)) {
          const { some, every, none } = filter as Row;
          return (some === undefined || value.some((item) => test(item, some)))
            && (every === undefined || value.every((item) => test(item, every)))
            && (none === undefined || !value.some((item) => test(item, none)));
        }
        if (filter === null) return !value;
        const conditions = filter as Row;
        if ("isNot" in conditions) return conditions.isNot === null ? Boolean(value) : !value || !test(value as Row, conditions.isNot);
        if ("is" in conditions) return conditions.is === null ? !value : Boolean(value) && test(value as Row, conditions.is);
        return Boolean(value) && test(value as Row, conditions);
      }
      // Compound unique keys arrive as { userId_gameId_ply: { ... } }.
      if (key.includes("_") && isPlain(filter)) return this.matches(table, row, filter);
      return this.matchesValue(row[key], filter);
    });
  }

  private compare(table: string, a: Row, b: Row, order: Row): number {
    for (const [key, rule] of Object.entries(order)) {
      const relation = RELATIONS[table]?.[key];
      if (relation) {
        const result = this.compare(relation.table, this.related(table, key, a) as Row ?? {}, this.related(table, key, b) as Row ?? {}, rule as Row);
        if (result) return result;
        continue;
      }
      const { sort, nulls } = isPlain(rule) ? rule as { sort: string; nulls?: string } : { sort: rule as string, nulls: undefined };
      const left = comparable(a[key] ?? null) as number | string | null;
      const right = comparable(b[key] ?? null) as number | string | null;
      if (left === right) continue;
      if (left === null || right === null) {
        const nullsFirst = nulls ? nulls === "first" : sort === "desc";
        return (left === null) === nullsFirst ? -1 : 1;
      }
      return (left < right ? -1 : 1) * (sort === "desc" ? -1 : 1);
    }
    return 0;
  }

  private project(table: string, row: Row, { select, include }: Args): Row {
    const wanted = select ?? { ...Object.fromEntries(Object.keys(row).map((key) => [key, true])), ...include };
    return Object.fromEntries(Object.entries(wanted).filter(([, spec]) => spec).map(([key, spec]) => {
      const relation = RELATIONS[table]?.[key];
      if (!relation) return [key, structuredClone(row[key] ?? null)];
      const args = (isPlain(spec) ? spec : {}) as Args;
      const value = this.related(table, key, row);
      return [key, Array.isArray(value)
        ? this.query(relation.table, value, args)
        : value ? this.project(relation.table, value, args) : null];
    }));
  }

  private query(table: string, rows: Row[], args: Args): Row[] {
    let found = rows.filter((row) => this.matches(table, row, args.where));
    const orders = args.orderBy ? [args.orderBy].flat() : [];
    if (orders.length) found = [...found].sort((a, b) => {
      for (const order of orders) { const result = this.compare(table, a, b, order); if (result) return result; }
      return 0;
    });
    if (args.distinct) {
      const seen = new Set<string>();
      found = found.filter((row) => { const key = JSON.stringify(args.distinct!.map((field) => row[field])); return !seen.has(key) && Boolean(seen.add(key)); });
    }
    const start = args.skip ?? 0;
    return found.slice(start, args.take === undefined ? undefined : start + args.take).map((row) => this.project(table, row, args));
  }

  private insert(table: string, row: Row): Row {
    const created = { id: `demo-${this.nextId++}`, ...DEFAULTS[table]?.(), ...structuredClone(row) };
    (this.tables[table] ??= []).push(created);
    return created;
  }

  model(table: string) {
    const rows = () => this.tables[table] ??= [];
    const first = (args: Args = {}) => this.query(table, rows(), { ...args, take: 1 })[0] ?? null;
    const findRaw = (where?: Row) => rows().find((row) => this.matches(table, row, where));
    return {
      findMany: async (args: Args = {}) => this.query(table, rows(), args),
      findFirst: async (args: Args = {}) => first(args),
      findUnique: async (args: Args) => first(args),
      count: async (args: Args = {}) => rows().filter((row) => this.matches(table, row, args.where)).length,
      create: async (args: Args) => this.project(table, this.insert(table, args.data as Row), args),
      createMany: async (args: Args) => {
        const keys = UNIQUE[table];
        const fresh = [args.data ?? []].flat().filter((row) => !(args.skipDuplicates && keys && rows().some((existing) => keys.every((key) => existing[key] === row[key]))));
        fresh.forEach((row) => this.insert(table, row));
        return { count: fresh.length };
      },
      update: async (args: Args) => {
        const row = findRaw(args.where);
        if (!row) throw new Error(`Demo database: no ${table} to update.`);
        return this.project(table, Object.assign(row, structuredClone(args.data)), args);
      },
      upsert: async (args: Args) => {
        const row = findRaw(args.where);
        return this.project(table, row ? Object.assign(row, structuredClone(args.update)) : this.insert(table, args.create!), args);
      },
      deleteMany: async (args: Args = {}) => {
        const kept = rows().filter((row) => !this.matches(table, row, args.where));
        const count = rows().length - kept.length;
        this.tables[table] = kept;
        return { count };
      },
    };
  }
}

function demoTables(): Record<string, Row[]> {
  const now = Date.now();
  const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000);
  const userId = DEMO_USER_ID;
  const newest = Math.min(...data.games.map((game) => game.hoursAgo));
  return {
    user: [{
      id: userId, lichessId: userId, username: DEMO_USERNAME, chessComUsername: null, historyProviders: "lichess", plan: "free",
      lastSyncedAt: new Date(now), lastGameCreatedAt: hoursAgo(newest), historyBackfillComplete: true, createdAt: hoursAgo(24 * 60),
    }],
    game: data.games.map(({ hoursAgo: age, ...game }) => ({ ...game, userId, lichessCreatedAt: hoursAgo(age), createdAt: hoursAgo(age) })),
    gameEval: data.evals.map((entry) => ({ ...entry, evaluatedAt: new Date(now) })),
    flaggedMove: data.flags.map((flag, index) => ({ id: `flag-${index}`, ...flag })),
    resolvedSparPosition: data.resolved.map(({ hoursAgo: age, ...entry }, index) => ({ id: `resolved-${index}`, userId, ...entry, resolvedAt: hoursAgo(age) })),
    dailyPuzzleState: [],
    vanityEvaluationJob: [],
    playerProfile: [{ userId, ...data.playerProfile, updatedAt: new Date(now) }],
    weaknessProfileRow: [{ userId, ...data.weaknessProfile, builtAt: new Date(now) }],
    biasProfile: [{ userId, ...data.biasProfile, builtAt: new Date(now) }],
    bigshot: [...new Set(data.library.profiles.map((profile) => profile.name))].map((name) => ({ id: name, name })),
    bigshotPhaseProfile: data.library.profiles.map((profile) => ({ id: `${profile.name}-${profile.phase}`, bigshotId: profile.name, phase: profile.phase, vector: profile.vector, sampleSize: profile.games })),
    bigshotVectorCalibration: data.library.calibration.map((entry) => ({ id: entry.phase, ...entry })),
  };
}

export function createDemoPrisma(): PrismaClient {
  const db = new MemoryDb(demoTables());
  const models = new Map<string, ReturnType<MemoryDb["model"]>>();
  const client: PrismaClient = new Proxy({}, {
    get(_target, property) {
      if (typeof property !== "string" || property === "then") return undefined;
      if (property === "$transaction") {
        return async (work: unknown) => typeof work === "function" ? (work as (tx: PrismaClient) => unknown)(client) : Promise.all(work as Promise<unknown>[]);
      }
      if (property.startsWith("$")) return async () => { throw new Error(`Demo database: ${property} is not supported.`); };
      if (!models.has(property)) models.set(property, db.model(property));
      return models.get(property);
    },
  }) as PrismaClient;
  return client;
}
