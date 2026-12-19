import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { StartClient } from "@tanstack/react-start/client";
import { DYN_IMPORT_RECOVERY_KEY } from "./lib/dyn-import-recovery";

try {
  sessionStorage.removeItem(DYN_IMPORT_RECOVERY_KEY);
} catch {
  // Ignore private browsing / restricted storage errors
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
