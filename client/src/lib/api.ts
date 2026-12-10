import { io, type Socket } from 'socket.io-client';

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export function getErrorMessage(err: unknown, fallback = 'Unexpected error'): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

let socketInstance: Socket | null = null;

export function isServerlessHost(): boolean {
  if (import.meta.env.VITE_DISABLE_SOCKET === 'true') return true;
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app') && !API_BASE) {
    return true;
  }
  return false;
}

export function getSocket(): Socket | null {
  if (isServerlessHost()) {
    return null;
  }
  if (!socketInstance) {
    socketInstance = io(API_BASE || undefined, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 3,
    });
  }
  return socketInstance;
}
