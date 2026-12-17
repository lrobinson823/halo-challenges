// Tailwind class strings reused across the app, so buttons and inputs look
// the same everywhere.
export const buttonStyles = {
  primary: "rounded-md bg-green-600 px-3 py-1 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50",
  secondary:
    "rounded-md border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800",
  danger:
    "rounded-md border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950",
};

export const inputStyles = "rounded-md border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700";
