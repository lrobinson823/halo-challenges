import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./App";
import "./index.css";

// QueryClient holds the cache for all data fetched from the server with
// TanStack Query. One instance, shared by the whole app.
const queryClient = new QueryClient({
  defaultOptions: {
    // Don't retry "not signed in" / "not found": retrying won't change them.
    queries: { retry: (count, error) => count < 2 && !isClientError(error) },
  },
});

function isClientError(error: unknown) {
  const status = (error as { response?: { status?: number } }).response?.status;
  return status !== undefined && status >= 400 && status < 500;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Makes the query cache available to every component */}
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
