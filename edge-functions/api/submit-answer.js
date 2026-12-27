export async function onRequest(context) {
  const { request, env } = context;

  const headers = new Headers({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8"
  });

  if (request.method === "OPTIONS") {
    return new Response(null, { headers, status: 204 });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({
      ok: false,
      error: "Method Not Allowed"
    }), {
      headers,
      status: 405
    });
  }

  try {
    if (!env || !env.ROOM_KV) {
      return new Response(JSON.stringify({
        ok: false,
        error: "ROOM_KV 未绑定"
      }), {
        headers,
        status: 500
      });
    }

    let body = {};
    try {
      body = await request.json();
    } catch (e) {
      body = {};
    }

    const roomCode = String(body.room || body.roomCode || body.code || "").trim().toUpperCase();
    const role = String(body.role || body.user || body.player || "").trim().toUpperCase();

    if (!roomCode) {
      return new Response(JSON.stringify({
        ok: false,
        error: "缺少房间号"
      }), {
        headers,
        status: 400
      });
    }

    if (role !== "A" && role !== "B") {
      return new Response(JSON.stringify({
        ok: false,
        error: "身份必须是 A 或 B"
      }), {
        headers,
        status: 400
      });
    }

    const raw = await env.ROOM_KV.get(roomCode);

    if (!raw) {
      return new Response(JSON.stringify({
        ok: false,
        error: "房间不存在"
      }), {
        headers,
        status: 404
      });
    }

    let roomData;
    try {
      roomData = JSON.parse(raw);
    } catch (e) {
      roomData = {
        room: roomCode,
        createdAt: Date.now(),
        A: null,
        B: null
      };
    }

    if (!roomData.room) roomData.room = roomCode;
    if (!("A" in roomData)) roomData.A = null;
    if (!("B" in roomData)) roomData.B = null;

    const name = body.name || (role === "A" ? "用户A" : "用户B");

    let scores = [];

    if (Array.isArray(body.scores)) {
      scores = body.scores;
    } else if (Array.isArray(body.answers)) {
      scores = calcScores(body.answers);
    } else {
      scores = [0, 0, 0, 0, 0, 0];
    }

    scores = normalizeScores(scores);

    roomData[role] = {
      name,
      scores,
      submittedAt: Date.now()
    };

    await env.ROOM_KV.put(roomCode, JSON.stringify(roomData), {
      expirationTtl: 86400
    });

    return new Response(JSON.stringify({
      ok: true,
      room: roomCode,
      roomCode: roomCode,
      role,
      complete: !!(roomData.A && roomData.B)
    }), {
      headers,
      status: 200
    });

  } catch (err) {
    return new Response(JSON.stringify({
      ok: false,
      error: err && err.message ? err.message : "提交失败"
    }), {
      headers,
      status: 500
    });
  }
}

function normalizeScores(scores) {
  const arr = Array.isArray(scores) ? scores.slice(0, 6) : [];
  while (arr.length < 6) arr.push(0);

  return arr.map(function (v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    if (n < 0) return 0;
    if (n > 100) return 100;
    return Math.round(n);
  });
}

function calcScores(answers) {
  const dims = 6;
  const sums = new Array(dims).fill(0);
  const counts = new Array(dims).fill(0);

  for (let i = 0; i < answers.length; i++) {
    const dim = i % dims;
    const value = Number(answers[i]);

    if (Number.isFinite(value)) {
      sums[dim] += value;
      counts[dim] += 1;
    }
  }

  const scores = [];

  for (let i = 0; i < dims; i++) {
    if (counts[i] === 0) {
      scores.push(0);
    } else {
      const avg = sums[i] / counts[i];

      // 兼容 1-5 分答案，换算到 0-100
      let score;
      if (avg <= 5) {
        score = ((avg - 1) / 4) * 100;
      } else {
        score = avg;
      }

      scores.push(Math.round(Math.max(0, Math.min(100, score))));
    }
  }

  return scores;
}