import "dotenv/config";
import express from "express";
import cors from "cors";
import { google } from "googleapis";
import fetch from "node-fetch";
import cron from "node-cron";
import fs from "fs";
import { parse, isValid, formatISO } from "date-fns";

const { GEMINI_API_KEY, PORT = 5000 } = process.env;
const app = express();

app.use(express.json());
app.use(cors({ origin: "http://localhost:3000", credentials: true }));

// Load credentials and create OAuth2 client with refresh token
let credentials = JSON.parse(fs.readFileSync("./token.json"));
const oAuth2Client = new google.auth.OAuth2(
  credentials.client_id,
  credentials.client_secret,
  credentials.redirect_uris[0]
);
oAuth2Client.setCredentials({ refresh_token: credentials.refresh_token });

let processedMessageIds = new Set();

async function fetchStarredMails(maxResults = 5) {
  const gmail = google.gmail({ version: "v1", auth: oAuth2Client });
  const listRes = await gmail.users.messages.list({
    userId: "me",
    q: "is:starred",
    maxResults,
  });
  const messages = listRes.data.messages || [];
  const detailed = await Promise.all(
    messages.map(async (m) => {
      const details = await gmail.users.messages.get({
        userId: "me",
        id: m.id,
        format: "full",
      });
      const headers = details.data.payload?.headers || [];
      const getHeader = (name) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
      return {
        id: m.id,
        subject: getHeader("Subject"),
        from: getHeader("From"),
        snippet: details.data.snippet || "",
        headers,
        payload: details.data.payload,
      };
    })
  );
  return detailed;
}

// Check if event already exists on the specific date with message ID
async function eventExistsOnDate(calendar, date, messageId) {
  const startOfDay = `${date}T00:00:00Z`;
  const endOfDay = `${date}T23:59:59Z`;

  const res = await calendar.events.list({
    calendarId: "primary",
    timeMin: startOfDay,
    timeMax: endOfDay,
    q: messageId,
    singleEvents: true,
  });

  return res.data.items && res.data.items.length > 0;
}

async function parseDateFromSummary(summary) {
  // Try to extract any date-like substring
  // Regex looks for dates formats like "YYYY-MM-DD" or "20th Sept" or "Sept 20, 2025"
  const dateRegex = /\b(\d{4}-\d{2}-\d{2})\b|(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,}\s*,?\s*\d{0,4})|([A-Za-z]{3,}\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?)/gi;
  const matches = summary.match(dateRegex);

  if (!matches) return null;

  for (const m of matches) {
    // Attempt to parse date with date-fns parse function (assumes current year if year missing)
    let parsedDate = parse(m, "d MMM yyyy", new Date());
    if (!isValid(parsedDate)) {
      parsedDate = parse(m, "d MMM", new Date());
      // If year missing, add current year
      if (isValid(parsedDate)) {
        parsedDate.setFullYear(new Date().getFullYear());
      }
    }
    if (!isValid(parsedDate)) {
      // fallback parse ISO strings
      parsedDate = new Date(m);
    }
    if (isValid(parsedDate)) {
      return formatISO(parsedDate, { representation: "date" }); // YYYY-MM-DD
    }
  }
  return null;
}

async function processMessage(message) {
  try {
    const getHeader = (name) =>
      message.headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
    const receivedDateRaw = getHeader("Date");
    let receivedDate = null;
    if (receivedDateRaw) {
      const parsedDate = new Date(receivedDateRaw);
      if (!isNaN(parsedDate.getTime())) {
        receivedDate = parsedDate.toISOString().split("T")[0];
        console.log(`📩 Received date parsed: ${receivedDate}`);
      }
    }

    let bodyData = message.payload?.parts?.[0]?.body?.data || message.payload?.body?.data || "";
    let decodedBody = "";
    if (bodyData) {
      decodedBody = Buffer.from(bodyData, "base64").toString("utf-8");
    }

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Summarize this email in 3 short bullet points.
If the email contains an important deadline, submission date, meeting date, or reply-by date, extract that date and include it. 
Keep the summary concise and clear.
Email Content:
${decodedBody || message.snippet}`,
                },
              ],
            },
          ],
        }),
      }
    );

    const geminiData = await geminiResponse.json();
    const summaryText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    console.log(`🤖 Gemini summary: ${summaryText}`);

    // Use our custom parser to extract date from summary
    let eventDate = await parseDateFromSummary(summaryText);

    if (eventDate) {
      console.log(`📅 Parsed important date from summary: ${eventDate}`);
    } else if (receivedDate) {
      const fallbackDateObj = new Date(receivedDate);
      fallbackDateObj.setDate(fallbackDateObj.getDate() + 2);
      eventDate = fallbackDateObj.toISOString().split("T")[0];
      console.log(`📅 No valid date in summary, using fallback date: ${eventDate}`);
    } else {
      eventDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
      console.log(`📅 No dates found, using final fallback date: ${eventDate}`);
    }

    const calendar = google.calendar({ version: "v3", auth: oAuth2Client });
    const eventAlreadyExists = await eventExistsOnDate(calendar, eventDate, message.id);

    if (eventAlreadyExists) {
      console.log(`ℹ️ Event already exists for message ID: ${message.id} | Subject: ${message.subject} | Date: ${eventDate}. Skipping creation.`);
      return;
    }

    const gmailLink = `https://mail.google.com/mail/u/0/#inbox/${message.id}`;

    await calendar.events.insert({
      calendarId: "primary",
      requestBody: {
        summary: `📌 Reminder from Gmail: ${message.subject}`,
        description: `Message ID: ${message.id}\n\nSummary:\n${summaryText}\n\nOpen Email: ${gmailLink}`,
        start: { date: eventDate },
        end: { date: eventDate },
      },
    });

    console.log(`✅ Calendar event created for message ID: ${message.id} | Subject: ${message.subject} | Date: ${eventDate} | Gmail link added`);

  } catch (error) {
    console.error(`❌ Error processing message ID: ${message.id}:`, error.message);
  }
}

// Cron job every 2 minutes
cron.schedule("*/2 * * * *", async () => {
  console.log("⏳ Running cron: Checking starred mails...");
  const mails = await fetchStarredMails(5);
  for (const mail of mails) {
    if (!processedMessageIds.has(mail.id)) {
      await processMessage(mail);
      processedMessageIds.add(mail.id);
    }
  }
});

// API endpoint for debugging
app.get("/api/gmail/starred", async (req, res) => {
  try {
    const mails = await fetchStarredMails(parseInt(req.query.max || "5", 10));
    res.json(mails);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch mails" });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
