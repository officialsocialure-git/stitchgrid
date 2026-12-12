import { Server as HttpServer } from "http";
import { Server as SocketIOServer, Socket } from "socket.io";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { AuthUser } from "../middleware/auth";
import { prisma } from "../config/prisma";

let io: SocketIOServer | null = null;

export interface RealtimeEventPayload {
  eventId: string;
  topic: string;
  action: "created" | "updated" | "deleted" | "status_changed" | "refresh";
  id?: string;
  data?: any;
  timestamp: string;
}

function buildPayload(
  event: string,
  action: RealtimeEventPayload["action"],
  data?: any
): RealtimeEventPayload {
  return {
    eventId: crypto.randomUUID(),
    topic: event,
    action,
    ...(data && typeof data === "object" && (data.id || data.orderId || data.rfqId || data.quotationId || data.sampleId)
      ? { id: String(data.id || data.orderId || data.rfqId || data.quotationId || data.sampleId) }
      : {}),
    data,
    timestamp: new Date().toISOString(),
  };
}

export function initRealtime(server: HttpServer): SocketIOServer {
  const allowedOrigins = new Set([
    ...env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean),
    "https://stitchgrid-three.vercel.app",
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
  ]);

  const isLocalhostOrigin = (origin: string) =>
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

  const isVercelOrigin = (origin: string) =>
    /^https:\/\/[a-zA-Z0-9_-]+\.vercel\.app$/.test(origin);

  io = new SocketIOServer(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || env.NODE_ENV !== "production" || allowedOrigins.has(origin) || isLocalhostOrigin(origin) || isVercelOrigin(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      methods: ["GET", "POST"],
    },
    pingInterval: 25000,
    pingTimeout: 20000,
    transports: ["websocket", "polling"],
  });

  // Strict Authentication Middleware for Handshake:
  // Unauthenticated callers without a token get public:marketplace guest access only.
  // Callers presenting an invalid/expired token are rejected with AUTH_EXPIRED so the client
  // knows to refresh/re-authenticate instead of silently running without private rooms.
  io.use(async (socket: Socket, next) => {
    const rawToken =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

    if (!rawToken) {
      socket.data.isGuest = true;
      return next();
    }

    try {
      const payload = jwt.verify(String(rawToken), env.JWT_ACCESS_SECRET) as AuthUser;
      if (!payload?.userId) {
        const err = new Error("AUTH_EXPIRED") as Error & { data?: unknown };
        err.data = { code: "INVALID_TOKEN" };
        return next(err);
      }

      const [account, membership] = await Promise.all([
        prisma.user.findUnique({
          where: { id: payload.userId },
          select: { isActive: true, isDeleted: true },
        }),
        payload.organizationId
          ? prisma.organizationMember.findFirst({
              where: {
                userId: payload.userId,
                organizationId: payload.organizationId,
                isActive: true,
              },
              select: { organizationId: true, role: true },
            })
          : prisma.organizationMember.findFirst({
              where: { userId: payload.userId, isActive: true },
              select: { organizationId: true, role: true },
            }),
      ]);

      if (!account?.isActive || account.isDeleted) {
        const err = new Error("AUTH_EXPIRED") as Error & { data?: unknown };
        err.data = { code: "ACCOUNT_INACTIVE" };
        return next(err);
      }

      socket.data.isGuest = false;
      socket.data.user = {
        userId: payload.userId,
        organizationId: membership?.organizationId || payload.organizationId,
        role: (membership?.role || payload.role) as AuthUser["role"],
      };
      return next();
    } catch {
      const err = new Error("AUTH_EXPIRED") as Error & { data?: unknown };
      err.data = { code: "AUTH_EXPIRED" };
      return next(err);
    }
  });

  io.on("connection", (socket: Socket) => {
    // 1. Public room for marketplace updates
    socket.join("public:marketplace");

    // 2. Authorized user/organization/role rooms derived strictly from verified JWT + DB state
    const user: AuthUser | undefined = socket.data.user;
    if (user && user.userId) {
      socket.join(`user:${user.userId}`);
      if (user.organizationId) {
        socket.join(`org:${user.organizationId}`);
      }
      if (user.role) {
        socket.join(`role:${user.role}`);
      }
    }

    // Explicitly block arbitrary client room subscription requests
    socket.on("subscribe", (_room: unknown, ack?: (res: { ok: boolean; error?: string }) => void) => {
      console.warn(`[REALTIME] Blocked unauthorized room subscribe attempt from socket=${socket.id}`);
      if (typeof ack === "function") ack({ ok: false, error: "Forbidden room subscription" });
    });

    socket.on("join:room", (_room: unknown, ack?: (res: { ok: boolean; error?: string }) => void) => {
      console.warn(`[REALTIME] Blocked unauthorized join:room attempt from socket=${socket.id}`);
      if (typeof ack === "function") ack({ ok: false, error: "Forbidden room subscription" });
    });

    // Optional reliable health ping / ack verification for client monitor
    socket.on("realtime:ping", (ack?: (res: { ok: boolean; ts: string; authenticated: boolean }) => void) => {
      if (typeof ack === "function") {
        ack({
          ok: true,
          ts: new Date().toISOString(),
          authenticated: Boolean(socket.data.user?.userId),
        });
      }
    });

    socket.on("error", (err) => {
      console.warn(`[REALTIME] Socket error socket=${socket.id}:`, err instanceof Error ? err.message : err);
    });
  });

  console.log("[REALTIME] Socket.IO server initialized successfully");
  return io;
}

export function getRealtimeServer(): SocketIOServer | null {
  return io;
}

// -------------------------------------------------------------
// BROADCAST HELPERS
// -------------------------------------------------------------

function emitToRooms(
  rooms: string[],
  event: string,
  action: RealtimeEventPayload["action"],
  data?: any
) {
  if (!io) return;
  const uniqueRooms = [...new Set(rooms.filter(Boolean))];
  if (!uniqueRooms.length) return;
  const payload = buildPayload(event, action, data);
  let emitter = io.to(uniqueRooms[0]);
  for (let i = 1; i < uniqueRooms.length; i += 1) {
    emitter = emitter.to(uniqueRooms[i]);
  }
  emitter.emit(event, payload);
  emitter.emit("sync", payload);
}

export function emitToUser(userId: string, event: string, data?: any) {
  if (!userId) return;
  emitToRooms([`user:${userId}`], event, "updated", data);
}

export function emitToOrg(orgId: string, event: string, data?: any) {
  if (!orgId) return;
  emitToRooms([`org:${orgId}`], event, "updated", data);
}

export function emitToOrgs(orgIds: string[], event: string, data?: any) {
  const rooms = orgIds.filter(Boolean).map((id) => `org:${id}`);
  emitToRooms(rooms, event, "updated", data);
}

export function emitToRole(role: "BUYER" | "SUPPLIER" | "ADMIN", event: string, data?: any) {
  emitToRooms([`role:${role}`], event, "updated", data);
}

export function emitToChannel(channel: string, event: string, data?: any) {
  if (!channel) return;
  emitToRooms([channel], event, "updated", data);
}

export function emitToMarketplace(event: string, data?: any) {
  emitToRooms(["public:marketplace"], event, "updated", data);
}

export function emitGlobalSync(event: string, data?: any) {
  if (!io) return;
  const payload = buildPayload(event, "refresh", data);
  io.emit(event, payload);
  io.emit("sync", payload);
}

