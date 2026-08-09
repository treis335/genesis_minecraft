import { createApp } from "./app";
import { config } from "@genesis/shared";

const app = createApp();

app.listen(config.api.port, () => {
  console.log(`[genesis-api] listening on port ${config.api.port} (${config.nodeEnv})`);
});
