const path = require("path");
const fs = require("fs");

// 1. 環境變數讀取
const envPath = path.resolve(__dirname, ".env");
require("dotenv").config({ path: envPath });

const PINECONE_KEY = process.env.PINECONE_API_KEY?.trim();
const PINECONE_INDEX = process.env.PINECONE_INDEX?.trim();
const OPENAI_KEY = process.env.OPENAI_API_KEY?.trim();

// 💡 這是你上次成功的 Host 網址，請確保這裡正確
const PINECONE_HOST = `https://my-rag-db-rdjm3yc.svc.aped-4627-b74a.pinecone.io`; 

// 2. 超詳細正修校園資訊資料庫
const CSU_OFFICE_DATA = [
  // === 工學院 ===
  { title: "機械工程系辦公室", content: "位於機械工程館 (13棟) 2樓。代號 13-0202。" },
  { title: "電機工程系辦公室", content: "位於電機工程館 (16棟) 2樓。代號 16-0202。" },
  { title: "電子工程系辦公室", content: "位於電子工程館 (06棟) 2樓。代號 06-0202。" },
  { title: "資訊工程系辦公室", content: "位於資訊工程館 (05棟) 2樓。代號 05-0202。" },
  { title: "土木與空間資訊系辦", content: "位於土木工程館 (07棟) 2樓。代號 07-0202。" },
  { title: "建築與室內設計系辦", content: "位於圖書科技大樓 (15棟) 9樓。代號 15-0902。" },
  { title: "工業工程與管理系辦", content: "位於工業工程館 (10棟) 2樓。代號 10-0202。" },

  // === 管理學院 ===
  { title: "資訊管理系辦公室", content: "位於圖書科技大樓 (15棟) 8樓。代號 15-0802-1。" },
  { title: "企業管理系辦公室", content: "位於管理學院大樓 (18棟) 3樓。代號 18-0301。" },
  { title: "國際企業系辦公室", content: "位於管理學院大樓 (18棟) 3樓。代號 18-0302。" },
  { title: "金融管理系辦公室", content: "位於人文大樓 (11棟) 7樓。代號 11-0702。" },

  // === 生活創意學院 ===
  { title: "應用外語系辦公室", content: "位於人文大樓 (11棟) 6樓。代號 11-0602。" },
  { title: "觀光遊憩系辦公室", content: "位於人文大樓 (11棟) 1樓。代號 11-0104。" },
  { title: "餐飲管理系辦公室", content: "位於南校區教學大樓 (17棟) 2樓。代號 17-0202。" },
  { title: "數位多媒體設計系辦", content: "位於幼兒保育館 (22棟) 4樓。代號 22-0402。" },
  { title: "視覺傳達設計系辦", content: "位於幼兒保育館 (22棟) 3樓。代號 22-0302。" },
  { title: "幼兒保育系辦公室", content: "位於幼兒保育館 (22棟) 1樓。代號 22-0102。" },
  { title: "化妝品與時尚彩妝系辦", content: "位於人文大樓 (11棟) 5樓。代號 11-0502。" },
  { title: "休閒與運動管理系辦", content: "位於體育館 (04棟) 1樓。代號 04-0102。" },
  { title: "電競科技系辦公室", content: "位於生活創意大樓 (27棟) 6樓。代號 27-0602。" },
  
  // === 護理與長照學院 ===
  { title: "護理系與長照系辦", content: "位於人文大樓 (11棟) 1樓。靠近後門區域。" }
];

async function run() {
  console.log("🚀 正在將正修全校詳細資訊搬運至 Pinecone...");

  for (const item of ALL_CSU_DATA) {
    try {
      console.log(`➡️ 正在處理：${item.title}`);

      // A. OpenAI 轉向量
      const embedResp = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${OPENAI_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model: "text-embedding-3-small", input: item.content }),
      });
      const embedJson = await embedResp.json();
      if (!embedJson.data) throw new Error("OpenAI 回傳異常");
      const vector = embedJson.data[0].embedding;

      // B. 暴力上傳 (不使用 SDK)
      const upsertResp = await fetch(`${PINECONE_HOST}/vectors/upsert`, {
        method: "POST",
        headers: {
          "Api-Key": PINECONE_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          vectors: [{
            id: `csu-detail-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            values: vector,
            metadata: { text: item.content, title: item.title }
          }]
        }),
      });

      if (upsertResp.ok) {
        console.log(`✅ ${item.title} 同步成功！`);
      } else {
        console.error(`❌ Pinecone 拒絕：`, await upsertResp.text());
      }

    } catch (err) {
      console.error(`❌ 處理時出錯:`, err.message);
    }
  }
  console.log("\n✨ 賀！正修全校行政、系辦、場館資訊已全部入庫完成。");
}

run();