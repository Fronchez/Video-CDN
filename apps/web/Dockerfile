FROM node:22-alpine AS base
WORKDIR /app
COPY package.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/player/package.json apps/player/package.json
RUN npm install

FROM node:22-alpine AS build
WORKDIR /app
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_PLAYER_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_PLAYER_URL=${NEXT_PUBLIC_PLAYER_URL}
COPY --from=base /app/node_modules ./node_modules
COPY . .
RUN npm run build --workspace @videocdn/web

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/web ./
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
