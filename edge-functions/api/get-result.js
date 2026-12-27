export async function onRequest(context) {
  const { request, env } = context;

  const headers = new Headers({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8"
  });

  if (request.method === "OPTIONS") {
    return new Response(null, { headers, status: 204 });
  }

  if (request.method !== "GET") {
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

    const url = new URL(request.url);
    const roomCode = String(
      url.searchParams.get("room") ||
      url.searchParams.get("roomCode") ||
      url.searchParams.get("code") ||
      ""
    ).trim().toUpperCase();

    if (!roomCode) {
      return new Response(JSON.stringify({
        ok: false,
        error: "缺少房间号"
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
      return new Response(JSON.stringify({
        ok: false,
        error: "房间数据损坏"
      }), {
        headers,
        status: 500
      });
    }

    const A = roomData.A || null;
    const B = roomData.B || null;

    if (!A || !B) {
      return new Response(JSON.stringify({
        ok: true,
        complete: false,
        room: roomCode,
        roomCode: roomCode,
        A,
        B,
        message: "等待另一方完成"
      }), {
        headers,
        status: 200
      });
    }

    const scoresA = normalizeScores(A.scores);
    const scoresB = normalizeScores(B.scores);

    const dimensions = calcDimensions(scoresA, scoresB);
    const total = calcTotal(dimensions);

    return new Response(JSON.stringify({
      ok: true,
      complete: true,
      room: roomCode,
      roomCode: roomCode,

      A: {
        name: A.name || "用户A",
        scores: scoresA
      },

      B: {
        name: B.name || "用户B",
        scores: scoresB
      },

      dimensions,
      total,
      score: total
    }), {
      headers,
      status: 200
    });

  } catch (err) {
    return new Response(JSON.stringify({
      ok: false,
      error: err && err.message ? err.message : "获取结果失败"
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

function calcDimensions(scoresA, scoresB) {
  const result = [];

  for (let i = 0; i < 6; i++) {
    const a = Number(scoresA[i]) || 0;
    const b = Number(scoresB[i]) || 0;

    // 两个人该维度的亲密匹配度：
    // 基础取双方平均值，同时扣除差异值。
    const avg = (a + b) / 2;
    const diff = Math.abs(a - b);
    const score = Math.round(Math.max(0, Math.min(100, avg - diff * 0.35)));

    result.push(score);
  }

  return result;
}

function calcTotal(dimensions) {
  if (!Array.isArray(dimensions) || dimensions.length === 0) return 0;

  const sum = dimensions.reduce(function (acc, v) {
    const n = Number(v);
    return acc + (Number.isFinite(n) ? n : 0);
  }, 0);

  return Math.round(sum / dimensions.length);
}