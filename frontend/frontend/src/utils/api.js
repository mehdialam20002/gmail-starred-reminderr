import axios from "axios";

const BACKEND = "http://localhost:5000";

export const getAuthUrl = async () => {
  const res = await axios.get(`${BACKEND}/auth/url`);
  return res.data.url;
};

export const exchangeCode = async (code) => {
  const res = await axios.post(`${BACKEND}/auth/token`, { code });
  return res.data;
};

export const fetchStarredEmails = async (access_token) => {
  const res = await axios.post(`${BACKEND}/gmail/starred`, { access_token });
  return res.data;
};

export const createCalendarEvent = async (access_token, summary, date) => {
  const res = await axios.post(`${BACKEND}/calendar/create`, { access_token, summary, date });
  return res.data;
};
