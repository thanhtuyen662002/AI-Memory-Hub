// Loaded by the test runner before a fixed draft test, never in the Hub.
// Node 24 --permission covers files, addons, subprocesses and workers but
// doesn't gate sockets. Close both the high level clients and transports.
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";
import tls from "node:tls";
import dns from "node:dns";
import udp from "node:dgram";

const denied = () => {
  throw Error("Hub đã tắt mạng cho kiểm thử.");
};
function lock(object, keys) {
  for (const key of keys)
    if (key in object) Object.defineProperty(object, key, { value: denied, configurable: false, writable: false });
}
lock(process, ["binding", "_linkedBinding"]);
lock(globalThis, ["fetch", "WebSocket", "EventSource"]);
lock(net.Socket.prototype, ["connect"]);
lock(net.Server.prototype, ["listen", "_listen2"]);
lock(net, ["connect", "createConnection", "createServer", "_createServerHandle"]);
lock(tls, ["connect", "createServer", "TLSSocket"]);
lock(udp, ["createSocket", "Socket", "_createSocketHandle"]);
for (const m of [dns, dns.promises]) {
  const names = Object.keys(m).filter((k) => /^(?:lookup|resolve|reverse|setServers)/.test(k));
  lock(m.Resolver.prototype, names);
  lock(m, [...names, "Resolver"]);
}
syncBuiltinESMExports();
const { default: http } = await import("node:http");
const { default: https } = await import("node:https");
const { default: http2 } = await import("node:http2");
for (const m of [http, https, http2]) lock(m, ["request", "get", "connect", "createServer", "createSecureServer"]);
for (const m of [http, https]) lock(m.Agent.prototype, ["createConnection"]);
syncBuiltinESMExports();
