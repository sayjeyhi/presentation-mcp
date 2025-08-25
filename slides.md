---
theme: seriph
background: https://images.unsplash.com/photo-1523961131990-5ea7c61b2107?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=2072&q=80
class: text-center
highlighter: shiki
lineNumbers: false
info: |
  ## How to build a MCP server
  Building an e-commerce platform MCP server
drawings:
  persist: false
css: unocss
---

# 🚢 How to build a MCP server

## Building an e-commerce platform MCP server

<div class="pt-12">
  <span @click="$slidev.nav.next" class="px-2 py-1 rounded cursor-pointer" hover="bg-white bg-opacity-10">
    <carbon:arrow-right class="inline"/>
  </span>
</div>

<div class="avtar mt-36 rounded-full flex w-full align-center justify-center ">
  <img class="w-18 h-18 rounded-full grayscale" src="https://avatars.githubusercontent.com/u/6254009?v=4" />

  <a class="text-left ml-4 mt-2" href="https://github.com/sayjeyhi">
    <strong class="text-xl">Jafar Rezaei</strong> <br/>
    <span class="text-gray-400 text-sm">August 2025</span>
  </a>
</div>

---

# What is MCP?

- **MCP = Model Context Protocol**
- An open protocol by Anthropic
- Standard way for AI agents to:
  - Read data (**resources**)
  - Perform actions (**tools**)
  - Use prebuilt prompts (**prompts**)
- Works across multiple hosts:
  - Claude Desktop, Cursor, ChatGPT, more coming

---

# Why does MCP matter?

- AI agents need **context + actions**
- Before MCP → every vendor had their own plugin format
- MCP = **USB for AI tools**  
  One server → many AI hosts

---

# eCommerce Use Case

💡 Imagine your shop connected to AI:
- Ask: *“Show me mugs under €20”*
- Agent fetches from catalog (MCP resource)
- Ask: *“Create an order for 2 mugs”*
- Agent calls `createOrder` (MCP tool)
- Ask: *“What products are low on stock?”*
- Agent fetches `lowStock://3`

---

# Safe Integration Strategy

- Start **read-only**: catalog, orders, stock
- Add **write tools** with guardrails:
  - Require human approval
  - Add limits (e.g. max discount %)
  - Log all actions
- Role separation:
  - Customer-facing: read only
  - Internal ops: can write

---

# Demo Code (TypeScript)


Create a mcp server with one tool + one resource
```typescript
import {
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "ecommerce", version: "1.0.0" });
```

---

## Tool: search products

Register a tool to search products by query + price
```typescript
server.registerTool(
  "searchProducts",
  {
    title: "Search Products",
    description: "Find products by query and price",
    inputSchema: {
      query: z.string().optional(),
      maxCents: z.number().optional(),
    },
  },
  async ({ query = "", maxCents = 999999 }) => {
    const products = [
      { id: "p1", title: "Galaxy Mug", priceCents: 1499, inventory: 3 },
    ];
    const filtered = products.filter(
      (p) => p.title.toLowerCase().includes(query) && p.priceCents <= maxCents,
    );
    return {
      content: [{ type: "text", text: JSON.stringify(filtered, null, 2) }],
    };
  },
);
```

---

## Resource: catalog snapshot
Register a resource for the product catalog

```typescript
server.registerResource(
  "catalog",
  new ResourceTemplate("inventory://catalog", { list: undefined }),
  { title: "Catalog", description: "Full product catalog" },
  async (uri) => ({
    contents: [
      {
        uri: uri.href,
        text: JSON.stringify([{ id: "p1", title: "Galaxy Mug" }], null, 2),
      },
    ],
  }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
```

---

# Real-World Extensions

- 🔗 Connect to your DB (Postgres, MySQL)
- ⚙️ Wrap Shopify / Magento / WooCommerce APIs
- 🔒 Add authentication
- 📊 Provide resources for sales summary, inventory alerts
- 📨 Tools for sending emails, generating invoices

---

# Risks & Guardrails

⚠️ Direct write access is dangerous:
- AI could misapply discounts, create fake orders
- Prompt injection risks

✅ Guardrails:
- Read-only first
- Confirmation steps
- Role-based access
- Logging & monitoring

---

# Summary

- MCP = standard bridge between AI and tools
- One server → many agents (Claude, Cursor, ChatGPT…)
- eCommerce example:
  - Tools: search, get product, create order
  - Resources: catalog, low stock, sales summary
- Start safe → expand gradually

---

# 🚀 Next Steps

- Try the demo code locally
- Connect MCP to your existing backend
- Add resources + tools for your workflows
- Explore Claude Desktop / Cursor integration

---

# Q&A 🙋

Ask me anything about MCP or the eCommerce demo!

---
layout: center
class: text-center
---

# Thank You! 

<br/>
<br/>

https://github.com/sayjeyhi/presentation-mcp

