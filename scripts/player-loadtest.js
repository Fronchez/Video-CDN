const http = require('http');
const https = require('https');
const { performance } = require('perf_hooks');

const PLAYER_PUBLIC_ID = process.env.LOADTEST_PUBLIC_ID || '70394cf6-6d48-4a80-b260-d2a0d4bed6cc';
const VIEWERS = Number(process.env.LOADTEST_VIEWERS || 5000);
const API_BASE = process.env.LOADTEST_API_BASE || 'http://localhost:4000';
const SITE = process.env.LOADTEST_SITE || 'app.example.com';
const REFERER = process.env.LOADTEST_REFERER || `https://${SITE}/`;

const httpAgent = new http.Agent({
  keepAlive: true,
  maxSockets: Math.max(6000, VIEWERS + 100),
  maxTotalSockets: Math.max(6000, VIEWERS + 100),
});

const httpsAgent = new https.Agent({
  keepAlive: true,
  maxSockets: Math.max(6000, VIEWERS + 100),
  maxTotalSockets: Math.max(6000, VIEWERS + 100),
});

function request(targetUrl) {
  const url = new URL(targetUrl);
  const transport = url.protocol === 'https:' ? https : http;
  const agent = url.protocol === 'https:' ? httpsAgent : httpAgent;

  return new Promise((resolve, reject) => {
    const startedAt = performance.now();
    const req = transport.request(
      url,
      {
        method: 'GET',
        agent,
        headers: {
          Connection: 'keep-alive',
          Accept: '*/*',
          Referer: REFERER,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const endedAt = performance.now();
          resolve({
            statusCode: res.statusCode || 0,
            durationMs: endedAt - startedAt,
            body: Buffer.concat(chunks).toString('utf-8'),
            bytes: Number(res.headers['content-length'] || Buffer.concat(chunks).length || 0),
          });
        });
      },
    );

    req.on('error', (error) => {
      reject(error);
    });

    req.end();
  });
}

function percentile(sortedValues, p) {
  if (!sortedValues.length) return 0;
  const index = Math.min(sortedValues.length - 1, Math.ceil((p / 100) * sortedValues.length) - 1);
  return sortedValues[Math.max(0, index)];
}

function summarise(name, startedAt, finishedAt, results) {
  const durations = results.map((item) => item.durationMs).sort((a, b) => a - b);
  const successes = results.filter((item) => item.ok).length;
  const failures = results.length - successes;
  const wallMs = finishedAt - startedAt;
  const bytes = results.reduce((sum, item) => sum + (item.bytes || 0), 0);

  return {
    name,
    requests: results.length,
    successes,
    failures,
    successRate: Number(((successes / results.length) * 100).toFixed(2)),
    wallTimeMs: Number(wallMs.toFixed(2)),
    throughputRps: Number(((results.length / wallMs) * 1000).toFixed(2)),
    avgMs: Number((durations.reduce((sum, value) => sum + value, 0) / durations.length).toFixed(2)),
    minMs: Number((durations[0] || 0).toFixed(2)),
    p50Ms: Number(percentile(durations, 50).toFixed(2)),
    p95Ms: Number(percentile(durations, 95).toFixed(2)),
    p99Ms: Number(percentile(durations, 99).toFixed(2)),
    maxMs: Number((durations[durations.length - 1] || 0).toFixed(2)),
    bytesTransferred: bytes,
  };
}

async function runPhase(name, producer) {
  const startedAt = performance.now();
  const tasks = Array.from({ length: VIEWERS }, async () => {
    try {
      const response = await producer();
      return {
        ok: response.statusCode >= 200 && response.statusCode < 400,
        statusCode: response.statusCode,
        durationMs: response.durationMs,
        bytes: response.bytes,
      };
    } catch (error) {
      return {
        ok: false,
        statusCode: 0,
        durationMs: 0,
        bytes: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  const results = await Promise.all(tasks);
  const finishedAt = performance.now();
  return summarise(name, startedAt, finishedAt, results);
}

function absoluteFromPlaylist(baseUrl, line) {
  return new URL(line.trim(), baseUrl).toString();
}

async function resolvePlaybackTargets() {
  const configUrl = `${API_BASE}/player/${PLAYER_PUBLIC_ID}?site=${encodeURIComponent(SITE)}`;
  const configResponse = await request(configUrl);
  if (configResponse.statusCode < 200 || configResponse.statusCode >= 400) {
    throw new Error(`Config request failed with status ${configResponse.statusCode}: ${configResponse.body}`);
  }
  const config = JSON.parse(configResponse.body);
  const masterUrl = config.playback.hlsMaster;
  if (!masterUrl) {
    throw new Error('У видео нет HLS master playlist для нагрузочного теста');
  }

  const masterResponse = await request(masterUrl);
  if (masterResponse.statusCode < 200 || masterResponse.statusCode >= 400) {
    throw new Error(`Master request failed with status ${masterResponse.statusCode}: ${masterResponse.body}`);
  }
  const masterLines = masterResponse.body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith('#'));

  const variantUrl = absoluteFromPlaylist(masterUrl, masterLines[0]);
  const variantResponse = await request(variantUrl);
  if (variantResponse.statusCode < 200 || variantResponse.statusCode >= 400) {
    throw new Error(`Variant request failed with status ${variantResponse.statusCode}: ${variantResponse.body}`);
  }
  const variantLines = variantResponse.body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith('#'));

  const segmentUrl = absoluteFromPlaylist(variantUrl, variantLines[0]);
  return { configUrl, masterUrl, variantUrl, segmentUrl };
}

async function main() {
  console.log(`Player load test started for ${VIEWERS} simultaneous viewers`);
  console.log(`Target publicId: ${PLAYER_PUBLIC_ID}`);

  const targets = await resolvePlaybackTargets();
  console.log('Resolved targets:');
  console.log(JSON.stringify(targets, null, 2));

  const configPhase = await runPhase('player-config', () => request(targets.configUrl));
  const masterPhase = await runPhase('hls-master', () => request(targets.masterUrl));
  const variantPhase = await runPhase('hls-variant', () => request(targets.variantUrl));
  const segmentPhase = await runPhase('hls-segment-000', () => request(targets.segmentUrl));

  const flowPhase = await runPhase('full-startup-flow', async () => {
    const configRes = await request(targets.configUrl);
    const masterRes = await request(targets.masterUrl);
    const variantRes = await request(targets.variantUrl);
    const segmentRes = await request(targets.segmentUrl);

    return {
      statusCode:
        [configRes.statusCode, masterRes.statusCode, variantRes.statusCode, segmentRes.statusCode].every(
          (code) => code >= 200 && code < 400,
        )
          ? 200
          : 500,
      durationMs: configRes.durationMs + masterRes.durationMs + variantRes.durationMs + segmentRes.durationMs,
      bytes: configRes.bytes + masterRes.bytes + variantRes.bytes + segmentRes.bytes,
    };
  });

  const report = {
    viewers: VIEWERS,
    generatedAt: new Date().toISOString(),
    targets,
    phases: [configPhase, masterPhase, variantPhase, segmentPhase, flowPhase],
  };

  console.log('LOAD_TEST_REPORT_START');
  console.log(JSON.stringify(report, null, 2));
  console.log('LOAD_TEST_REPORT_END');
}

main().catch((error) => {
  console.error('LOAD_TEST_FAILED');
  console.error(error);
  process.exitCode = 1;
});
