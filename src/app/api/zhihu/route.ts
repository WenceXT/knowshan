import { NextResponse } from "next/server";

const ZHIHU_DEV_BASE = "https://developer.zhihu.com";

function getServerSecret(req: Request): string {
  const headerKey = req.headers.get("x-zhihu-key") || "";
  return (
    headerKey.trim() ||
    (process.env.ZHIHU_ACCESS_SECRET || "").trim()
  ).replace(/^Bearer\s+/i, "");
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action") || "hot_list";
  const limit = Math.min(30, Math.max(1, Number(searchParams.get("limit") || 12)));
  const secret = getServerSecret(req);
  const ts = String(Math.floor(Date.now() / 1000));

  if (action === "status") {
    return NextResponse.json({
      ok: true,
      configured: Boolean(secret),
    });
  }

  if (action === "search") {
    const query = (searchParams.get("query") || "").trim();
    if (!query || !secret) {
      return NextResponse.json({ ok: false, items: [], message: "未配置 ZHIHU_ACCESS_SECRET" });
    }
    try {
      // 优先走官方「问题发现 API」获取纯问题 URL，若为空再走「知乎搜索 API」
      const recRes = await fetch(
        `${ZHIHU_DEV_BASE}/api/v1/user/question_recommendations?Query=${encodeURIComponent(
          query
        )}&Count=6`,
        {
          headers: {
            Authorization: `Bearer ${secret}`,
            "X-Request-Timestamp": ts,
          },
          signal: AbortSignal.timeout(8000),
        }
      );
      const recJson = await recRes.json();
      const recItems = recJson?.Data?.Items || [];
      if (recJson?.Code === 0 && Array.isArray(recItems) && recItems.length > 0) {
        return NextResponse.json({
          ok: true,
          items: recItems,
          message: "ok",
        });
      }

      const r = await fetch(
        `${ZHIHU_DEV_BASE}/api/v1/content/zhihu_search?Query=${encodeURIComponent(
          query
        )}&Count=8`,
        {
          headers: {
            Authorization: `Bearer ${secret}`,
            "X-Request-Timestamp": ts,
          },
          signal: AbortSignal.timeout(8500),
        }
      );
      const j = await r.json();
      const rawItems = j?.Data?.Items || j?.data?.items || [];
      return NextResponse.json({
        ok: j?.Code === 0 || j?.code === 0 || j?.code === 200,
        items: rawItems,
        message: j?.Message || "ok",
      });
    } catch {
      return NextResponse.json({ ok: false, items: [], message: "知乎搜索请求超时" });
    }
  }

  // hot_list：优先走知乎开放平台，若本地未配 Key 则服务端兜底拉取知乎公开热榜真实问题 ID
  if (secret) {
    try {
      const r = await fetch(
        `${ZHIHU_DEV_BASE}/api/v1/content/hot_list?Limit=${limit}`,
        {
          headers: {
            Authorization: `Bearer ${secret}`,
            "X-Request-Timestamp": ts,
          },
          signal: AbortSignal.timeout(8500),
        }
      );
      const j = await r.json();
      if (j?.Code === 0 && Array.isArray(j?.Data?.Items)) {
        return NextResponse.json({
          ok: true,
          items: j.Data.Items,
          message: "已通过服务端连接知乎开放平台热榜",
        });
      }
    } catch {
      // fall through
    }
  }

  try {
    const pub = await fetch(
      `https://api.zhihu.com/topstory/hot-lists/total?limit=${limit}`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (pub.ok) {
      const pj = await pub.json();
      const items = (pj?.data || [])
        .map((entry: { target?: { id?: number | string; title?: string; excerpt?: string } }) => {
          const id = entry?.target?.id;
          const title = entry?.target?.title;
          if (!id || !title) return null;
          return {
            Title: title,
            Url: `https://www.zhihu.com/question/${id}`,
            Summary: entry?.target?.excerpt || "",
          };
        })
        .filter(Boolean);
      return NextResponse.json({
        ok: items.length > 0,
        items,
        message: "已同步知乎实时公开热榜真题",
      });
    }
  } catch {
    // ignore
  }

  return NextResponse.json({ ok: false, items: [], message: "暂未获取到热榜数据" });
}

export async function POST(req: Request) {
  const secret = getServerSecret(req);
  if (!secret) {
    return NextResponse.json({ ok: false, message: "未配置 ZHIHU_ACCESS_SECRET" });
  }

  try {
    const body = await req.json();
    const model = body.model || "zhida-fast-1p5";
    const sys = String(body.systemPrompt || "").trim();
    const usr = String(body.userPrompt || "").trim();
    const combinedPrompt = sys ? `${sys}\n\n${usr}` : usr;
    const r = await fetch(`${ZHIHU_DEV_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
        "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: combinedPrompt }],
        stream: false,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const j = await r.json();
    const content = j?.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) {
      return NextResponse.json({ ok: true, content: content.trim() });
    }
    return NextResponse.json({ ok: false, message: j?.Message || "直答返回为空" });
  } catch {
    return NextResponse.json({ ok: false, message: "调用知乎直答超时" });
  }
}
