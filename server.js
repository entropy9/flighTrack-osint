// server.js
import express from "express";
import cors from "cors";

const app = express();
app.use(cors());           // allow your front-end
app.use(express.json());

const PORT = process.env.PORT || 3000;

// --- CONFIG: put these in your env in real life ---
const OPENSKY_CLIENT_ID = process.env.OPENSKY_CLIENT_ID || "cadsurfer-api-client";
const OPENSKY_CLIENT_SECRET = process.env.OPENSKY_CLIENT_SECRET || "JuCKEW2NT53cCydTPgZJdah4uv7bYF2B";

const TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const STATES_URL = "https://opensky-network.org/api/states/all";

// --- TOKEN CACHE ---
let accessToken = null;
let tokenExpiresAt = 0; // epoch ms

async function getAccessToken() {
  const now = Date.now();

  // Reuse token if not expiring in the next 60s
  if (accessToken && now < tokenExpiresAt - 60_000) {
    return accessToken;
  }

  const body = new URLSearchParams();
  body.append("grant_type", "client_credentials");
  body.append("client_id", OPENSKY_CLIENT_ID);
  body.append("client_secret", OPENSKY_CLIENT_SECRET);

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("Failed to get OpenSky token:", res.status, text);
    throw new Error("OpenSky auth failed");
  }

  const data = await res.json();
  accessToken = data.access_token;
  const expiresIn = data.expires_in || 1800; // seconds, default 30 min
  tokenExpiresAt = now + expiresIn * 1000;

  return accessToken;
}

// --- PROXY ENDPOINT ---
// Front-end calls: GET http://localhost:3000/api/states/all[?lamin=...&...]
app.get("/api/states/all", async (req, res) => {
  try {
    const token = await getAccessToken();

    const query = new URLSearchParams(req.query).toString();
    const url = query ? `${STATES_URL}?${query}` : STATES_URL;

    const upstream = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const text = await upstream.text();
    res
      .status(upstream.status)
      .set("Content-Type", upstream.headers.get("content-type") || "application/json")
      .send(text);
  } catch (err) {
    console.error("Error proxying /states/all:", err);
    res.status(500).json({ error: "Failed to fetch states from OpenSky" });
  }
});

app.listen(PORT, () => {
  console.log(`OpenSky proxy listening on http://localhost:${PORT}`);
});
