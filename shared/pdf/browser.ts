import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { Browser } from "puppeteer-core";

// Chromium headless pra imprimir o calendário (PDF) e tirar o PNG — mesmo motor do plugin Listas de materiais, então o PDF e a imagem saem idênticos.
//
// - Linux (Vercel / self-host em container): @sparticuz/chromium traz o Chromium DENTRO do pacote npm
//   (bin/chromium.br, ~67 MB) — instalado junto com o plugin, sem baixar nada em execução. Na primeira
//   chamada ele descompacta para /tmp (compartilhado com o plugin Listas de materiais) e reaproveita nas seguintes.
// - Windows/macOS (dev local): Chrome/Edge instalado; CALENDARIOS_CHROME_PATH força um binário.
//
// Bibliotecas do sistema (libnss3, libnspr4, libexpat…): o pacote leva as dele (bin/al2023.tar.br), mas
// só as extrai e põe no LD_LIBRARY_PATH quando acha que está na AWS Lambda/Vercel (helper.js do pacote:
// AWS_EXECUTION_ENV / VERCEL). Num container Debian/Ubuntu comum (Coolify, Docker) nenhuma das duas
// existe, e o Chromium morre com "libnspr4.so: cannot open shared object file" (código 127). Por isso
// o ramo Linux declara o ambiente ANTES de importar o pacote (a checagem roda na importação e de novo
// em executablePath) e devolve a variável original logo depois.
// Se /tmp/chromium já existir de uma execução antiga sem as bibliotecas, o pacote o reaproveita e pula a
// extração: reinicie/refaça o deploy do container (o /tmp novo começa vazio).
const LAMBDA_ENV_FOR_BUNDLED_LIBS = "AWS_Lambda_nodejs22.x";

const LOCAL_BROWSER_CANDIDATES = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
];

export async function launchPdfBrowser(): Promise<Browser> {
  const puppeteer = (await import("puppeteer-core")).default;
  const explicitPath = process.env.CALENDARIOS_CHROME_PATH;

  if (explicitPath || process.platform !== "linux") {
    const executablePath = explicitPath ?? LOCAL_BROWSER_CANDIDATES.find((candidate) => existsSync(candidate));
    if (!executablePath) {
      throw new Error("Nenhum Chrome/Edge encontrado para gerar o PDF — defina CALENDARIOS_CHROME_PATH.");
    }
    return puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  }

  const { chromium, executablePath } = await loadBundledChromium();
  return puppeteer.launch({ args: chromium.args, executablePath, headless: true });
}

type BundledChromium = { args: string[]; executablePath: () => Promise<string> };

// Importa o pacote com o ambiente declarado e devolve a variável original no fim (nada de
// AWS_EXECUTION_ENV vazando para o resto do processo, onde SDKs a usariam para se identificar).
async function loadBundledChromium(): Promise<{ chromium: BundledChromium; executablePath: string }> {
  const key = "AWS_EXECUTION_ENV";
  const previous = process.env[key];
  if (!previous) process.env[key] = LAMBDA_ENV_FOR_BUNDLED_LIBS;
  try {
    const chromium = (await import("@sparticuz/chromium")).default as BundledChromium;
    const executablePath = await chromium.executablePath();
    ensureBundledLibsOnLoaderPath();
    return { chromium, executablePath };
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
}

// O pacote só põe as bibliotecas em LD_LIBRARY_PATH quando é IMPORTADO. Os plugins que geram PDF
// (Calendários, Listas de materiais) compartilham o mesmo módulo e o mesmo /tmp/chromium: se o outro
// importou primeiro, sem esta declaração, as bibliotecas são extraídas aqui mas o caminho nunca é
// ajustado. Garantir o caminho depois de executablePath cobre os dois casos; o Chromium que o
// puppeteer abre herda process.env.
function ensureBundledLibsOnLoaderPath(): void {
  const libs = join(tmpdir(), "al2023", "lib");
  if (!existsSync(libs)) return;
  const current = process.env.LD_LIBRARY_PATH;
  if (current?.split(delimiter).includes(libs)) return;
  process.env.LD_LIBRARY_PATH = current ? `${libs}${delimiter}${current}` : libs;
}
