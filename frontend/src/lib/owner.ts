export const ownerToken = () => { try { return localStorage.getItem("tide-owner") || ""; } catch { return ""; } };
