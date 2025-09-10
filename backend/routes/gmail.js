import express from "express";
import { google } from "googleapis";
import oAuth2Client from "../utils/auth.js";

const router = express.Router();

// Step 1: Generate Google OAuth URL
router.get("/auth-url", (req, res) => {
  const SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"];
  const url = oAuth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
  });
  res.json({ url });
});

// Step 2: OAuth2 callback (Google will hit this after login)
router.get("/oauth2callback", async (req, res) => {
  const code = req.query.code;
  try {
    const { tokens } = await oAuth2Client.getToken(code);
    oAuth2Client.setCredentials(tokens);
    console.log("✅ Tokens received:", tokens);
    res.send("Login successful! You can close this window and return to the app.");
  } catch (err) {
    console.error("❌ Error exchanging code:", err);
    res.status(500).send("Authentication failed");
  }
});

// Step 3: Fetch starred emails
router.get("/starred", async (req, res) => {
  try {
    const gmail = google.gmail({ version: "v1", auth: oAuth2Client });
    const response = await gmail.users.messages.list({
      userId: "me",
      q: "is:starred",
      maxResults: 10,
    });

    const messages = response.data.messages || [];

    const starredEmails = await Promise.all(
      messages.map(async (msg) => {
        const details = await gmail.users.messages.get({
          userId: "me",
          id: msg.id,
        });
        return { id: msg.id, snippet: details.data.snippet };
      })
    );

    res.json(starredEmails);
  } catch (error) {
    console.error("❌ Error fetching starred emails:", error);
    res.status(500).send("Failed to fetch starred emails");
  }
});

export default router;
