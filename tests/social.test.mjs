// What is sent to Telegram and Facebook, against a stand-in for both: nothing leaves this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['src/lib/social.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', mainFields: ['module', 'main'] });
const { checkPage, send, PublishError } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);

let calls = [];
const answer = (reply) => {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const [status, body] = reply(String(url));
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
};
const picture = { bytes: new Uint8Array([1, 2, 3]), type: 'image/webp' };

test('telegram: a bot that may post is accepted, another is refused', async () => {
  const as = (member) => answer((url) => [200, { ok: true, result: url.endsWith('getChat') ? { title: 'قناة' } : url.endsWith('getMe') ? { id: 7 } : member }]);
  as({ status: 'administrator', can_post_messages: true });
  assert.equal((await checkPage('telegram', '@ahbab', 'T')).name, 'قناة');
  as({ status: 'member' });
  await assert.rejects(checkPage('telegram', '@ahbab', 'T'), PublishError);
});

test('facebook: the page key is taken; a key without one is refused; it never goes in the address', async () => {
  answer(() => [200, { name: 'صفحة', access_token: 'PAGE' }]);
  assert.deepEqual(await checkPage('facebook', '123456', 'USER'), { name: 'صفحة', token: 'PAGE' });
  assert.ok(!calls[0].url.includes('USER'));
  assert.equal(calls[0].init.headers.authorization, 'Bearer USER');
  answer(() => [200, { name: 'صفحة' }]);
  await assert.rejects(checkPage('facebook', '123456', 'USER'), PublishError);
});

test('words and picture go out together, with the post address back', async () => {
  answer(() => [200, { ok: true, result: { message_id: 42 } }]);
  assert.equal(await send('telegram', '@ahbab', 'T', 'نص', picture), 'https://t.me/ahbab/42');
  assert.equal(calls[0].init.body.get('caption'), 'نص');
  assert.equal(calls[0].init.body.get('photo').size, 3);
  answer(() => [200, { id: '1', post_id: '123_9' }]);
  assert.equal(await send('facebook', '123', 'T', 'نص', picture), 'https://www.facebook.com/123_9');
  assert.ok(calls[0].url.endsWith('/123/photos'));
});

test('a refused picture falls back to the words; a lost connection is never sent again', async () => {
  answer((url) => (url.endsWith('/photos') ? [400, { error: { message: 'bad image' } }] : [200, { id: '123_10' }]));
  assert.equal(await send('facebook', '123', 'T', 'نص', picture), 'https://www.facebook.com/123_10');
  answer(() => [502, 'gateway']);
  await assert.rejects(send('facebook', '123', 'T', 'نص', picture));
  assert.equal(calls.length, 1);
});
