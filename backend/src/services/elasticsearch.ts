import { Client } from "@elastic/elasticsearch";
import { prisma } from "../config/prisma";
import { env } from "../config/env";

const INDEX = "stitchgrid_catalog_v1";
const endpoint = env.ELASTICSEARCH_URL;
const apiKey = env.ELASTICSEARCH_API_KEY;
const client = endpoint
  ? new Client({ node: endpoint, ...(apiKey ? { auth: { apiKey } } : {}) })
  : null;

let indexReady: Promise<void> | null = null;

type CatalogDocument = {
  id: string;
  name: string;
  description: string;
  itemType: string;
  businessCategory: string;
  material: string;
  fabricText: string;
  trimText: string;
  productText: string;
  gender: string;
  city: string;
  country: string;
  supplierType: string;
  moq: number | null;
  unitPrice: number | null;
  maxUnitPrice: number | null;
  isActive: boolean;
  moderationStatus: string;
  supplierVerified: boolean;
  updatedAt: string;
};

function flatten(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(flatten).join(" ");
  if (typeof value === "object") return Object.values(value as Record<string, unknown>).map(flatten).join(" ");
  return "";
}

function toDocument(item: any): CatalogDocument {
  const org = item.supplierProfile?.organization;
  return {
    id: item.id,
    name: item.name || "",
    description: item.description || "",
    itemType: item.itemType || "",
    businessCategory: item.businessCategory || "",
    material: item.material || "",
    fabricText: flatten(item.fabricDetails),
    trimText: flatten(item.trimDetails),
    productText: flatten(item.productDetails),
    gender: item.gender || "",
    city: org?.city || "",
    country: org?.country || "",
    supplierType: org?.businessType || "",
    moq: item.moq == null ? null : Number(item.moq),
    unitPrice: item.unitPrice == null ? null : Number(item.unitPrice),
    maxUnitPrice: item.maxUnitPrice == null ? null : Number(item.maxUnitPrice),
    isActive: Boolean(item.isActive),
    moderationStatus: item.moderationStatus || "PENDING",
    supplierVerified: org?.verificationStatus === "APPROVED",
    updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : new Date().toISOString(),
  };
}

async function ensureIndex() {
  if (!client) return;
  if (!indexReady) {
    indexReady = (async () => {
      const exists = await client.indices.exists({ index: INDEX });
      if (!exists) {
        await client.indices.create({
          index: INDEX,
          mappings: {
            properties: {
              id: { type: "keyword" },
              name: { type: "search_as_you_type", max_shingle_size: 3 },
              description: { type: "text" },
              itemType: { type: "search_as_you_type", max_shingle_size: 3 },
              businessCategory: { type: "keyword" },
              material: { type: "search_as_you_type", max_shingle_size: 3 },
              fabricText: { type: "text" },
              trimText: { type: "text" },
              productText: { type: "text" },
              gender: { type: "keyword" },
              city: { type: "keyword" },
              country: { type: "keyword" },
              supplierType: { type: "keyword" },
              moq: { type: "integer" },
              unitPrice: { type: "float" },
              maxUnitPrice: { type: "float" },
              isActive: { type: "boolean" },
              moderationStatus: { type: "keyword" },
              supplierVerified: { type: "boolean" },
              updatedAt: { type: "date" },
            },
          },
        });
      }
    })().catch(error => {
      indexReady = null;
      throw error;
    });
  }
  await indexReady;
}

export function isElasticsearchConfigured() {
  return Boolean(client);
}

export async function closeElasticsearch() {
  if (client) await client.close();
}

async function withRetry<T>(operation: () => Promise<T>, label: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 400 * (2 ** attempt)));
    }
  }
  console.error(`[ELASTICSEARCH] ${label} failed after retries`, lastError);
  throw lastError;
}

export async function indexCatalogItem(itemId: string) {
  if (!client) return;
  await withRetry(async () => {
    const item = await prisma.catalogItem.findUnique({
      where: { id: itemId },
      include: { supplierProfile: { include: { organization: { select: { city: true, country: true, businessType: true, verificationStatus: true } } } } },
    });
    if (!item) {
      await client!.delete({ index: INDEX, id: itemId, refresh: "wait_for" }).catch(() => undefined);
      return;
    }
    await ensureIndex();
    await client!.index({ index: INDEX, id: item.id, document: toDocument(item), refresh: "wait_for" });
  }, `index ${itemId}`);
}

