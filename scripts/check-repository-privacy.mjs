import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { isIP } from "node:net";

const trackedFiles = readFileSync(0, "utf8")
  .split("\0")
  .filter(Boolean);

const localFile = /(?:^|\/)(?:\.env(?:$|\.(?!example$))|\.aws\/)|\.(?:pem|key|p12|pfx|db(?:-[^/]+)?|sqlite3?(?:-[^/]+)?)$/i;
const tailnetHost = /\b[a-z\d][a-z\d.-]*\.ts\.net\b/i;
const credential = /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}|(?:AKIA|ASIA)[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{10,})\b/;

function isPrivateIPv4(address) {
  if (isIP(address) !== 4) return false;
  const [first, second] = address.split(".").map(Number);
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 169 && second === 254) ||
    (first === 100 && second >= 64 && second <= 127)
  );
}

function isPrivateIPv6(address) {
  return isIP(address) === 6 && /^(?:f[cd]|fe[89ab])/i.test(address);
}

function findPrivateData(path, contents) {
  if (localFile.test(path)) return "local configuration, database, or key file";
  if (contents.includes(0)) return undefined;
  const source = contents.toString("utf8");

  if (credential.test(source)) return "credential format";
  const ipv4 = source.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) ?? [];
  const ipv6 = source.match(/\b(?:f[cd]|fe[89ab])[0-9a-f]{2}:[0-9a-f:]+/gi) ?? [];
  if (tailnetHost.test(source) || ipv4.some(isPrivateIPv4) || ipv6.some(isPrivateIPv6)) {
    return "private network address or Tailnet hostname";
  }
}

for (const path of new Set(trackedFiles)) {
  const contents = lstatSync(path).isSymbolicLink() ? readlinkSync(path, { encoding: "buffer" }) : readFileSync(path);
  const finding = findPrivateData(path, contents);
  if (finding) {
    // Report locations without copying the matched value into CI logs.
    console.error(`${path}: ${finding}`);
    process.exitCode = 1;
  }
}
