import { hydrateWorkspace } from "./storage";
void hydrateWorkspace()
  .catch(() => undefined)
  .finally(() => import("./main"));
