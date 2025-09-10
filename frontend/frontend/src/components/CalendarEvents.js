import React, { useState } from "react";
import { createCalendarEvent } from "../utils/api";
import { Button, TextField } from "@mui/material";

export default function CalendarEvents({ accessToken }) {
  const [summary, setSummary] = useState("");
  const [date, setDate] = useState("");

  const handleCreateEvent = async () => {
    if (!summary || !date) return alert("Fill all fields");
    await createCalendarEvent(accessToken, summary, date);
    alert("Event created in Google Calendar!");
  };

  return (
    <div style={{ marginTop: "20px" }}>
      <TextField
        label="Event Summary"
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        fullWidth
        style={{ marginBottom: "10px" }}
      />
      <TextField
        label="Event DateTime"
        type="datetime-local"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        fullWidth
        style={{ marginBottom: "10px" }}
      />
      <Button variant="contained" onClick={handleCreateEvent}>Create Calendar Event</Button>
    </div>
  );
}
