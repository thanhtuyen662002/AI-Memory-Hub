// Run in the isolated build directory after Package-Windows.ps1 -Out test-package.zip.
import { statSync } from "node:fs";
import assert from "node:assert/strict";
const bytes=statSync("test-package.zip").size;
console.log("H38 Windows ZIP bytes",bytes);
assert.ok(bytes>0 && bytes<30000000);
