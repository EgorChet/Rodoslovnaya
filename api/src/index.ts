import { createApp } from "./app.js";

const PORT = Number(process.env.PORT || 3000);

if (!process.env.ADMIN_PASSWORD?.trim() || !process.env.VIEWER_PASSWORD?.trim()) {
  console.warn("ADMIN_PASSWORD and VIEWER_PASSWORD are not both set: the missing role cannot sign in.");
}

createApp().listen(PORT, () => {
  console.log(`Rodoslovnaya API listening on http://127.0.0.1:${PORT}`);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection (kept running):", reason);
});
