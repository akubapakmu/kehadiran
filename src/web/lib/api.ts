import type { AppType } from "@worker/index";
import { hc } from "hono/client";

export const apiClient = hc<AppType>("/");
