import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
const port = "5188";
const child = spawn(
  process.execPath,
  ["--import", "tsx", "src/server/local.ts", "--static"],
  {
    stdio: "inherit",
    env: { ...process.env, HOST: "127.0.0.1", PORT: port, STRESS: "1" },
  },
);
process.env.BASE = "http://127.0.0.1:" + port;
process.on("exit", () => {
  child.kill();
});
try {
  for (let j = 0; j < 60; j++) {
    if (child.exitCode !== null) throw Error("Test server failed to start");
    try {
      await fetch(process.env.BASE);
      break;
    } catch {
      await wait(100);
    }
  }
  await import("./stress");
} finally {
  child.kill();
}
