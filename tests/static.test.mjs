import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const html = readFileSync(join(root, "index.html"), "utf8");
const css = readFileSync(join(root, "styles.css"), "utf8");
const app = readFileSync(join(root, "src/app.js"), "utf8");
const thermal = readFileSync(join(root, "src/thermal-engine.js"), "utf8");
const optimizer = readFileSync(join(root, "src/optimizer.js"), "utf8");
const audit = readFileSync(join(root, "src/audit.js"), "utf8");
const server = readFileSync(join(root, "serve.mjs"), "utf8");
const readme = readFileSync(join(root, "README.md"), "utf8");
const submission = readFileSync(join(root, "EARTH_PRIZE_SUBMISSION.md"), "utf8");
const license = readFileSync(join(root, "LICENSE"), "utf8");
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

const excludedDirectoryNames = new Set([".git", "node_modules"]);
const excludedFileNames = new Set([".DS_Store"]);
const binaryFileExtensions = new Set([".png", ".jpg", ".jpeg", ".gif", ".ico", ".stl", ".3mf", ".zip"]);

function projectFiles(directory = root) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    if (excludedDirectoryNames.has(entry) || excludedFileNames.has(entry)) {
      continue;
    }
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      files.push(...projectFiles(path));
    } else {
      files.push(path);
    }
  }
  return files;
}

function textProjectFiles(directory = root) {
  return projectFiles(directory).filter((file) => !binaryFileExtensions.has(extname(file).toLowerCase()));
}

for (const file of ["index.html", "styles.css", "serve.mjs", "favicon.svg", "src/app.js", "src/thermal-engine.js", "src/optimizer.js", "src/audit.js", "README.md", "EARTH_PRIZE_SUBMISSION.md", "LICENSE", "package.json", "docs/preview-desktop.png", "docs/preview-mobile.png"]) {
  test(`required project file exists: ${file}`, () => {
    assert.ok(statSync(join(root, file)).isFile());
  });
}

test("package uses zero runtime dependencies", () => {
  assert.deepEqual(packageJson.dependencies, {});
});

test("package uses zero development dependencies", () => {
  assert.deepEqual(packageJson.devDependencies, {});
});

test("package test script uses node:test only", () => {
  assert.equal(packageJson.scripts.test, "node --test tests/*.test.mjs");
});

test("package is an ES module package", () => {
  assert.equal(packageJson.type, "module");
});

test("HTML declares a strict Content Security Policy", () => {
  assert.match(html, /http-equiv="Content-Security-Policy"/);
});

for (const directive of [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'none'",
  "font-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "worker-src 'none'"
]) {
  test(`CSP includes ${directive}`, () => {
    assert.ok(html.includes(directive));
    assert.ok(server.includes(directive));
  });
}

test("server CSP includes frame-ancestors none", () => {
  assert.ok(server.includes("frame-ancestors 'none'"));
});

test("meta CSP omits directives invalid in meta delivery", () => {
  const metaCsp = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(metaCsp, "CSP meta tag missing");
  assert.equal(metaCsp[1].includes("frame-ancestors"), false);
  assert.equal(metaCsp[1].includes("sandbox"), false);
  assert.equal(metaCsp[1].includes("report-uri"), false);
});

test("HTML declares a local SVG favicon", () => {
  assert.ok(html.includes('<link rel="icon" href="favicon.svg" type="image/svg+xml">'));
  assert.ok(statSync(join(root, "favicon.svg")).isFile());
});

test("HTML uses one local module script", () => {
  const scripts = html.match(/<script\b[^>]*>/g) || [];
  assert.equal(scripts.length, 1);
  assert.ok(scripts[0].includes('type="module"'));
  assert.ok(scripts[0].includes('src="src/app.js"'));
});

test("HTML has no inline script bodies", () => {
  const inlineScript = /<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/i;
  assert.equal(inlineScript.test(html), false);
});

test("HTML has no inline event handler attributes", () => {
  assert.equal(/\son[a-z]+\s*=/i.test(html), false);
});

test("HTML has no inline style attributes", () => {
  assert.equal(/\sstyle\s*=/i.test(html), false);
});

test("HTML uses one local stylesheet", () => {
  const links = html.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g) || [];
  assert.equal(links.length, 1);
  assert.ok(links[0].includes('href="styles.css"'));
});

// The only absolute URLs allowed in the page shell are first-party Open Graph and Twitter social metadata tags.
const socialImageTags = /<meta (?:property="og:image"|name="twitter:image") content="https:\/\/aariv\.xyz\/shadecanopy\/docs\/preview-desktop\.png">/g;
const firstPartySocialUrlTags = /<meta (?:property="og:(?:image|url)"|name="twitter:image") content="https:\/\/aariv\.xyz\/shadecanopy(?:\/[^"]*)?">/g;
const canonicalLinkTag = /<link rel="canonical" href="https:\/\/aariv\.xyz\/shadecanopy\/" \/>/;

