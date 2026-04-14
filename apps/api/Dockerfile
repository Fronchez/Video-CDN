FROM node:22-bullseye-slim AS base
WORKDIR /app
COPY package.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/player/package.json apps/player/package.json
RUN npm install

FROM node:22-bullseye-slim AS build
WORKDIR /app
COPY --from=base /app/node_modules ./node_modules
COPY . .
RUN npm run prisma:generate --workspace @videocdn/api
RUN npm run build --workspace @videocdn/api

FROM node:22-bullseye-slim
WORKDIR /app
ENV DEBIAN_FRONTEND=noninteractive
ARG INSTALL_FFMPEG=true
RUN if [ "$INSTALL_FFMPEG" = "true" ]; then \
    apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates libstdc++6 libgcc-s1 openssl \
    && rm -rf /var/lib/apt/lists/*; \
  fi
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/scripts ./apps/api/scripts
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "dist/src/main.js"]
