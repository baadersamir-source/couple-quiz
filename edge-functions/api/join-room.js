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
      roomData = {
        room: roomCode,
        createdAt: Date.now(),
        A: null,
        B: null,
        joinedA: false,
        joinedB: false
      };
    }

    if (!roomData.room) roomData.room = roomCode;
    if (!("A" in roomData)) roomData.A = null;
    if (!("B" in roomData)) roomData.B = null;
    if (!("joinedA" in roomData)) roomData.joinedA = false;
    if (!("joinedB" in roomData)) roomData.joinedB = false;

    let role = "";

    if (!roomData.joinedA) {
      role = "A";
      roomData.joinedA = true;
      roomData.joinedAtA = Date.now();
    } else if (!roomData.joinedB) {
      role = "B";
      roomData.joinedB = true;
      roomData.joinedAtB = Date.now();
    } else {
      return new Response(JSON.stringify({
        ok: false,
        error: "房间人数已满"
      }), {
        headers,
        status: 400
      });
    }

    await env.ROOM_KV.put(roomCode, JSON.stringify(roomData), {
      expirationTtl: 86400
    });

    return new Response(JSON.stringify({
      ok: true,
      room: roomCode,
      roomCode: roomCode,
      code: roomCode,
      role: role
    }), {
      headers,
      status: 200
    });

  } catch (err) {
    return new Response(JSON.stringify({
      ok: false,
      error: err && err.message ? err.message : "加入房间失败"
    }), {
      headers,
      status: 500
    });
  }
}