test("HTML and CSS contain no external HTTP resource references", () => {
  assert.equal((html.match(socialImageTags) || []).length, 2, "social image tags must use the first-party preview PNG");
  assert.equal((html.match(canonicalLinkTag) || []).length, 1, "canonical link must use the first-party page URL");
  assert.equal(/https?:\/\//i.test(html.replace(firstPartySocialUrlTags, "").replace(canonicalLinkTag, "")), false);
  assert.equal(/https?:\/\//i.test(css), false);
});

test("CSS contains no external imports", () => {
  assert.equal(/@import/i.test(css), false);
});

test("narrow viewport grid tracks cannot force page overflow", () => {
  assert.ok(css.includes(".hero-copy,\n.proof-card,\n.panel,\n.metric-card {\n  min-width: 0;"));
  const tabletBlock = css.match(/@media \(max-width: 980px\) \{([\s\S]*?)\n\}/);
  const mobileBlock = css.match(/@media \(max-width: 640px\) \{([\s\S]*?)\n\}/);
  assert.ok(tabletBlock, "980px media block missing");
  assert.ok(mobileBlock, "640px media block missing");
  assert.ok(tabletBlock[1].includes("grid-template-columns: minmax(0, 1fr);"));
  assert.ok(tabletBlock[1].includes("grid-template-columns: repeat(2, minmax(0, 1fr));"));
  assert.ok(mobileBlock[1].includes("grid-template-columns: minmax(0, 1fr);"));
});

test("proof card uses aria-live polite", () => {
  assert.match(html, /id="proof-card"[^>]*aria-live="polite"/);
});

test("judge demo button uses the required label", () => {
  assert.ok(html.includes("1-Click Run 30s Judge Demo"));
});

test("budget slider defaults to 25000 dollars", () => {
  assert.match(html, /id="budget-slider"[^>]*value="25000"/);
});

test("budget slider uses a municipal planning range", () => {
  assert.match(html, /id="budget-slider"[^>]*min="5000"/);
  assert.match(html, /id="budget-slider"[^>]*max="50000"/);
});

for (const scenario of ["heatwave-school-corridor", "typical-summer-afternoon", "extreme-heat-advisory", "humid-post-storm-heat"]) {
  test(`scenario selector includes ${scenario}`, () => {
    assert.ok(html.includes(`value="${scenario}"`));
  });
}

for (const intervention of ["native-shade-tree", "high-albedo-cool-pavement", "permeable-bioswale", "shade-sail-canopy"]) {
  test(`intervention selector includes ${intervention}`, () => {
    assert.ok(html.includes(`value="${intervention}"`));
  });
}

test("HTML includes the heatmap host", () => {
  assert.ok(html.includes('id="heatmap-host"'));
});

test("HTML includes a skip link for keyboard users", () => {
  assert.ok(html.includes('class="skip-link"'));
});

test("HTML includes a noscript fallback", () => {
  assert.ok(html.includes("<noscript>"));
});

test("HTML includes the honest synthetic disclosure panel", () => {
  assert.ok(html.includes("Synthetic planning model, not a live measurement system"));
});

test("app never assigns innerHTML", () => {
  assert.equal(app.includes("innerHTML"), false);
});

test("app never uses insertAdjacentHTML", () => {
  assert.equal(app.includes("insertAdjacentHTML"), false);
});

test("app never uses eval", () => {
  assert.equal(/\beval\s*\(/.test(app), false);
});

test("app never uses the Function constructor", () => {
  assert.equal(app.includes("new Function"), false);
});

test("app does not mutate element inline styles", () => {
  assert.equal(/\.style\s*\./.test(app) || /\.style\s*=/.test(app), false);
});

test("app builds SVG through createElementNS", () => {
  assert.ok(app.includes("createElementNS"));
});

test("app wires the judge demo button", () => {
  assert.ok(app.includes('elements["run-demo"].addEventListener("click", runJudgeDemo)'));
});

test("app decodes the #sc= bookmark on startup", () => {
  assert.ok(app.includes("window.location.hash"));
  assert.ok(app.includes("decodeBookmark"));
});

test("interface does not use eyebrow, kicker, or lede helper text", () => {
  assert.equal(html.includes('class="eyebrow"'), false);
  assert.equal(html.includes('class="card-kicker"'), false);
  assert.equal(html.includes('class="lede"'), false);
});

test("budget slider input does not mutate plan state before change", () => {
  const inputIndex = app.indexOf('elements["budget-slider"].addEventListener("input"');
  const changeIndex = app.indexOf('elements["budget-slider"].addEventListener("change"');
  assert.ok(inputIndex >= 0 && changeIndex > inputIndex);
  const inputHandler = app.slice(inputIndex, changeIndex);
  assert.equal(inputHandler.includes("state.budgetDollars"), false);
});

test("thermal engine exposes the required 102 deg F preset", () => {
  assert.ok(thermal.includes('airTemperatureF: 102'));
});

test("thermal engine honestly labels WBGT as a proxy", () => {
  assert.ok(thermal.includes("WBGT is a screening proxy"));
});

test("thermal engine contains no network APIs", () => {
  assert.equal(/fetch\s*\(|XMLHttpRequest|WebSocket|EventSource/.test(thermal), false);
});

test("optimizer contains no network APIs", () => {
  assert.equal(/fetch\s*\(|XMLHttpRequest|WebSocket|EventSource/.test(optimizer), false);
});

test("audit engine contains no network APIs", () => {
  assert.equal(/fetch\s*\(|XMLHttpRequest|WebSocket|EventSource/.test(audit), false);
});

test("application code contains no network APIs", () => {
  assert.equal(/fetch\s*\(|XMLHttpRequest|WebSocket|EventSource/.test(app), false);
});

test("server sets nosniff and no-store headers", () => {
  assert.ok(server.includes('"x-content-type-options": "nosniff"'));
  assert.ok(server.includes('"cache-control": "no-store"'));
});

test("server rejects path traversal outside the project root", () => {
  assert.ok(server.includes("resolved !== root"));
  assert.ok(server.includes("startsWith(root + sep)"));
});

test("README documents zero dependencies", () => {
  assert.ok(readme.includes("zero dependencies"));
});

test("README documents the synthetic model boundary", () => {
  assert.ok(readme.includes("synthetic and illustrative neighborhood blocks"));
});

test("submission includes the Earth Prize 2027 title", () => {
  assert.ok(submission.includes("The Earth Prize 2027"));
});

test("submission includes the exact cash prize", () => {
  assert.ok(submission.includes("$10,000"));
});

test("submission includes the closing date", () => {
  assert.ok(submission.includes("January 31, 2027"));
});

test("submission does not assert an unverified live demo URL", () => {
  assert.equal(submission.includes("https://aariv.xyz/shadecanopy/"), false);
  assert.ok(submission.includes("Demo URL evidence"));
  assert.ok(submission.includes("no live public demo is asserted"));
});

for (const section of ["Use boundary", "The Problem", "Dig Deeper - Problem Discovery", "Your Idea", "Create", "Validate Your Solution", "Implementation and Funding", "The Pitch", "Verified simulator reference facts", "Required real-world evidence checklist"]) {
  test(`submission includes section: ${section}`, () => {
    assert.ok(submission.toLowerCase().includes(section.toLowerCase()));
  });
}

test("submission uses blank student-authored writing prompts", () => {
  const promptCount = (submission.match(/\[AARIV TO WRITE IN OWN WORDS:/g) || []).length;
  assert.ok(promptCount >= 15, `expected at least 15 student writing prompts, found ${promptCount}`);
  assert.ok(submission.includes("[blank]"));
  assert.equal(submission.includes("Paste-ready contest brief"), false);
});

test("submission frames simulator output as modelled rather than measured evidence", () => {
  assert.ok(submission.includes("not real-world evidence"));
  assert.ok(submission.includes("not measured city results"));
  assert.ok(submission.includes("not measured exposure"));
});

test("license is the MIT license", () => {
  assert.ok(license.includes("MIT License"));
});

test("project files contain no en or em dash characters", () => {
  for (const file of textProjectFiles()) {
    const contents = readFileSync(file, "utf8");
    assert.equal(/[\u2013\u2014]/u.test(contents), false, relative(root, file));
  }
});

test("project files contain no emoji pictographs", () => {
  for (const file of textProjectFiles()) {
    const contents = readFileSync(file, "utf8");
    assert.equal(/\p{Extended_Pictographic}/u.test(contents), false, relative(root, file));
  }
});

test("project files use only ASCII characters", () => {
  for (const file of textProjectFiles()) {
    const contents = readFileSync(file, "utf8");
    assert.equal(/[^\x00-\x7F]/.test(contents), false, relative(root, file));
  }
});

test("project files contain no CDN asset URLs", () => {
  const cdnPattern = /https?:\/\/(?:www\.)?(?:cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;
  for (const file of textProjectFiles()) {
    const contents = readFileSync(file, "utf8");
    assert.equal(cdnPattern.test(contents), false, relative(root, file));
  }
});

test("test suite contains no external package imports", () => {
  for (const file of projectFiles(join(root, "tests"))) {
    const contents = readFileSync(file, "utf8");
    const imports = contents.match(/from\s+"([^"]+)"/g) || [];
    for (const entry of imports) {
      assert.ok(entry.includes("node:") || entry.includes("../src/"), `${relative(root, file)}: ${entry}`);
    }
  }
});
