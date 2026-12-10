# Full-Stack Production Container for Render & Google Cloud Run
FROM node:22-slim AS builder
WORKDIR /app
COPY package*.json ./
COPY server/package*.json ./server/
COPY client/package*.json ./client/
RUN npm install --include=dev
COPY server/ ./server/
COPY client/ ./client/
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=10000
COPY package*.json ./
COPY server/package*.json ./server/
COPY client/package*.json ./client/
RUN npm install --omit=dev
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/data ./server/data
COPY --from=builder /app/client/dist ./client/dist
EXPOSE 10000
CMD ["node", "server/dist/server.js"]
