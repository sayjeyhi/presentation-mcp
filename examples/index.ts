// mcp-ecommerce.ts
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

/** ───────────────────────── In-memory demo data ───────────────────────── */
type Product = {
  id: string;
  sku: string;
  title: string;
  description?: string;
  priceCents: number;
  currency: "EUR" | "USD";
  inventory: number;
  active: boolean;
  category?: string;
};

type Order = {
  id: string;
  createdAt: string; // ISO
  status: "created" | "paid" | "shipped" | "cancelled";
  items: Array<{ productId: string; qty: number; unitPriceCents: number }>;
  totalCents: number;
  currency: Product["currency"];
  customerEmail: string;
};

const products = new Map<string, Product>([
  ["p_001", { id: "p_001", sku: "TEE-IBZ-XS", title: "Ibiza Tee — XS", priceCents: 2499, currency: "EUR", inventory: 8, active: true, category: "Apparel" }],
  ["p_002", { id: "p_002", sku: "MUG-GALAXY", title: "Galaxy Mug",      priceCents: 1499, currency: "EUR", inventory: 2, active: true, category: "Home"    }],
  ["p_003", { id: "p_003", sku: "HAT-CVKIT",  title: "CVKit Cap",        priceCents: 1999, currency: "EUR", inventory: 0, active: false, category: "Apparel" }],
]);

const orders = new Map<string, Order>();

const money = (cents: number, currency: Product["currency"]) =>
  new Intl.NumberFormat("en", { style: "currency", currency }).format(cents / 100);

/** ───────────────────────── Server setup ───────────────────────── */
const server = new McpServer({ name: "ecommerce-server", version: "1.0.0" });

/** ───────────────────────── Tools ───────────────────────── */

/** 1) Search products */
server.registerTool(
  "searchProducts",
  {
    title: "Search Products",
    description: "Text + price range + active filter",
    inputSchema: {
      query: z.string().optional(),
      minCents: z.number().int().nonnegative().optional(),
      maxCents: z.number().int().nonnegative().optional(),
      onlyActive: z.boolean().default(true).optional(),
    },
  },
  async ({ query = "", minCents = 0, maxCents = Number.MAX_SAFE_INTEGER, onlyActive = true }) => {
    const q = query.toLowerCase();
    const result = [...products.values()].filter(p => {
      const text = `${p.title} ${p.description ?? ""} ${p.sku}`.toLowerCase();
      const inText = q ? text.includes(q) : true;
      const inPrice = p.priceCents >= minCents && p.priceCents <= maxCents;
      const activeOk = onlyActive ? p.active : true;
      return inText && inPrice && activeOk;
    }).map(p => ({
      id: p.id, sku: p.sku, title: p.title,
      price: money(p.priceCents, p.currency),
      inventory: p.inventory, active: p.active,
    }));

    return { content: [{ type: "text", text: JSON.stringify({ count: result.length, products: result }, null, 2) }] };
  }
);

/** 2) Get product by id */
server.registerTool(
  "getProduct",
  {
    title: "Get Product",
    description: "Fetch a single product by id",
    inputSchema: { id: z.string() },
  },
  async ({ id }) => {
    const p = products.get(id);
    if (!p) throw new Error(`Product ${id} not found`);
    return { content: [{ type: "text", text: JSON.stringify(p, null, 2) }] };
  }
);

/** 3) Create order (with stock checks) */
server.registerTool(
  "createOrder",
  {
    title: "Create Order",
    description: "Create an order from items[] and customerEmail",
    inputSchema: {
      items: z.array(z.object({ productId: z.string(), qty: z.number().int().positive() })),
      customerEmail: z.string().email(),
    },
  },
  async ({ items, customerEmail }) => {
    if (!items.length) throw new Error("items required");

    // Validate + compute
    const lines = items.map(it => {
      const p = products.get(it.productId);
      if (!p || !p.active) throw new Error(`Product ${it.productId} not purchasable`);
      if (p.inventory < it.qty) throw new Error(`Insufficient stock for ${p.title}`);
      return { p, qty: it.qty, unit: p.priceCents };
    });
    let subtotal = lines.reduce((acc, l) => acc + l.qty * l.unit, 0);

    // Decrement inventory
    lines.forEach(({ p, qty }) => { p.inventory -= qty; products.set(p.id, p); });

    const id = `o_${Math.floor(Math.random() * 1e6)}`;
    const order: Order = {
      id,
      createdAt: new Date().toISOString(),
      status: "created",
      items: lines.map(l => ({ productId: l.p.id, qty: l.qty, unitPriceCents: l.unit })),
      totalCents: subtotal,
      currency: "EUR",
      customerEmail,
    };
    orders.set(id, order);

    return {
      content: [{
        type: "text",
        text: JSON.stringify({ id, total: money(order.totalCents, order.currency), status: order.status }, null, 2),
      }],
    };
  }
);

/** 4) List recent orders */
server.registerTool(
  "listOrders",
  {
    title: "List Orders",
    description: "List recent orders with optional status + limit",
    inputSchema: {
      status: z.enum(["created", "paid", "shipped", "cancelled"]).optional(),
      limit: z.number().int().positive().max(100).optional(),
    },
  },
  async ({ status, limit = 10 }) => {
    let arr = [...orders.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (status) arr = arr.filter(o => o.status === status);
    arr = arr.slice(0, limit);
    const out = arr.map(o => ({ id: o.id, status: o.status, total: money(o.totalCents, o.currency) }));
    return { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] };
  }
);

/** ───────────────────────── Resources ───────────────────────── */

/** A) Catalog snapshot (static-ish URI) */
server.registerResource(
  "catalog",
  new ResourceTemplate("inventory://catalog", { list: undefined }),
  { title: "Catalog Snapshot", description: "Active products with price + inventory" },
  async (uri) => ({
    contents: [{
      uri: uri.href,
      text: JSON.stringify(
        [...products.values()].map(p => ({
          id: p.id, sku: p.sku, title: p.title,
          price: money(p.priceCents, p.currency), inventory: p.inventory, active: p.active,
        })), null, 2),
    }],
  })
);

/** B) Product details (dynamic URI product://{id}) */
server.registerResource(
  "product",
  new ResourceTemplate("product://{id}", { list: undefined }),
  { title: "Product Detail", description: "Fetch product by id via URI" },
  async (uri, { id }) => {
    const p = products.get(id as string);
    if (!p) throw new Error(`Product ${id} not found`);
    return { contents: [{ uri: uri.href, text: JSON.stringify(p, null, 2) }] };
  }
);

/** C) Low stock report (dynamic threshold) */
server.registerResource(
  "lowStock",
  new ResourceTemplate("lowstock://{threshold}", { list: undefined }),
  { title: "Low Stock", description: "Products with inventory <= threshold" },
  async (uri, { threshold }) => {
    const t = Math.max(0, Number(threshold ?? 3));
    const low = [...products.values()].filter(p => p.inventory <= t)
      .map(p => ({ id: p.id, title: p.title, inventory: p.inventory }));
    return { contents: [{ uri: uri.href, text: JSON.stringify({ threshold: t, items: low }, null, 2) }] };
  }
);

/** ───────────────────────── Transport ───────────────────────── */
const main = async () => {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.log("MCP E-commerce server running");
}

main().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});

