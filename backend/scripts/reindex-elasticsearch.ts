import { prisma } from "../src/config/prisma";
import { closeElasticsearch, indexCatalogItem, isElasticsearchConfigured } from "../src/services/elasticsearch";

async function main() {
  if (!isElasticsearchConfigured()) {
    throw new Error("Set ELASTICSEARCH_URL and ELASTICSEARCH_API_KEY before running the reindex command.");
  }
  let cursor: string | undefined;
  let indexed = 0;
  while (true) {
    const rows = await prisma.catalogItem.findMany({
      take: 100,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      select: { id: true },
    });
    if (!rows.length) break;
    for (const row of rows) {
      await indexCatalogItem(row.id);
      indexed += 1;
    }
    cursor = rows[rows.length - 1].id;
    console.info(`[ELASTICSEARCH] Reindexed ${indexed} catalog items`);
  }
  console.info(`[ELASTICSEARCH] Reindex complete: ${indexed} catalog items`);
}

main()
  .catch(error => {
    console.error("[ELASTICSEARCH] Reindex failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([prisma.$disconnect(), closeElasticsearch()]);
  });
