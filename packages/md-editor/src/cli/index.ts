import { VERSION } from "../index.js";

export function main(argv: string[]): void {
  const [cmd] = argv.slice(2);
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    printHelp();
    return;
  }
  // Phase 1+ will wire real commands here.
  console.error(`md-editor: "${cmd}" is not implemented yet (v${VERSION}).`);
  process.exit(1);
}

function printHelp(): void {
  console.log(`md-editor v${VERSION}

A local markdown editor for static site generator blogs.

USAGE
  md-editor                 list posts and open one
  md-editor edit <file>     open an existing .md / .mdx file
  md-editor new [path]      create a new post from a template
  md-editor list            list posts in the configured content directory
  md-editor init            scaffold md-editor.config.ts in this project

OPTIONS
  -h, --help                show this help
  -v, --version             print version

The editor runs a local server at http://127.0.0.1:<port>/?token=<random>.
It auto-detects your SSG (astro/hugo/eleventy/next) from your project files,
or reads md-editor.config.ts if present.`);
}

main(process.argv);
