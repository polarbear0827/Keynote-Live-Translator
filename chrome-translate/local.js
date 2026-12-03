export const LOCAL_ORIGIN = "http://127.0.0.1:8790";

export async function localRequest(path, { body = {}, signal } = {}) {
  let response;
  try {
    response = await fetch(`${LOCAL_ORIGIN}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(13_000)]) : AbortSignal.timeout(13_000),
      redirect: "error",
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("無法連上本機服務（127.0.0.1:8790）。");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "本機服務沒有回應預期的資料。");
  return result;
}
