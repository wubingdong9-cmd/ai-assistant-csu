import { type MessageList } from "@/types";
import { createParser, ParsedEvent, ReconnectInterval } from "eventsource-parser";
import { MAX_TOKEN, TEAMPERATURE } from "@/utils/constant";
import { Pinecone } from "@pinecone-database/pinecone";
import type { NextApiRequest, NextApiResponse } from 'next';
import { googleSearch } from "../../../lib/googleSearch"; // 確保路徑指向你的 lib 資料夾

// 1. 初始化 Pinecone
const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY as string,
});
const index = pc.index(process.env.PINECONE_INDEX as string);


const getEmbedding = async (text: string) => {
  const resp = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "text-embedding-3-small",
      input: text,
    }),
  });
  const data = await resp.json();
  return data.data[0].embedding;
};

// 3. 主要 API Handler
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { prompt, history = [], options = {} } = req.body;
  const { max_tokens, temperature } = options;

  let pineconeContext = "";
  let googleSearchContext = "";

  // --- 步驟 A: Pinecone 內部資料檢索 ---
  try {
    const queryEmbedding = await getEmbedding(prompt);
    const queryResponse = await index.query({
      topK: 3,
      vector: queryEmbedding,
      includeMetadata: true,
    });

    const contexts = queryResponse.matches
      .map((match) => match.metadata?.text)
      .filter(Boolean);

    if (contexts.length > 0) {
      pineconeContext = contexts.join("\n\n---\n\n");
    }
  } catch (error) {
    console.error("Pinecone 檢索失敗:", error);
  }

  // --- 步驟 B: Google Search 即時資料檢索 ---
  try {
    const searchResults = await googleSearch(prompt);
    if (searchResults && searchResults.length > 0) {
      // 💡 這裡已經修正變數名稱為 googleSearchContext
      googleSearchContext = searchResults
        .map((r: any) => `來源：${r.title}\n摘要：${r.snippet}\n連結：${r.link}`)
        .join("\n\n");
    }
  } catch (error) {
    console.error("Google 搜尋失敗:", error);
  }

  // --- 步驟 C: 組合最終的 System Prompt ---
  const baseSystemPrompt = options.prompt || "你是一個專業、樂於助人的正修科技大學 AI 助手。";
  let finalSystemPrompt = baseSystemPrompt;
  
  // 整合所有參考資料
  if (pineconeContext || googleSearchContext) {
    finalSystemPrompt += `\n\n請根據以下資料回答問題。優先參考「內部校園資料」，若無則參考「網路搜尋結果」。`;
    
    if (pineconeContext) {
      finalSystemPrompt += `\n\n【內部校園資料】：\n${pineconeContext}`;
    }
    
    if (googleSearchContext) {
      finalSystemPrompt += `\n\n【網路搜尋結果】：\n${googleSearchContext}`;
    }

    finalSystemPrompt += `\n\n如果以上資料皆無法回答，請回答「根據目前的資料庫與網路搜尋，我無法回答這個問題」。`;
  }

  // --- 步驟 D: 準備傳給 OpenAI 的內容 ---
  const payload = {
    model: "gpt-3.5-turbo",
    messages: [
      { role: "system", content: finalSystemPrompt },
      ...history,
      { role: "user", content: prompt },
    ],
    stream: true,
    temperature: +temperature || TEAMPERATURE,
    max_tokens: +max_tokens || MAX_TOKEN,
  };

  // --- 步驟 E: 處理串流回應 ---
  const stream = await requestStream(payload);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const reader = stream.getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value); // 將串流區塊寫入回應
    }
  } catch (err) {
    console.error("串流傳輸錯誤:", err);
  } finally {
    res.end(); // 結束回應
    reader.releaseLock();
  }
}

// --- 輔助函式：發送請求並建立 ReadableStream ---
const requestStream = async (payload: any) => {
  const endpoint = process.env.END_POINT || "https://api.openai.com";
  const resp = await fetch(`${endpoint}/v1/chat/completions`, {
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    method: "POST",
    body: JSON.stringify(payload),
  });
  
  return createStream(resp, 0);
};

const createStream = (response: Response, counter: number) => {
  const decoder = new TextDecoder("utf-8");
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      const onParse = (event: ParsedEvent | ReconnectInterval) => {
        if (event.type === "event") {
          const data = event.data;
          if (data === "[DONE]") {
            controller.close();
            return;
          }
          try {
            const json = JSON.parse(data);
            const text = json.choices[0]?.delta?.content || "";
            const q = encoder.encode(text);
            controller.enqueue(q);
          } catch (error) {}
        }
      };
      const parser = createParser(onParse);
      for await (const chunk of response.body as any) {
        parser.feed(decoder.decode(chunk));
      }
    },
  });
};