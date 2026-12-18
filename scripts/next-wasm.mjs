// Windows Uygulama Denetimi Next'in yerel derleyicisini engellediğinde,
// Next'i WASM derleyicisi ve webpack ile çalıştırır. Güvenlik ayarlarına dokunmaz.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const [command, ...rest] = process.argv.slice(2);
const child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), command, "--webpack", ...rest], {
  stdio: "inherit",
  env: { ...process.env, NEXT_TEST_WASM_DIR: path.dirname(require.resolve("@next/swc-wasm-nodejs/package.json")) },
});
child.on("exit", (code) => process.exit(code ?? 1));
