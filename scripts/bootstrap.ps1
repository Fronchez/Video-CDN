Copy-Item .env.example .env -Force
npm install
npm run prisma:generate --workspace @videocdn/api
docker compose up -d postgres redis minio createbuckets mailpit
Start-Sleep -Seconds 8
npm run prisma:migrate --workspace @videocdn/api -- --name init
npm run prisma:seed --workspace @videocdn/api
docker compose up -d api web player nginx prometheus grafana
