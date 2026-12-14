import axios from "axios";

// HTTP client for our own API. Same origin as the client (Vite proxies /api),
// so the session cookie is sent automatically.
// Rejects for non-2xx statuses unless a request sets validateStatus.
export const api = axios.create({ baseURL: "/api" });
