// A dropped connection says nothing about whether a request was carried out.
// Only a reply from the server does.
export const unreachable = (e) =>
  e.transient === true ||
  !!e.code ||
  e instanceof TypeError ||
  ["TimeoutError", "AbortError"].includes(e.name) ||
  e.message === "Tunnel offline";
export const offline = "Không kết nối được VPS. Kiểm tra mạng rồi thử lại.";
