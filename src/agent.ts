
import OpenAI from "openai";
import { randomUUID } from "node:crypto";
import {
  toolDefinitions,
  executeTool
} from "./tools.js";
import { ConversationState } from "./conversation.js";

const client = new OpenAI({
  apiKey: process.env.LLM_API_KEY,
  baseURL: process.env.LLM_BASE_URL,
    defaultHeaders: {
    "x-opencode-session": randomUUID(),
    "user-agent": "wanchain-balance-agent/1.0"
  }
});

// Agent 最大循环次数，防止无限调用工具
const MAX_ITERATIONS = 10;

export async function runAgent(
  userInput: string,
  conversation: ConversationState
): Promise<string> {

  // 将用户消息添加到当前对话
  conversation.addUserMessage(userInput);

  // 使用当前对话历史
  const messages = conversation.messages;

  // ② Agent Loop
  for (let i = 0; i < MAX_ITERATIONS; i++) {

    console.log(`\n[Agent] Iteration ${i + 1}`);

    // ③ 请求 LLM
    const response = await client.chat.completions.create({
      model: process.env.LLM_MODEL!,
      messages,
      tools: toolDefinitions,
      tool_choice: "auto"
    });

    const assistantMessage = response.choices[0]?.message;

    if (!assistantMessage) {
      throw new Error("LLM returned empty response");
    }

    // ④ 将 LLM 的回复加入对话历史
    messages.push(assistantMessage);

    // ⑤ 如果没有工具调用，说明 LLM 已经生成最终答案
    if (!assistantMessage.tool_calls?.length) {
      return assistantMessage.content ?? "";
    }

    // ⑥ 执行 LLM 请求的工具
    for (const toolCall of assistantMessage.tool_calls) {

      if (toolCall.type !== "function") {
        continue;
      }

      const { name, arguments: args } = toolCall.function;

      console.log(`[Agent] Calling tool: ${name}`);
      console.log(`[Agent] Arguments: ${args}`);

      try {
        const result = await executeTool(name, args);

        // ⑦ 将工具执行结果交还给 LLM
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: result
        });

      } catch (error) {

        const errorMessage =
          error instanceof Error ? error.message : String(error);

        console.error(`[Agent] Tool error: ${errorMessage}`);

        // 工具失败也要把错误信息交还给 LLM
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify({
            error: errorMessage
          })
        });
      }
    }
  }

  throw new Error("Agent exceeded maximum iterations");
}

