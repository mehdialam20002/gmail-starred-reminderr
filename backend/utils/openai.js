const axios = require("axios");
require("dotenv").config();

const OPENAI_KEY = process.env.OPENAI_KEY;

async function summarize(text) {
  try {
    const response = await axios.post(
      "https://api.openai.com/v1/chat/completions",
      {
        model: "gpt-3.5-turbo",
        messages: [{ role: "user", content: `Summarize this: ${text}` }],
        max_tokens: 50
      },
      {
        headers: {
          "Authorization": `Bearer ${OPENAI_KEY}`,
          "Content-Type": "application/json"
        }
      }
    );
    return response.data.choices[0].message.content;
  } catch (err) {
    console.error(err);
    return text;
  }
}

module.exports = { summarize };
