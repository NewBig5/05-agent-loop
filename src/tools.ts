
import type { ChatCompletionTool } from "openai/resources/chat/completions";

export class ToolError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message);
    this.name = "ToolError";
  }
}
function createRequestSignal(
  externalSignal?: AbortSignal
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(15000);

  if (!externalSignal) {
    return timeoutSignal;
  }

  return AbortSignal.any([
    externalSignal,
    timeoutSignal
  ]);
}
// ① 提供给 LLM 的工具描述
export const toolDefinitions: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "getBalance",
      description: "查询 Wanchain 地址的原生 WAN 余额",
      parameters: {
        type: "object",
        properties: {
          address: {
            type: "string",
            description: "Wanchain 钱包地址，0x 开头的 40 位十六进制地址"
          }
        },
        required: ["address"],
        additionalProperties: false
      },
      strict: true
    }
  },
  {
  type: "function",
  function: {
    name: "getBlockNumber",
    description: "获取 Wanchain 当前区块高度",
    parameters: {
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false
    },
    strict: true
  }
},
{
  type: "function",
  function: {
    name: "getGasPrice",
    description: "获取 Wanchain 当前 Gas Price",
    parameters: {
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false
    },
    strict: true
  }
}
];

function validateAddress(address: unknown): string {
  if (typeof address !== "string") {
    throw new Error("Address must be a string");
  }

  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    throw new Error("Invalid Wanchain address");
  }

  return address;
}

// ② 实际执行工具的 JavaScript 函数
async function getBalance(address: string,signal?: AbortSignal) {
  const apiKey = process.env.WANSCAN_API_KEY;

  if (!apiKey) {
    throw new Error("Missing WANSCAN_API_KEY");
  }

  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    throw new Error("Invalid Wanchain address");
  }

  const url = `https://api.wanscan.org/api/v1/address/${address}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "x-api-key": apiKey
    },
    signal: createRequestSignal(signal)
  });

  if (!response.ok) {
    throw new Error(`Wanscan HTTP error: ${response.status}`);
  }

  const result = await response.json();

  if (result.statusCode !== 200 || !result.data) {
    throw new Error(result.message || "Wanscan API error");
  }

  return {
    address: result.data.addr,
    balance: result.data.balance,
    contract: result.data.contract
  };
}

// 获取当前区块高度
async function getBlockNumber(signal?: AbortSignal) {
  const response = await fetch("https://gwan-ssl.wandevs.org:56891", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "eth_blockNumber",
      params: [],
      id: 1
    }),
    signal: createRequestSignal(signal)
  });

  if (!response.ok) {
    throw new Error(`RPC HTTP error: ${response.status}`);
  }

  const result = await response.json();

  if (result.error) {
    throw new Error(result.error.message);
  }

  return {
    blockNumber: Number(BigInt(result.result))
  };
}

// 获取当前 Gas Price
async function getGasPrice(signal?: AbortSignal) {
  const response = await fetch("https://gwan-ssl.wandevs.org:56891", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "eth_gasPrice",
      params: [],
      id: 1
    }),
    signal: createRequestSignal(signal)
  });

  if (!response.ok) {
    throw new Error(`RPC HTTP error: ${response.status}`);
  }

  const result = await response.json();

  if (result.error) {
    throw new Error(result.error.message);
  }

  return {
    gasPrice: result.result,
    gasPriceGwei: Number(BigInt(result.result)) / 1e9
  };
}


// 工具执行函数注册表

const toolRegistry: Record<
  string,
  (args: any, signal?: AbortSignal) => Promise<unknown>
> = {
  getBalance: async (args, signal) => {
    if (
      typeof args !== "object" ||
      args === null ||
      Array.isArray(args)
    ) {
      throw new Error("Arguments must be an object");
    }
  
    const address = validateAddress(args.address);
  
    if (Object.keys(args).length !== 1) {
      throw new Error("Unexpected arguments");
    }

    return await getBalance(args.address, signal);
  },

  getBlockNumber: async (_, signal) => {
    return await getBlockNumber(signal);
  },

  getGasPrice: async (_, signal) => {
    return await getGasPrice(signal);
  }
};

// ③ 工具执行入口
// 统一工具执行入口
export async function executeTool(
  name: string,
  argumentsJson: string,
  signal?: AbortSignal
): Promise<string> {

  const tool = toolRegistry[name];

  if (!tool) {
    throw new ToolError(
      `Tool "${name}" is not registered`,
      "UNKNOWN_TOOL"
    );
  }

  let args: unknown;

  try {
    args = JSON.parse(argumentsJson);
  } catch {
    throw new ToolError(
      "Invalid tool arguments JSON",
      "INVALID_ARGUMENTS_JSON"
    );
  }

  const result = await tool(args, signal);

  return JSON.stringify(result);
}
