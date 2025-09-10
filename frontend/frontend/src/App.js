import React, { useEffect, useState } from "react";

const CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;

function App() {
  const [tokenClient, setTokenClient] = useState(null);

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      if (!window.google?.accounts?.oauth2) {
        console.error("Google Identity library not loaded");
        return;
      }

      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope:
          "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.events",
        callback: (resp) => {
          if (resp.error) {
            console.error("Token error", resp);
            return;
          }
          console.log("✅ Access Token:", resp.access_token);
          sendTokenToBackend(resp.access_token);
        },
      });

      setTokenClient(client);
    };

    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  const handleAuthClick = () => {
    if (!tokenClient) {
      console.warn("Token client not ready yet. Try again in a moment.");
      return;
    }
    tokenClient.requestAccessToken({ prompt: "consent" });
  };

  async function sendTokenToBackend(token) {
    try {
      await fetch("http://localhost:5000/api/set-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
    } catch (err) {
      console.error("Failed to send token to backend", err);
    }
  }

  return (
    <div style={{ padding: 20 }}>
      <h2>📩 Gmail Auto Reminder System</h2>
      <button
        onClick={handleAuthClick}
        style={{ padding: "8px 14px", cursor: "pointer" }}
      >
        Sign in & grant Gmail + Calendar access
      </button>
      <p style={{ marginTop: 20, color: "green" }}>
        ✅ After signing in, any starred mail will automatically create a
        calendar reminder (checked every 2 minutes).
      </p>
    </div>
  );
}

export default App;
