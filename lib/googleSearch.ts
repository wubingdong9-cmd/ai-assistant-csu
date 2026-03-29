// lib/googleSearch.ts

export async function googleSearch(query: string) {
  try {
    // 檢查有沒有 API Key
    if (!process.env.SERPER_API_KEY) {
      console.error("❌ 找不到 SERPER_API_KEY");
      return [];
    }

    const resp = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "X-API-KEY": process.env.SERPER_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ 
        q: query, 
        gl: "tw", 
        hl: "zh-tw" 
      }),
    });

    if (!resp.ok) {
      throw new Error(`搜尋 API 報錯: ${resp.status}`);
    }

    const data = await resp.json();
    
    // 只拿前 3 筆結果，這樣才不會超過 OpenAI 的讀取上限
    return data.organic?.slice(0, 3).map((item: any) => ({
      title: item.title,
      snippet: item.snippet, // 網頁的摘要
      link: item.link       // 網頁連結
    })) || [];
  } catch (error) {
    console.error("Google Search 執行出錯:", error);
    return [];
  }
}