Copy-Item .env.example .env -Force -ErrorAction SilentlyContinue
docker compose up -d postgres redis minio createbuckets mailpit
npm run prisma:generate --workspace @videocdn/api
npm run prisma:migrate --workspace @videocdn/api -- --name dev
npm run prisma:seed --workspace @videocdn/api
Start-Process powershell -ArgumentList "-NoExit", "-Command", "npm run dev --workspace @videocdn/api"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "npm run dev --workspace @videocdn/web"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "npm run dev --workspace @videocdn/player"
