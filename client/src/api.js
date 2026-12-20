import axios from "axios";

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:4000/api" });

export function getErrorMessage(error) {
  return error.response?.data?.error || error.message || "Unable to complete the request.";
}

export default api;
