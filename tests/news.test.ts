import { expect, test } from "vitest";
import { recentCount, splitNews } from "../src/data/news";

test("the news archive stays chronological and keeps entries published in the same month", () => {
  const updates = Array.from({ length: 60 }, (_, i) => ({
    date: `${2000 + Math.floor(i / 12)}-${String(1 + i % 12).padStart(2, "0")}`,
    text: String(i),
  }));
  const extra = { date: "2002-07", text: "Second update" };
  const { recentNews, earlierNews, newsByYear } = splitNews([...updates, extra]);
  expect(recentNews).toHaveLength(recentCount);
  expect(recentNews[0]).toEqual(updates.at(-1));
  expect([...newsByYear.keys()]).toEqual(["2004", "2003", "2002", "2001", "2000"]);
  expect(newsByYear.get("2002")?.filter(item => item.date === extra.date)).toEqual([updates[30], extra]);
  expect([...newsByYear.values()].flat()).toEqual(earlierNews);
  expect(new Set([...recentNews, ...earlierNews])).toEqual(new Set([...updates, extra]));
  expect(splitNews(updates.slice(0, recentCount)).earlierNews).toEqual([]);
});
