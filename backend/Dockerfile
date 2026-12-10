# Development image for the entertainME API.
# Used by docker-compose.yml; source code is bind-mounted over /app so edits
# reload without rebuilding. Rebuild only when dependencies change.
FROM node:24

WORKDIR /app

# Install dependencies first for better layer caching. The Prisma schema is
# needed here because `npm install` runs `prisma generate` (postinstall).
COPY package*.json ./
COPY prisma ./prisma
RUN npm install

COPY . .

EXPOSE 5001

# Apply migrations, then start the dev server. --poll makes file watching
# work on bind mounts from Windows/macOS hosts.
CMD ["sh", "-c", "npx prisma migrate deploy && npx ts-node-dev --respawn --transpile-only --poll src/server.ts"]
