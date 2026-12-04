
import "dotenv/config";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { ConversationState } from "./conversation.js";

import { runAgent } from "./agent.js";
import { executeTool } from "./tools.js";

// 创建命令行交互接口
const rl = readline.createInterface({
  input: stdin,
  output: stdout
});

async function main() {

console.log(await executeTool("getBlockNumber", "{}"));
console.log(await executeTool("getGasPrice", "{}"));


    const conversation = new ConversationState();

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
// 重置对话
if (input.trim() === "/reset") {
  conversation.reset();
  console.log("\nSystem: 对话历史已清空。");
  continue;
}

// 查看对话历史
if (input.trim() === "/history") {
  console.log("\n========== Conversation History ==========");
  console.log(JSON.stringify(conversation.getHistory(), null, 2));
  console.log("==========================================");
  continue;
}
      try {
        console.log("\nAgent:");

        const answer = await runAgent(input, conversation);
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

