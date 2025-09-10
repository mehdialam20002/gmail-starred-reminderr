import React, { useEffect, useState } from "react";
import axios from "axios";

function StarredEmails() {
  const [emails, setEmails] = useState([]);

  useEffect(() => {
    const fetchStarred = async () => {
      try {
        const res = await axios.get("http://localhost:5000/api/gmail/starred");
        setEmails(res.data);
      } catch (err) {
        console.error("Error fetching starred emails:", err);
      }
    };
    fetchStarred();
  }, []);

  return (
    <div style={{ marginTop: "20px" }}>
      <h2>📧 Your Starred Emails</h2>
      {emails.length === 0 ? (
        <p>No starred emails found.</p>
      ) : (
        <ul style={{ textAlign: "left", maxWidth: "600px", margin: "0 auto" }}>
          {emails.map((email) => (
            <li key={email.id} style={{ marginBottom: "10px" }}>
              {email.snippet}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default StarredEmails;
