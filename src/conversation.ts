
import OpenAI from "openai";

export class ConversationState {

  // 保存完整对话历史
  public messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];

  constructor() {
    this.messages = [
      {
        role: "system",
        content: "你是一个 Wanchain 区块链助手，可以帮助用户查询区块链信息。"
      }
    ];
  }

  // 添加用户消息
  addUserMessage(content: string) {
    this.messages.push({
      role: "user",
      content
    });
  }

  // 清空历史，重新初始化
  reset() {
    this.messages = [
      {
        role: "system",
        content: "你是一个 Wanchain 区块链助手，可以帮助用户查询区块链信息。"
      }
    ];
  }

  // 查看历史
  getHistory() {
    return this.messages;
  }
}

