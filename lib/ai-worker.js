// Browser terpisah dari proses bot; satu percakapan baru untuk setiap pertanyaan.
process.once('message', async ({ prompt }) => {
  let agent;
  let result;
  try {
    const { init } = await import('duck-ai');
    agent = init({ headless: true });
    const chat = await agent.newChat();
    const text = await chat.ask(prompt);
    if (typeof text !== 'string' || !text.trim()) throw new Error('Jawaban kosong');
    result = { text: text.trim().slice(0, 12000) };
  } catch (error) {
    const setup = error.code === 'ERR_MODULE_NOT_FOUND' || /chrome|chromium|xvfb/i.test(error.message);
    result = { error: setup ? 'setup' : 'provider' };
  } finally {
    await agent?.destroy().catch(() => {});
  }
  if (process.connected) process.send(result, () => process.disconnect());
});
