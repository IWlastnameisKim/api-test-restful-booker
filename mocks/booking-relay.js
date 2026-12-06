// 예약 API 중계 서버 (booking-relay)
//
// 09-Service-Cases에서 "서비스가 예약 API를 호출했는가"를 확인하기 위한 테스트 도구입니다.
// reservation-service와 예약 API(Restful-booker) 사이에 두고, 받은 요청을 그대로 예약 API에 전달하면서
// 호출 내역을 기록합니다. 서비스는 평소처럼 동작하고, 테스트는 기록을 조회해 호출 건수를 확인합니다.
//
//   테스트 → reservation-service (케이스용, 3102) → 중계 서버 (3101) → Restful-booker (3001)
//
// 관리 경로 (예약 API 경로와 겹치지 않도록 /_relay 아래에 둠)
//   GET    /_relay/calls   기록 조회   200 [{ method, path, body, fault, status, ms, at }]
//   DELETE /_relay/calls   기록 초기화 204
//   PUT    /_relay/fault   장애 걸기   200 (설정된 장애) / 400 INVALID_FAULT
//   DELETE /_relay/fault   장애 해제   204 (걸려 있지 않아도 204)
//   그 밖의 요청은 모두 예약 API로 전달하고 기록합니다.
//
// 장애 (10-Booking-API-Faults용, 한 번에 하나, 해제할 때까지 유지)
//   method와 path(쿼리 제외)가 정확히 같은 호출에만 걸립니다. 장애가 걸린 호출도 기록에 남깁니다.
//   { "method": "POST", "path": "/booking", "type": "status", "status": 500 }
//       예약 API로 넘기지 않고, 정상적인 HTTP 응답을 상태만 지정한 코드로 보냄 (text/plain)
//   { "method": "POST", "path": "/booking", "type": "disconnect" }
//       예약 API로 넘기지 않고, HTTP 응답 없이 바로 소켓을 닫음
//   { "method": "POST", "path": "/booking", "type": "delay", "ms": 1500 }
//       연결을 유지한 채 ms 동안 아무것도 보내지 않은 뒤 예약 API로 전달 (그 사이 호출한 쪽이 끊어도 전달함)
//   기록의 fault: 걸린 장애 종류 (없으면 null). status: 실제로 돌려준 상태 코드 (끊김은 null)
//
// 실행: npm run relay
//   = node mocks/booking-relay.js --port 3101 --target http://localhost:3001
//   두 값 모두 필수입니다. 빠지면 엉뚱한 곳으로 전달하지 않도록 시작하지 않습니다.
//
// Node.js 기본 모듈만 사용합니다 (추가 설치 없음).

const http = require("http");

// ---------- 설정 읽기 ----------

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

const portRaw = arg("port");
const targetRaw = arg("target");
const configErrors = [];
if (!/^\d+$/.test(portRaw || "") || Number(portRaw) <= 0) configErrors.push(`--port: "${portRaw ?? ""}"는 양의 정수여야 함`);
let target;
try {
  target = new URL(targetRaw);
  if (!/^https?:$/.test(target.protocol)) throw new Error();
} catch {
  configErrors.push(`--target: "${targetRaw ?? ""}"는 http:// 또는 https:// 주소여야 함`);
}
if (configErrors.length) {
  console.error("[설정 오류] 중계 서버를 시작하지 않습니다.");
  for (const e of configErrors) console.error(`  - ${e}`);
  console.error("사용법: node mocks/booking-relay.js --port 3101 --target http://localhost:3001");
  process.exit(1);
}
const PORT = Number(portRaw);
const TARGET = targetRaw.replace(/\/$/, "");

// ---------- 호출 기록 ----------

let calls = [];

// ---------- 장애 설정 ----------

let fault = null;

// 잘못된 설정이면 이유를, 맞으면 null을 돌려준다
function checkFault(f) {
  if (!f || typeof f !== "object" || Array.isArray(f)) return "JSON 객체여야 함";
  if (typeof f.method !== "string" || !/^[A-Z]+$/.test(f.method)) return "method는 대문자 HTTP 메서드여야 함 (예: POST)";
  if (typeof f.path !== "string" || !f.path.startsWith("/") || f.path.includes("?")) return "path는 /로 시작하고 쿼리가 없어야 함 (예: /booking)";
  if (f.type === "status") {
    if (!Number.isInteger(f.status) || f.status < 100 || f.status > 599) return "status는 100~599 정수여야 함";
  } else if (f.type === "delay") {
    if (!Number.isInteger(f.ms) || f.ms <= 0) return "ms는 양의 정수여야 함";
  } else if (f.type !== "disconnect") {
    return "type은 status, disconnect, delay 중 하나여야 함";
  }
  return null;
}

