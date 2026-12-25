let token = "";
export function setBridgeToken(value: string) {
  token = value.trim();
}
export async function bridge(path: string, init: RequestInit = {}) {
  if (!token) throw Error("Informe o token exibido pelo serviço local.");
  const response = await fetch("http://127.0.0.1:4180" + path, {
    ...init,
    headers: { ...init.headers, Authorization: "Bearer " + token },
  });
  if (!response.ok) {
    let message = "Serviço local retornou HTTP " + response.status;
    try {
      const error = await response.json();
      message = error.error ?? message;
    } catch {}
    throw Error(message);
  }
  return response;
}
export async function bridgeJSON(path: string, body?: unknown) {
  const response = await bridge(
    path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  return response.json();
}