export function queueCatalogItemIndex(itemId: string) {
  void indexCatalogItem(itemId).catch(() => undefined);
}

export async function removeCatalogItemFromIndex(itemId: string) {
  if (!client) return;
  await withRetry(async () => {
    await ensureIndex();
    await client!.delete({ index: INDEX, id: itemId, refresh: "wait_for" }).catch((error: any) => {
      if (error?.meta?.statusCode !== 404) throw error;
    });
  }, `delete ${itemId}`);
}

export async function searchCatalogIds(input: {
  q: string;
  businessCategory?: string;
  category?: string;
  city?: string;
  minMoq?: number;
  maxMoq?: number;
  minPrice?: number;
  maxPrice?: number;
  page: number;
  limit: number;
}): Promise<{ ids: string[]; total: number } | null> {
  if (!client || !input.q.trim()) return null;
  try {
    await ensureIndex();
    const filters: any[] = [
      { term: { isActive: true } },
      { term: { moderationStatus: "APPROVED" } },
      { term: { supplierVerified: true } },
    ];
    if (input.businessCategory) filters.push({ term: { businessCategory: input.businessCategory } });
    if (input.city) filters.push({ match: { city: input.city } });
    if (input.minMoq !== undefined || input.maxMoq !== undefined) {
      filters.push({ range: { moq: { ...(input.minMoq !== undefined ? { gte: input.minMoq } : {}), ...(input.maxMoq !== undefined ? { lte: input.maxMoq } : {}) } } });
    }
    const result = await client.search({
      index: INDEX,
      from: 0,
      size: 1000,
      track_total_hits: true,
      query: {
        bool: {
          filter: filters,
          must: [{
            multi_match: {
              query: input.q,
              type: "best_fields",
              fields: ["name^6", "name._2gram^4", "name._3gram^3", "itemType^5", "itemType._2gram^3", "itemType._3gram^2", "material^4", "businessCategory^3", "fabricText^3", "trimText^3", "productText^2", "description"],
              operator: "or",
              fuzziness: "AUTO",
              prefix_length: 1,
              max_expansions: 50,
            },
          }],
          should: input.category ? [{ match: { itemType: { query: input.category, boost: 2 } } }] : [],
        },
      },
      sort: [{ _score: { order: "desc" } }, { updatedAt: { order: "desc" } }],
    });
    const hits = result.hits.hits || [];
    const totalValue: any = result.hits.total;
    return {
      ids: hits.map(hit => String(hit._id)),
      total: typeof totalValue === "number" ? totalValue : Number(totalValue?.value || 0),
    };
  } catch (error) {
    console.error("[ELASTICSEARCH] Search unavailable; falling back to database search", error);
    return null;
  }
}

export async function suggestCatalogTerms(q: string, limit = 8): Promise<string[]> {
  if (!client || q.trim().length < 2) return [];
  try {
    await ensureIndex();
    const result = await client.search({
      index: INDEX,
      size: limit,
      _source: ["name", "itemType", "material"],
      query: {
        bool: {
          filter: [{ term: { isActive: true } }, { term: { moderationStatus: "APPROVED" } }, { term: { supplierVerified: true } }],
          should: [
            { multi_match: { query: q, type: "bool_prefix", fields: ["name", "name._2gram", "name._3gram", "itemType", "itemType._2gram", "itemType._3gram"], boost: 3 } },
            { multi_match: { query: q, fields: ["name^4", "itemType^3", "material^2"], fuzziness: "AUTO", prefix_length: 1 } },
          ],
          minimum_should_match: 1,
        },
      },
    });
    const suggestions = new Set<string>();
    for (const hit of result.hits.hits) {
      const source: any = hit._source || {};
      for (const value of [source.name, source.itemType, source.material]) {
        if (typeof value === "string" && value.trim()) suggestions.add(value.trim());
      }
    }
    return [...suggestions].slice(0, limit);
  } catch (error) {
    console.error("[ELASTICSEARCH] Suggestions unavailable", error);
    return [];
  }
}
