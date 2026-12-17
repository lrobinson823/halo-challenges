// Every setting the server reads from .env, in one place. Other files import
// `config` instead of reading process.env directly.
export const RequiredEnvVars = [
  "DATABASE_URL",
  "AZURE_CLIENT_ID",
  "AZURE_CLIENT_SECRET",
  "AZURE_REDIRECT_URI",
  "CLIENT_URL",
] as const;

export type RequiredEnvVar = (typeof RequiredEnvVars)[number];

export const config = {
  server: {
    port: parseInt(process.env.PORT ?? "3000", 10),
    isProduction: process.env.NODE_ENV === "production",
  },
  // Where the React app runs. After sign-in we send the browser back here.
  client: {
    url: process.env.CLIENT_URL ?? "http://localhost:5173",
  },
  azure: {
    clientId: process.env.AZURE_CLIENT_ID ?? "",
    clientSecret: process.env.AZURE_CLIENT_SECRET ?? "",
    redirectUri: process.env.AZURE_REDIRECT_URI ?? "",
  },
  // Admins are listed by xuid (comma-separated). Xuids, not gamertags, so
  // renaming a gamertag can't grant access.
  adminXuids: (process.env.ADMIN_XUIDS ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean),
};

// Called once at startup: fail fast with a clear message if .env is incomplete.
export function validateConfig() {
  const missing = RequiredEnvVars.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(", ")} (see server/.env.example)`);
  }
}
