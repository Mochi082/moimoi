// 「配信アーカイブ」タブ用の一覧（data/movies.json）を作るプログラム
// GitHubの自動処理（.github/workflows/update-movies.yml）が1時間ごとに動かす。
// YouTubeの自動の配信一覧には「予約中・配信中の枠」も入ってしまうので、
// ここで終わった配信だけに絞る。（「新着」タブは予約枠も出してよいので対象外）
//
// APIキーは環境変数 YOUTUBE_API_KEY から読む（GitHubの金庫 Secrets に入れてある）。
// キーはファイルにもログにも書かないこと。

import { writeFile, mkdir } from "node:fs/promises";

const KEY = process.env.YOUTUBE_API_KEY;
if (!KEY) throw new Error("YOUTUBE_API_KEY がありません（GitHubのSecretsに入れてください）");

const ARCHIVE_LIST = "UULVyjsRdrsaSnS6VuK6inPHkw"; // もいもいのチャンネルのライブ配信の一覧
const MAX = 25; // サイトに並べる本数

async function api(path, params) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", KEY);
  const res = await fetch(url);
  // 失敗したときはURLを出さない（キーが入っているため）
  if (!res.ok) throw new Error(`YouTube ${path} が失敗: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

const items = await api("playlistItems", { part: "contentDetails", playlistId: ARCHIVE_LIST, maxResults: 50 });
const ids = items.items.map((i) => i.contentDetails.videoId);

const videos = ids.length
  ? await api("videos", { part: "snippet,status,liveStreamingDetails", id: ids.join(","), maxResults: 50 })
  : { items: [] };
const byId = new Map(videos.items.map((v) => [v.id, v]));

const archive = ids
  .filter((id) => {
    const v = byId.get(id);
    if (!v) return false; // 消された・非公開の動画
    if (v.status.privacyStatus !== "public" || !v.status.embeddable) return false;
    if (v.snippet.liveBroadcastContent !== "none") return false; // 予約中（upcoming）・配信中（live）を除く
    return Boolean(v.liveStreamingDetails?.actualEndTime); // 配信が終わったものだけ
  })
  .slice(0, MAX);

// 空になったときは、前の一覧を残すため書きかえない
if (archive.length === 0) throw new Error("配信アーカイブが0本になったので更新をやめます");

await mkdir(new URL("../data/", import.meta.url), { recursive: true });
await writeFile(new URL("../data/movies.json", import.meta.url), JSON.stringify({ archive }, null, 2) + "\n");
console.log(`配信アーカイブ ${archive.length}本`);
