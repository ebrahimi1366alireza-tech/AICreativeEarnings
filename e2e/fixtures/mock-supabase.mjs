import http from "node:http";

const PORT = 4010;
const USER = { id: "00000000-0000-4000-8000-000000000001", email: "playwright-kyc@example.test", user_metadata: { full_name: "Playwright KYC Fixture" } };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  const json = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  };

  if (url.pathname === "/health") return json(200, { ok: true });

  if (url.pathname === "/auth/v1/user" && req.method === "GET") {
    if (req.headers.authorization === "Bearer rotated-access-fixture") {
      return json(200, USER);
    }
    return json(401, { message: "Invalid JWT", code: "invalid_token" });
  }

  if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const payload = JSON.parse(body || "{}");
    if (payload.refresh_token !== "valid-refresh-fixture") {
      return json(400, { error: "invalid_grant", message: "Invalid refresh token" });
    }
    return json(200, {
      access_token: "rotated-access-fixture",
      refresh_token: "rotated-refresh-fixture",
      token_type: "bearer",
      expires_in: 3600,
      user: USER,
    });
  }

  if (url.pathname === "/rest/v1/human_verification_handoffs" && req.method === "GET") {
    if (req.headers.authorization !== "Bearer rotated-access-fixture") {
      return json(401, { message: "Unauthorized" });
    }
    return json(200, []);
  }

  return json(404, { message: "Mock Supabase endpoint not found" });
});

server.listen(PORT, "127.0.0.1");
