
import "dotenv/config";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { runAgent } from "./agent.js";

// 创建命令行交互接口
const rl = readline.createInterface({
  input: stdin,
  output: stdout
});

async function main() {
  console.log("================================");
  console.log(" Wanchain Balance Agent");
  console.log(" 输入 exit 退出");
  console.log("================================");

  try {
    while (true) {
      const input = await rl.question("\nYou: ");

      if (input.trim().toLowerCase() === "exit") {
        break;
      }

      if (!input.trim()) {
        continue;
      }

      try {
        console.log("\nAgent:");

        const answer = await runAgent(input);

        console.log(answer);

      } catch (error) {
        console.error(
          "Agent Error:",
          error instanceof Error ? error.message : error
        );
      }
    }
  } finally {
    rl.close();
  }
}

main().catch(console.error);

