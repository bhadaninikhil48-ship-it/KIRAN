import dotenv from "dotenv";
dotenv.config();

const BASE_URL = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070";

async function testFetch() {
  const url = `${BASE_URL}?api-key=${process.env.MY_KEY}&format=json&limit=10&filters%5Bmarket%5D=Thattanchavady%20APMC`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.records) {
    for (const r of data.records) {
      console.log(r);
    }
  }
  process.exit(0);
}

testFetch();
