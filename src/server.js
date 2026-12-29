// Dependency-free Node backend: static app + REST API + JSON file persistence.
// Run: node src/server.js   (PORT env, default 8000; DATA_FILE env override)
import { createServer as httpCreateServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKLIST, readiness, filterProperties, packetSummary, packetMarkdown, packetHtml, validateProperty, closingRisk, portfolioClosingRisk, slipSimulation, inspectionWindow, transferApplicability } from "./logic.js";
import { COUNTY_RULES, STATEWIDE } from "./counties.js";
import { makeSeed } from "./seed.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".md": "text/markdown", ".json": "application/json" };

export function createApp({ dataFile = path.join(ROOT, "data", "db.json"), today = () => new Date() } = {}) {
  let properties = null;

  async function load() {
    if (properties) return properties;
    if (existsSync(dataFile)) {
      try {
        const parsed = JSON.parse(await readFile(dataFile, "utf8"));
        if (Array.isArray(parsed.properties)) { properties = parsed.properties; return properties; }
      } catch { /* corrupted file -> reseed below */ }
    }
    properties = makeSeed(today());
    await persist();
    return properties;
  }

  async function persist() {
    await mkdir(path.dirname(dataFile), { recursive: true });
    await writeFile(dataFile, JSON.stringify({ properties }, null, 2));
  }

  function send(res, status, body, type = "application/json") {
    const payload = type === "application/json" ? JSON.stringify(body) : body;
    res.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store" });
    res.end(payload);
  }

  async function readJson(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (!chunks.length) return {};
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }

  const withReadiness = (p) => ({ ...p, readiness: readiness(p, today()) });

  async function handleApi(req, res, url) {
    await load();
    const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]

    if (req.method === "GET" && url.pathname === "/api/health") {
      return send(res, 200, { ok: true, properties: properties.length });
    }
    if (req.method === "GET" && url.pathname === "/api/closing-risk") {
      const opts = { bufferDays: url.searchParams.get("bufferDays") ?? undefined, leadDays: url.searchParams.get("leadDays") ?? undefined };
      return send(res, 200, { properties: portfolioClosingRisk(properties, today(), opts) });
    }
    if (req.method === "GET" && url.pathname === "/api/closing-risk/slip") {
      const days = url.searchParams.get("days");
      const opts = {
        bufferDays: url.searchParams.get("bufferDays") ?? undefined,
        leadDays: url.searchParams.get("leadDays") ?? undefined,
        slipDays: days ? days.split(",").map((n) => Number(n)) : undefined,
      };
      return send(res, 200, slipSimulation(properties, today(), opts));
    }
    if (req.method === "GET" && url.pathname === "/api/counties") {
      return send(res, 200, { statewide: STATEWIDE, counties: COUNTY_RULES });
    }
    if (req.method === "POST" && url.pathname === "/api/reset") {
      properties = makeSeed(today());
      await persist();
      return send(res, 200, { ok: true, properties: properties.map(withReadiness) });
    }
    if (url.pathname === "/api/properties" && req.method === "GET") {
      const q = url.searchParams.get("q") ?? "";
      const status = url.searchParams.get("status") ?? "all";
      return send(res, 200, { properties: filterProperties(properties, q, status, today()).map(withReadiness) });
    }
    if (url.pathname === "/api/properties" && req.method === "POST") {
      const input = await readJson(req);
      const errors = validateProperty(input);
      if (errors.length) return send(res, 400, { errors });
      const property = {
        id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        address: input.address.trim(), city: input.city.trim(), county: input.county.trim(),
        systemType: input.systemType?.trim() || "Unknown system",
        tankGallons: input.tankGallons ?? null, installedYear: input.installedYear ?? null,
        agent: input.agent?.trim() ?? "", inspector: input.inspector?.trim() ?? "",
        closingDate: input.closingDate || null, lastInspection: input.lastInspection || null,
        checklist: Object.fromEntries(CHECKLIST.map((i) => [i.key, Boolean(input.checklist?.[i.key])])),
        records: Array.isArray(input.records) ? input.records : [],
      };
      properties = [...properties, property];
      await persist();
      return send(res, 201, { property: withReadiness(property) });
    }

    const match = url.pathname.match(/^\/api\/properties\/([^/]+)(\/.*)?$/);
    if (match) {
      const property = properties.find((p) => p.id === decodeURIComponent(match[1]));
      if (!property) return send(res, 404, { errors: ["Property not found"] });
      const sub = match[2] ?? "";

      if (req.method === "GET" && sub === "") return send(res, 200, { property: withReadiness(property) });
      if (req.method === "GET" && sub === "/readiness") return send(res, 200, { readiness: readiness(property, today()) });
      if (req.method === "GET" && sub === "/closing-risk") {
        const opts = { bufferDays: url.searchParams.get("bufferDays") ?? undefined, leadDays: url.searchParams.get("leadDays") ?? undefined };
        return send(res, 200, { closingRisk: closingRisk(property, today(), opts) });
      }
      if (req.method === "GET" && sub === "/inspection-window") {
        const opts = { bufferDays: url.searchParams.get("bufferDays") ?? undefined, leadDays: url.searchParams.get("leadDays") ?? undefined };
        return send(res, 200, { inspectionWindow: inspectionWindow(property, today(), opts) });
      }
      if (req.method === "GET" && sub === "/transfer-applicability") {
        return send(res, 200, { transferApplicability: transferApplicability(property, today()) });
      }
      if (req.method === "GET" && sub === "/packet") {
        const format = url.searchParams.get("format") ?? "html";
        if (format === "md") return send(res, 200, packetMarkdown(property, today()), "text/markdown");
        if (format === "txt") return send(res, 200, packetSummary(property, today()), "text/plain");
        return send(res, 200, packetHtml(property, today()), "text/html");
      }
      if (req.method === "PATCH" && sub === "/checklist") {
        const input = await readJson(req);
        const valid = new Set(CHECKLIST.map((i) => i.key));
        for (const [key, value] of Object.entries(input.checklist ?? {})) {
          if (valid.has(key)) property.checklist[key] = Boolean(value);
        }
        if (input.lastInspection !== undefined) property.lastInspection = input.lastInspection || null;
        if (input.inspector !== undefined) property.inspector = String(input.inspector);
        await persist();
        return send(res, 200, { property: withReadiness(property) });
      }
      if (req.method === "POST" && sub === "/records") {
        const input = await readJson(req);
        if (!input.type?.trim()) return send(res, 400, { errors: ["Record type is required"] });
        property.records = [...(property.records ?? []), {
          date: input.date || today().toISOString().slice(0, 10),
          type: input.type.trim(),
          source: input.source?.trim() || "Manual entry",
        }];
        await persist();
        return send(res, 201, { property: withReadiness(property) });
      }
      if (req.method === "DELETE" && sub === "") {
        properties = properties.filter((p) => p.id !== property.id);
        await persist();
        return send(res, 200, { ok: true });
      }
    }
    return send(res, 404, { errors: ["Not found"] });
  }

  const server = httpCreateServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
      const rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      const filePath = path.join(ROOT, rel);
      if (!filePath.startsWith(ROOT) || rel.startsWith("data/")) return send(res, 403, { errors: ["Forbidden"] });
      const body = await readFile(filePath);
      res.writeHead(200, { "content-type": `${MIME[path.extname(filePath)] ?? "application/octet-stream"}; charset=utf-8` });
      res.end(body);
    } catch (err) {
      if (err?.code === "ENOENT") return send(res, 404, { errors: ["Not found"] });
      if (err instanceof SyntaxError) return send(res, 400, { errors: ["Invalid JSON"] });
      console.error(err);
      return send(res, 500, { errors: ["Server error"] });
    }
  });

  return { server, load };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8000);
  const { server } = createApp({ dataFile: process.env.DATA_FILE ?? undefined });
  server.listen(port, () => console.log(`SepticPacket demo at http://localhost:${port}`));
}
