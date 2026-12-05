FROM oven/bun:1.2-alpine
WORKDIR /app
COPY server.ts edits.ts ./
COPY public ./public
# Vendor the exact Jolt WASM-compat ESM build: browsers need no CDN or runtime download.
RUN mkdir -p /tmp/domino-deps /app/public/domino-lab && cd /tmp/domino-deps && \
    printf '{"private":true,"dependencies":{"jolt-physics":"0.23.0"}}' > package.json && \
    bun install --ignore-scripts && \
    cp node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js /app/public/domino-lab/jolt-0.23.0.wasm-compat.js && \
    rm -rf /tmp/domino-deps
ENV PORT=8080 NODE_ENV=production
EXPOSE 8080
USER bun
CMD ["bun", "run", "server.ts"]