const matchFault = (req, path) => (fault && fault.method === req.method && fault.path === path ? fault : null);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 전달하지 않는 헤더: 연결마다 다시 정해지는 값 (fetch가 새로 붙임)
const HOP_BY_HOP = ["host", "connection", "content-length", "transfer-encoding", "keep-alive"];

// 호출을 기록하고, 걸린 장애가 있으면 그대로 처리한 뒤 예약 API로 전달한다.
// 돌려주는 값: [상태, 헤더, 본문] 또는 null (끊김: 응답을 보내지 않음)
async function forward(req, raw, applied) {
  const started = Date.now();
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) if (!HOP_BY_HOP.includes(k)) headers[k] = v;

  let body = raw;
  try { body = raw ? JSON.parse(raw) : undefined; } catch { /* JSON이 아니면 글자 그대로 기록 */ }
  const call = { method: req.method, path: req.url, body, fault: applied ? applied.type : null, status: null, ms: null, at: new Date().toISOString() };
  calls.push(call);

  if (applied && applied.type === "status") {
    call.status = applied.status;
    call.ms = Date.now() - started;
    console.log(`[중계·장애] ${req.method} ${req.url} → ${applied.status} 응답 (예약 API로 넘기지 않음)`);
    return [applied.status, { "Content-Type": "text/plain; charset=utf-8" }, http.STATUS_CODES[applied.status] || "Fault"];
  }
  if (applied && applied.type === "disconnect") {
    call.ms = Date.now() - started;
    console.log(`[중계·장애] ${req.method} ${req.url} → 응답 없이 연결 끊음 (예약 API로 넘기지 않음)`);
    return null;
  }
  if (applied && applied.type === "delay") {
    console.log(`[중계·장애] ${req.method} ${req.url} → ${applied.ms}ms 지연 후 전달`);
    await sleep(applied.ms);
  }

  try {
    const res = await fetch(`${TARGET}${req.url}`, {
      method: req.method,
      headers,
      body: ["GET", "HEAD"].includes(req.method) || !raw ? undefined : raw,
    });
    const text = await res.text();
    call.status = res.status;
    call.ms = Date.now() - started;
    console.log(`[중계] ${req.method} ${req.url} → ${res.status} (${call.ms}ms)`);
    const contentType = res.headers.get("content-type");
    return [res.status, contentType ? { "Content-Type": contentType } : {}, text];
  } catch (err) {
    call.ms = Date.now() - started;
    console.log(`[중계] ${req.method} ${req.url} → 예약 API 연결 실패 (${err.message})`);
    return [502, { "Content-Type": "application/json; charset=utf-8" }, JSON.stringify({ error: "RELAY_TARGET_UNAVAILABLE" })];
  }
}

// ---------- 서버 ----------

const server = http.createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;

  const [path] = req.url.split("?");
  if (path === "/_relay/calls" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify(calls));
  }
  if (path === "/_relay/calls" && req.method === "DELETE") {
    calls = [];
    res.writeHead(204);
    return res.end();
  }
  if (path === "/_relay/fault" && req.method === "PUT") {
    let requested;
    try { requested = JSON.parse(raw); } catch { requested = undefined; }
    const problem = checkFault(requested);
    if (problem) {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ error: "INVALID_FAULT", message: problem }));
    }
    const { method, path: faultPath, type } = requested;
    fault = { method, path: faultPath, type, ...(type === "status" ? { status: requested.status } : {}), ...(type === "delay" ? { ms: requested.ms } : {}) };
    console.log(`[장애 설정] ${JSON.stringify(fault)}`);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify(fault));
  }
  if (path === "/_relay/fault" && req.method === "DELETE") {
    if (fault) console.log("[장애 해제]");
    fault = null;
    res.writeHead(204);
    return res.end();
  }
  if (path.startsWith("/_relay/")) {
    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ error: "NO_ROUTE", method: req.method, path }));
  }

  const result = await forward(req, raw, matchFault(req, path));
  if (!result) return req.socket.destroy(); // 끊김 장애: HTTP 응답 없이 소켓을 닫음
  const [status, headers, text] = result;
  if (res.destroyed || res.writableEnded) return; // 지연 중에 호출한 쪽이 연결을 끊음
  res.writeHead(status, headers);
  res.end(text);
});

server.listen(PORT, () => {
  console.log(`중계 서버 실행 중: http://localhost:${PORT} → ${TARGET}`);
  console.log("기록 조회 GET /_relay/calls, 초기화 DELETE /_relay/calls\n");
});
