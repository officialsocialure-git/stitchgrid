import { io, Socket } from "socket.io-client";
import { SOCKET_SERVER_URL } from "@/constants";

const MAX_SEEN_EVENTS = 250;

class RealtimeClient {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<(data: any) => void>> = new Map();
  private boundTopics: Set<string> = new Set();
  private seenEventIds: Set<string> = new Set();
  private seenEventOrder: string[] = [];
  private isConnecting = false;
  private hasConnectedOnce = false;

  private getToken(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("sg_token");
  }

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  private markEventSeen(payload: any): boolean {
    const eventId = payload && typeof payload === "object" ? payload.eventId : undefined;
    if (!eventId || typeof eventId !== "string") return true;
    if (this.seenEventIds.has(eventId)) return false;
    this.seenEventIds.add(eventId);
    this.seenEventOrder.push(eventId);
    if (this.seenEventOrder.length > MAX_SEEN_EVENTS) {
      const oldest = this.seenEventOrder.shift();
      if (oldest) this.seenEventIds.delete(oldest);
    }
    return true;
  }

  private handleIncoming(topic: string, payload: any) {
    if (!topic || !this.markEventSeen(payload)) return;
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("stitchgrid:sync", {
          detail: payload && typeof payload === "object" ? { ...payload, topic } : { topic },
        })
      );
    }
    this.notify(topic, payload);
  }

  private bindSocketTopic(topic: string) {
    if (!this.socket || !topic || this.boundTopics.has(topic)) return;
    this.boundTopics.add(topic);
    this.socket.on(topic, (payload: any) => {
      this.handleIncoming(topic, payload);
    });
  }

  public getSocket(): Socket | null {
    if (typeof window === "undefined") return null;

    if (!this.socket && !this.isConnecting) {
      this.initSocket();
    }
    return this.socket;
  }

  public initSocket(): void {
    if (typeof window === "undefined" || this.socket) return;

    this.isConnecting = true;
    this.boundTopics.clear();
    const token = this.getToken();

    const targetUrl = SOCKET_SERVER_URL || "https://stitchgrid-backend.onrender.com";

    this.socket = io(targetUrl, {
      auth: { token: token || undefined },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      timeout: 20000,
    });

    this.socket.on("connect", () => {
      this.isConnecting = false;
      const reconnected = this.hasConnectedOnce;
      this.hasConnectedOnce = true;
      if (reconnected && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("stitchgrid:reconnected"));
      }
    });

    this.socket.on("disconnect", () => {
      this.isConnecting = false;
    });

    this.socket.on("connect_error", (err: Error & { data?: { code?: string } }) => {
      this.isConnecting = false;
      if (err?.message === "AUTH_EXPIRED" || err?.data?.code === "AUTH_EXPIRED") {
        // Fallback to guest marketplace socket if token expired cleanly; ApiClient handles HTTP 401 redirect.
        if (this.socket && !this.getToken()) {
          this.socket.auth = { token: undefined };
        }
      }
    });

    // Universal sync handler (deduplicated via eventId)
    this.socket.on("sync", (payload: any) => {
      if (payload?.topic) {
        this.handleIncoming(payload.topic, payload);
      }
    });

    // Bind any topics registered prior to socket creation
    this.listeners.forEach((_set, topic) => {
      this.bindSocketTopic(topic);
    });
  }

  public subscribe(topics: string | string[], handler: (data: any) => void): () => void {
    const topicList = Array.isArray(topics) ? topics : [topics];
    this.getSocket();

    topicList.forEach((topic) => {
      if (!this.listeners.has(topic)) {
        this.listeners.set(topic, new Set());
      }
      this.listeners.get(topic)!.add(handler);
      this.bindSocketTopic(topic);
    });

    return () => {
      topicList.forEach((topic) => {
        const set = this.listeners.get(topic);
        if (set) {
          set.delete(handler);
          if (set.size === 0) {
            this.listeners.delete(topic);
          }
        }
      });
    };
  }

  public notify(topic: string, data: any) {
    const handlers = this.listeners.get(topic);
    if (handlers) {
      handlers.forEach((h) => {
        try {
          h(data);
        } catch (err) {
          console.warn("[REALTIME HANDLER ERROR]", err);
        }
      });
    }
  }

  public joinChannel(channel: string) {
    const s = this.getSocket();
    if (s && s.connected) {
      s.emit("subscribe:channel", channel);
    }
  }

  public leaveChannel(channel: string) {
    const s = this.getSocket();
    if (s && s.connected) {
      s.emit("unsubscribe:channel", channel);
    }
  }

  public refreshAuthToken() {
    if (!this.socket) {
      if (this.getToken()) this.initSocket();
      return;
    }
    const token = this.getToken();
    this.socket.auth = { token: token || undefined };
    this.hasConnectedOnce = false;
    if (this.socket.connected) {
      this.socket.disconnect().connect();
    } else if (!this.isConnecting) {
      this.socket.connect();
    }
  }
}

export const realtime = new RealtimeClient();

