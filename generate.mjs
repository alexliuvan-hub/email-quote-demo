/**
 * Generate personalized quote-calculator sites from CSV lists.
 *
 * Reads every *.csv in the project root that has a business_name column
 * (e.g. businesses.csv, texasbusinesses.csv), merges names, then for each:
 *   - Create generated/<slug>/
 *   - Copy index.html, calculator.js, app.js, styles.css
 *   - Replace {{BUSINESS_NAME}} in HTML
 *   - Replace {{FOR_AREA}} with " for <area>" from an optional `area` column
 *   - Open on pressure washing when an optional `focus` column says "pressure"
 *   - Use the business's own colors from optional `dark` and `accent` columns
 *     (#rrggbb; dark = price box and headings, accent = highlights; blank = green)
 * Also refreshes LINKS.md with live GitHub Pages URLs.
 *
 * Run from the project root:
 *   node generate.mjs
 */

import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  cpSync,
  rmSync,
  existsSync,
  readdirSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(ROOT, "generated");
const LINKS_PATH = join(ROOT, "LINKS.md");
const PAGES_BASE = "https://alexliuvan-hub.github.io/email-quote-demo/generated";
const TEMPLATE_FILES = ["index.html", "calculator.js", "app.js", "styles.css"];
const TOKEN = "{{BUSINESS_NAME}}";
const AREA_TOKEN = "{{FOR_AREA}}";

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const HEX = /^#[0-9a-f]{6}$/i;
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Mix `hex` with `other`; amount = share of `other` (0 to 1). */
const mix = (hex, other, amount) =>
  "#" + toRgb(hex).map((v, i) => Math.round(v * (1 - amount) + toRgb(other)[i] * amount).toString(16).padStart(2, "0")).join("");
/** Contrast of white text on `hex` (WCAG ratio, 1 to 21). */
const whiteContrast = (hex) => {
  const [r, g, b] = toRgb(hex).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
};

/** A <style> tag that recolors the page, or "" for the default green. */
function themeStyle(dark, accent) {
  if (!HEX.test(dark) || !HEX.test(accent)) return "";
  let brand = dark;
  while (whiteContrast(brand) < 8.5) brand = mix(brand, "#000000", 0.08); // keep the price easy to read
  const vars = {
    "--brand": brand,
    "--brand-rgb": toRgb(brand).join(", "),
    "--accent": accent,
    "--accent-rgb": toRgb(accent).join(", "),
    "--accent-soft": mix(accent, "#ffffff", 0.84),
    "--chip": brand,
    "--bar": accent,
    "--bar-size": "6px",
    "--ink": "#17191f",
    "--ink-soft": "#474c57",
    "--paper": "#f5f6f8",
    "--tint": "#f9fafb",
    "--bg-top": mix(brand, "#ffffff", 0.9),
    "--bg-bottom": mix(accent, "#ffffff", 0.88),
    "--box-mid": mix(brand, "#ffffff", 0.07),
    "--box-end": brand,
  };
  return `<style>:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";")}}</style>`;
}

function slugify(name) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/ /g, "-")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "business";
}

function findBusinessCsvFiles() {
  return readdirSync(ROOT)
    .filter((name) => name.toLowerCase().endsWith(".csv"))
    .map((name) => join(ROOT, name))
    .filter((path) => {
      const first = readFileSync(path, "utf8")
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .find((line) => line.trim() !== "");
      if (!first) return false;
      return parseCsvLine(first)
        .map((h) => h.trim())
        .includes("business_name");
    })
    .sort();
}

/** Minimal CSV parser for a business_name column (handles quotes). */
function loadBusinessNames(csvPath) {
  const raw = readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) return [];

  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  const nameIdx = header.indexOf("business_name");
  const areaIdx = header.indexOf("area");
  const focusIdx = header.indexOf("focus");
  const darkIdx = header.indexOf("dark");
  const accentIdx = header.indexOf("accent");
  if (nameIdx === -1) return [];

  const names = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const name = (cols[nameIdx] || "").trim();
    const area = areaIdx === -1 ? "" : (cols[areaIdx] || "").trim();
    const focus = focusIdx !== -1 && (cols[focusIdx] || "").trim() === "pressure" ? "pressure" : "windows";
    const dark = darkIdx === -1 ? "" : (cols[darkIdx] || "").trim();
    const accent = accentIdx === -1 ? "" : (cols[accentIdx] || "").trim();
    if (name) names.push({ name, area, focus, theme: themeStyle(dark, accent) });
  }
  return names;
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function writePersonalizedCopy(businessName, area, focus, theme, destDir) {
  const forArea = area ? ` for ${escapeHtml(area)}` : "";
  mkdirSync(destDir, { recursive: true });

  for (const filename of TEMPLATE_FILES) {
    const src = join(ROOT, filename);
    if (!existsSync(src)) {
      console.error(`Missing template file: ${filename}`);
      process.exit(1);
    }

    if (filename === "index.html") {
      const text = readFileSync(src, "utf8");
      if (!text.includes(TOKEN)) {
        console.error(`${filename} has no ${TOKEN} token — tokenize the template first.`);
        process.exit(1);
      }
      const out = text
        .split(TOKEN).join(escapeHtml(businessName))
        .split(AREA_TOKEN).join(forArea)
        .split("{{THEME}}").join(theme)
        .split("{{FOCUS}}").join(focus)
        .split("{{SERVICE}}").join(focus === "pressure" ? "pressure washing and window cleaning" : "window cleaning");
      writeFileSync(join(destDir, filename), out, "utf8");
    } else {
      cpSync(src, join(destDir, filename));
    }
  }
}

function writeLinksMarkdown(slugs) {
  const lines = [
    "# Live demo links",
    "",
    "Paste these into cold emails after GitHub Pages deploy finishes.",
    "",
    "| Business folder | Live URL |",
    "|---|---|",
  ];
  for (const slug of slugs) {
    lines.push(`| \`${slug}\` | ${PAGES_BASE}/${slug}/ |`);
  }
  lines.push("");
  writeFileSync(LINKS_PATH, lines.join("\n"), "utf8");
}

function main() {
  for (const filename of TEMPLATE_FILES) {
    if (!existsSync(join(ROOT, filename))) {
      console.error(`Missing template file: ${filename}`);
      process.exit(1);
    }
  }

  const csvFiles = findBusinessCsvFiles();
  if (!csvFiles.length) {
    console.error(
      "No CSV files with a business_name column found in the project root."
    );
    process.exit(1);
  }

  const seen = new Set();
  const names = [];
  for (const csvPath of csvFiles) {
    const fromFile = loadBusinessNames(csvPath);
    console.log(`Reading ${csvPath.split(/[/\\]/).pop()} (${fromFile.length} names)`);
    for (const entry of fromFile) {
      const key = entry.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      names.push(entry);
    }
  }

  if (!names.length) {
    console.error("No business names found in the CSV file(s).");
    process.exit(1);
  }

  if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const usedSlugs = new Map();
  const slugs = [];
  console.log(`Generating ${names.length} site(s) into generated/ ...`);

  for (const { name, area, focus, theme } of names) {
    const base = slugify(name);
    const count = usedSlugs.get(base) || 0;
    usedSlugs.set(base, count + 1);
    const slug = count === 0 ? base : `${base}-${count + 1}`;
    slugs.push(slug);

    writePersonalizedCopy(name, area, focus, theme, join(OUT_DIR, slug));
    console.log(`  OK  "${name}" -> generated/${slug}/`);
  }

  writeLinksMarkdown(slugs.sort());
  console.log("Updated LINKS.md");
  console.log("Done.");
}

main();
