export async function onRequest(context) {
  const { request, env } = context;

  const headers = new Headers({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8"
  });

  if (request.method === "OPTIONS") {
    return new Response(null, {
      headers,
      status: 204
    });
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

    let roomCode = generateRoomCode();
    let exists = await env.ROOM_KV.get(roomCode);

    let retry = 0;
    while (exists && retry < 5) {
      roomCode = generateRoomCode();
      exists = await env.ROOM_KV.get(roomCode);
      retry++;
    }

    if (exists) {
      return new Response(JSON.stringify({
        ok: false,
        error: "房间号生成失败，请重试"
      }), {
        headers,
        status: 500
      });
    }

    const roomData = {
      room: roomCode,
      roomCode: roomCode,
      code: roomCode,
      createdAt: Date.now(),
      joinedA: false,
      joinedB: false,
      A: null,
      B: null
    };

    await env.ROOM_KV.put(roomCode, JSON.stringify(roomData), {
      expirationTtl: 86400
    });

    return new Response(JSON.stringify({
      ok: true,
      room: roomCode,
      roomCode: roomCode,
      code: roomCode
    }), {
      headers,
      status: 200
    });

  } catch (err) {
    return new Response(JSON.stringify({
      ok: false,
      error: err && err.message ? err.message : "创建房间失败"
    }), {
      headers,
      status: 500
    });
  }
}

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}