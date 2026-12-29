const $ = (id) => document.getElementById(id),
  el = (tag, text) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    return e;
  };
let token = '',
  state;
const pid = () => $('project').value;
async function api(path, args) {
  const headers = { authorization: 'Bearer ' + token };
  if (args !== undefined) headers['content-type'] = 'application/json';
  const r = await fetch(path, {
    method: args === undefined ? 'GET' : 'POST',
    headers,
    body: args === undefined ? undefined : JSON.stringify(args)
  });
  const v = await r.json();
  if (!r.ok) throw Error(v.error || 'Request failed');
  return v;
}
const op = (action, extra = {}) =>
  api('/api/v3/owner/factory_workspace', { projectId: pid(), action, ...extra });
const owner = (action, extra) => api('/api/v3/owner/' + action, { projectId: pid(), ...extra });
async function run(fn) {
  try {
    await fn();
    $('notice').textContent = 'Đã cập nhật.';
  } catch (e) {
    $('notice').textContent = e.message;
  }
}
function button(t, fn) {
  const b = el('button', t);
  b.className = 'secondary';
  b.onclick = () => run(fn);
  return b;
}
function pre(o) {
  return el('pre', JSON.stringify(o, null, 2));
}
async function review(value) {
  const d = el('dialog'),
    yes = el('button', 'Duyệt bản này'),
    no = el('button', 'Hủy');
  d.append(el('h2', 'Xem chính xác snapshot'), pre(value), yes, no);
  document.body.append(d);
  const OK = await new Promise((r) => {
    yes.onclick = () => r(true);
    no.onclick = () => r(false);
    d.addEventListener('cancel', () => r(false), { once: true });
    d.showModal();
  });
  d.close();
  d.remove();
  return OK;
}
async function load() {
  if (!pid()) return;
  state = await api('/api/v3/state');
  const r = await op('series_get'),
    b = $('bible'),
    p = $('plans'),
    c = $('checkpoint');
  b.replaceChildren(el('h2', 'Bộ hồ sơ series'));
  p.replaceChildren(el('h2', 'Kế hoạch và lịch sử tập'));
  c.replaceChildren(el('h2', 'Mốc kết thúc tập'));
  if (!r.bible)
    b.append(
      el(
        'p',
        'Chưa có bible. Tạo hồ sơ nhân vật có ảnh gốc, sau đó dùng MCP factory_workspace action series_set_bible.'
      )
    );
  else {
    b.append(el('p', r.bible.approval ? 'Đã khóa thiết kế' : 'Chờ duyệt thiết kế'), pre(r.bible));
    if (!r.bible.approval)
      b.append(
        button('Duyệt bible', async () => {
          if (await review(r.bible)) {
            await owner('approve_series_bible', {
              expectedSha256: r.bible.sha256,
              confirmed: true
            });
            await load();
          }
        })
      );
  }
  for (const x of r.plans)
    p.append(
      el(
        'p',
        `Tập ${x.number}: ${x.title} · ${x.checkpoint ? 'Đã chốt mạch truyện' : x.episodeId ? 'Đang sản xuất' : x.approved ? 'Đã duyệt' : 'Bản nháp'}`
      )
    );
  const latest = r.latestPlan;
  if (!latest) {
    p.append(el('p', 'Chưa có kế hoạch tập. Dùng MCP series_plan sau khi duyệt bible.'));
    return;
  }
  p.append(pre(latest));
  if (!latest.approval)
    p.append(
      button('Duyệt kịch bản và phân cảnh', async () => {
        if (await review(latest)) {
          await owner('approve_series_plan', {
            planId: latest.planId,
            expectedSha256: latest.sha256,
            confirmed: true
          });
          await load();
        }
      })
    );
  if (latest.approval && !latest.episodeId)
    p.append(
      el(
        'p',
        'Dùng MCP create_episode với seriesPlanId, script và shots đúng snapshot (pipelineId character).'
      )
    );
  if (latest.checkpoint) {
    c.append(pre(latest.checkpoint), el('p', 'Tập kế tiếp sẽ nhận đúng trạng thái này.'));
    return;
  }
  const e = state.episodes.find((x) => x.id === latest.episodeId);
  if (!e || e.phase !== 'final') {
    c.append(el('p', 'Cần hoàn thành và duyệt MP4 trước khi chốt mạch truyện.'));
    return;
  }
  const asset = state.assets.find((x) => x.id === e.final.assetId);
  if (!asset) {
    c.append(el('p', 'Thiếu receipt bản master.'));
    return;
  }
  const world = el('textarea'),
    hook = el('textarea');
  world.placeholder = 'Trạng thái thật sự ở cuối tập';
  hook.placeholder = 'Điểm mở đầu tập kế tiếp';
  c.append(
    el('label', 'Trạng thái cuối tập (sau khi xem phim)'),
    world,
    el('label', 'Móc nối tập tiếp theo'),
    hook,
    button('Chốt checkpoint', async () => {
      const args = {
        planId: latest.planId,
        episodeId: e.id,
        worldState: world.value,
        hook: hook.value,
        expectedFinalSha256: asset.sha256,
        confirmed: true
      };
      if (await review(args)) {
        await owner('series_checkpoint', args);
        await load();
      }
    })
  );
}
$('connect').onclick = () =>
  run(async () => {
    if ($('token').value) token = $('token').value;
    $('token').value = '';
    state = await api('/api/v3/state');
    $('project').replaceChildren();
    for (const p of state.projects) {
      const o = el('option', p.title);
      o.value = p.id;
      $('project').append(o);
    }
    await load();
  });
$('refresh').onclick = () => run(load);
$('project').onchange = () => run(load);
