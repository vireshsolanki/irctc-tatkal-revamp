self.onmessage = async (event) => {
  if (!event.data || event.data.type !== "warm-video" || typeof event.data.url !== "string") {
    return;
  }

  try {
    const response = await fetch(event.data.url, {
      cache: "force-cache",
      credentials: "same-origin",
    });
    if (!response.ok || !response.body) {
      return;
    }

    const reader = response.body.getReader();
    while (true) {
      const { done } = await reader.read();
      if (done) break;
    }
  } catch {
  } finally {
    self.close();
  }
};
