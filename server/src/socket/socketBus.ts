import type { Server as SocketIOServer } from 'socket.io';

class SocketBus {
  private io: SocketIOServer | null = null;

  attach(io: SocketIOServer) {
    this.io = io;
  }

  emit(event: string, payload: unknown) {
    if (this.io) {
      this.io.emit(event, payload);
    }
  }
}

export const socketBus = new SocketBus();
