FROM oven/bun:1.2-alpine
WORKDIR /app
COPY server.ts edits.ts mini-symphony.ts flirt-flow-token.ts ./
COPY braindance ./braindance
COPY bookmark-studio ./bookmark-studio
COPY echo-swarm ./echo-swarm
COPY battlegrounds/server.mjs ./battlegrounds/server.mjs
COPY kanto-voice ./kanto-voice
COPY living-pensieve ./living-pensieve
COPY empress-curator ./empress-curator
COPY public ./public
ENV PORT=8080 NODE_ENV=production
EXPOSE 8080
USER bun
CMD ["bun", "run", "server.ts"]
