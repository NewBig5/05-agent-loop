
import OpenAI from "openai";
import { randomUUID } from "node:crypto";
import {
  toolDefinitions,ToolError,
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
  conversation: ConversationState,
  signal?: AbortSignal
): Promise<string> {

  // 将用户消息添加到当前对话
  conversation.addUserMessage(userInput);

  // 使用当前对话历史
  const messages = conversation.messages;

  // ② Agent Loop
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    if (signal?.aborted) {
      throw new Error("Agent execution cancelled");
    }
    console.log(`\n[Agent] Iteration ${i + 1}`);

    // ③ 请求 LLM
    const response = await client.chat.completions.create({
      model: process.env.LLM_MODEL!,
      messages,
      tools: toolDefinitions,
      tool_choice: "auto"
    },
    {
      signal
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
// ⑥ 并发执行 LLM 请求的工具，最大并发数为 3
const toolResults = await mapWithConcurrency(
  assistantMessage.tool_calls,
  3,
  async (toolCall) => {
    try {
      if (toolCall.type !== "function") {
        throw new Error(`Unsupported tool call type: ${toolCall.type}`);
      }

      const result = await executeTool(
        toolCall.function.name,
        toolCall.function.arguments, signal
      );

      return {
        role: "tool" as const,
        tool_call_id: toolCall.id,
        content: result
      };

    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }
      return {
        role: "tool" as const,
        tool_call_id: toolCall.id,
        content: JSON.stringify({
          error: {
            code: error instanceof ToolError
              ? error.code
              : "EXECUTION_FAILED",
            message: error instanceof Error
              ? error.message
              : String(error)
          }
        })
      };
    }
  }
);

    
    // 将所有工具结果加入对话历史
    messages.push(...toolResults);
  }

  throw new Error("Agent exceeded maximum iterations");
}
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);

  let nextIndex = 0;

  async function worker() {
    while (true) {
      const currentIndex = nextIndex++;

      if (currentIndex >= items.length) {
        return;
      }

      results[currentIndex] = await mapper(
        items[currentIndex],
        currentIndex
      );
    }
  }

  const workerCount = Math.min(limit, items.length);

  await Promise.all(
    Array.from(
      { length: workerCount },
      () => worker()
    )
  );

  return results;
}

export async function testConcurrency() {
  let active = 0;
  let maxActive = 0;

  const tasks = Array.from(
    { length: 10 },
    (_, i) => i + 1
  );

  const results = await mapWithConcurrency(
    tasks,
    3,
    async (task) => {
      active++;

      maxActive = Math.max(maxActive, active);

      console.log(`Start task ${task}, active=${active}`);

      // 模拟网络请求耗时
      await new Promise(resolve =>
        setTimeout(resolve, 1000)
      );

      console.log(`Finish task ${task}`);

      active--;

      return `Result ${task}`;
    }
  );

  console.log("Results:", results);
  console.log("Max concurrency:", maxActive);
}