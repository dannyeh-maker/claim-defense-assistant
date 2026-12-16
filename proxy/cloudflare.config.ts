import * as entrypoint from "./src/index.js" with { type: "cf-worker" };

export default {
  worker: {
    name: "claim-vision-proxy",
    compatibilityDate: "2026-12-08",
    entrypoint,
  },
};
