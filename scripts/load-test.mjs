#!/usr/bin/env node
// Bắn tải vào API để xem chịu được bao nhiêu. Chạy: node scripts/load-test.mjs
//   BASE_URL   mặc định http://127.0.0.1:3000
//   PATHNAME   mặc định /health/ready   (vd. /api/v1/chat/unread)
//   TOKENS     access token, cách nhau dấu phẩy (giới hạn tính theo tài khoản)
//   ORIGIN     origin của cổng ứng với token
//   STEPS      số người dùng đồng thời từng nấc, mặc định 5,20,50,100
//   SECONDS    thời gian mỗi nấc, mặc định 20
//   ALLOW_REMOTE=1  cho phép bắn vào máy không phải máy này
// Mặc định API chỉ nhận 100 request/phút mỗi địa chỉ, nên muốn đo sức máy thì
// chạy một bản API THỬ NGHIỆM với RATE_LIMIT_MAX thật lớn (vd. 10000000).
const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const path = process.env.PATHNAME ?? '/health/ready';
const tokens = (process.env.TOKENS ?? '').split(',').filter(Boolean);
const steps = (process.env.STEPS ?? '5,20,50,100').split(',').map(Number);
const seconds = Number(process.env.SECONDS ?? 20);

const { hostname } = new URL(base);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(hostname) && process.env.ALLOW_REMOTE !== '1') {
  console.error(`Từ chối bắn tải vào ${hostname}. Đặt ALLOW_REMOTE=1 nếu chắc chắn được phép.`);
  process.exit(2);
}

async function step(users) {
  const times = [];
  const statuses = {};
  const until = Date.now() + seconds * 1000;
  await Promise.all(
    Array.from({ length: users }, async (_, user) => {
      const headers = {};
      if (tokens.length) headers.Authorization = `Bearer ${tokens[user % tokens.length]}`;
      if (process.env.ORIGIN) headers.Origin = process.env.ORIGIN;
      while (Date.now() < until) {
        const started = performance.now();
        let status = 'lỗi mạng';
        try {
          const res = await fetch(base + path, { headers, signal: AbortSignal.timeout(10_000) });
          await res.arrayBuffer();
          status = res.status;
        } catch {
          // counted as a network error
        }
        times.push(performance.now() - started);
        statuses[status] = (statuses[status] ?? 0) + 1;
      }
    }),
  );
  times.sort((a, b) => a - b);
  const at = (p) => Math.round(times[Math.floor((times.length - 1) * p)] ?? 0);
  const ok = Object.entries(statuses)
    .filter(([s]) => Number(s) < 400)
    .reduce((sum, [, n]) => sum + n, 0);
  return {
    'người đồng thời': users,
    'request/giây': Math.round(times.length / seconds),
    'p50 ms': at(0.5),
    'p95 ms': at(0.95),
    'p99 ms': at(0.99),
    'thành công %': times.length ? Math.round((ok / times.length) * 1000) / 10 : 0,
    'mã trả về': JSON.stringify(statuses),
  };
}

console.log(`GET ${base}${path}, mỗi nấc ${seconds} giây`);
const results = [];
for (const users of steps) results.push(await step(users));
console.table(results);
console.log(
  '429 là bị giới hạn tần suất, không phải server quá tải. Có 429 thì con số chưa phản ánh sức máy:\nchạy bản API thử nghiệm với RATE_LIMIT_MAX=10000000 rồi đo lại.',
);
