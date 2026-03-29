import { Pinecone } from "@pinecone-database/pinecone";
import "dotenv/config";

const apiKey = process.env.PINECONE_API_KEY?.trim();
const indexName = process.env.PINECONE_INDEX?.trim();
const openAiKey = process.env.OPENAI_API_KEY?.trim();

if (!apiKey || !indexName || !openAiKey) {
  console.error("❌ 錯誤：請確認 .env 檔案中的金鑰都有填寫！");
  process.exit(1);
}

const pc = new Pinecone({ apiKey });
const index = pc.index(indexName);

const csuData = [
  {
    id: "csu-info-01",
    text: "正修科技大學位於高雄市鳥松區澄清路840號，是一所歷史悠久且重視實務應用的科技大學。",
  },
  {
    id: "csu-info-02",
    text: "正修科技大學資訊管理系的核心目標是培育具備資訊技術與管理思維的雙專長人才，課程涵蓋程式設計、網站開發、AI 應用與資料庫管理。",
  },
  {
    id: "csu-info-03",
    text: "資管系大四學生的畢業專題通常會結合業界實際需求，例如串接 OpenAI API 開發智能客服機器人，或是使用 Next.js 架設現代化的全端網站來解決企業痛點。",
  },
  {
    id: "csu-info-04",
    text: "學校周邊生活機能豐富，鄰近澄清湖風景區。學生常在課餘時間參與各類社團，也有不少學生會在學校的圖書館或自學空間準備專題與討論。",
  }
];

const getEmbedding = async (text) => {
  const resp = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openAiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "text-embedding-3-small",
      input: text,
    }),
  });

  if (!resp.ok) {
    throw new Error(`OpenAI API 錯誤: ${await resp.text()}`);
  }

  const data = await resp.json();
  return data.data[0].embedding;
};

async function main() {
  console.log("開始將正修科大資料轉換為向量...");
  const vectors = [];

  for (const item of csuData) {
    try {
      const embedding = await getEmbedding(item.text);
      vectors.push({
        id: item.id,
        values: embedding,
        metadata: { text: item.text },
      });
      console.log(`✅ ${item.id} 轉換成功！`);
    } catch (error) {
      console.error(`❌ ${item.id} 發生錯誤:`, error.message);
    }
  }

  if (vectors.length > 0) {
    try {
      console.log(`準備將 ${vectors.length} 筆真實資料上傳至 Pinecone...`);
      // 💡 關鍵修復：使用最新的 SDK 語法 { records: vectors }
      await index.upsert({ records: vectors });
      console.log("🎉 恭喜！正修科大資料已成功注入 AI 大腦！");
    } catch (error) {
      console.error("❌ 真實資料上傳失敗:", error);
    }
  }
}

main().catch(console.error);