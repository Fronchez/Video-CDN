FROM node:22-alpine AS base
WORKDIR /app
COPY package.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/player/package.json apps/player/package.json
RUN npm install

FROM node:22-alpine AS build
WORKDIR /app
ARG VITE_API_URL
ENV VITE_API_URL=${VITE_API_URL}
COPY --from=base /app/node_modules ./node_modules
COPY . .
RUN npm run build --workspace @videocdn/player

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/player ./
EXPOSE 3001
CMD ["node_modules/.bin/vite", "preview", "--host", "0.0.0.0", "--port", "3001"]
